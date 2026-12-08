-- ====================================================================
-- 0023: RevenueCat sunucu doğrulaması (public.user_entitlements).
-- RevenueCat webhook'u → Edge Function (revenuecat-webhook, gizli Authorization başlığı) →
-- public.rc_apply_entitlement(). Uygulama bu tabloyu yalnızca okur; yazma yetkisi yalnızca
-- service_role'dadır. Sunucu tarafında Premium kontrolü: public.has_premium().
--
-- Geriye uyumlu:
--  - Yalnızca yeni tablo ve fonksiyonlar eklenir; mevcut tablolar/RPC'ler değişmez.
--  - Hiçbir mevcut özellik bu tabloya bağlanmadı: webhook kurulana kadar davranış aynıdır.
-- İdempotent: tekrar çalıştırılabilir.
-- ====================================================================

create table if not exists public.user_entitlements (
  user_id uuid not null references auth.users (id) on delete cascade,
  entitlement text not null default 'premium',
  is_active boolean not null default false,
  expires_at timestamptz,
  product_id text,
  store text,
  environment text,
  last_event_id text,
  last_event_type text,
  last_event_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, entitlement)
);

comment on table public.user_entitlements is
  'RevenueCat webhook''undan gelen yetki durumu. Yalnızca service_role yazar; kullanıcı kendi satırını okur.';

alter table public.user_entitlements enable row level security;

drop policy if exists user_entitlements_select_own on public.user_entitlements;
create policy user_entitlements_select_own on public.user_entitlements
  for select to authenticated
  using (user_id = auth.uid());

revoke all on public.user_entitlements from anon, authenticated;
grant select on public.user_entitlements to authenticated;
grant all on public.user_entitlements to service_role;

-- Webhook olayını uygular. Olaylar sırasız gelebilir: daha eski tarihli olay yeni durumu ezmez.
create or replace function public.rc_apply_entitlement(
  p_user uuid,
  p_entitlement text,
  p_active boolean,
  p_expires_at timestamptz,
  p_product_id text,
  p_store text,
  p_environment text,
  p_event_id text,
  p_event_type text,
  p_event_at timestamptz
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users where id = p_user) then
    return; -- bilinmeyen app_user_id (ör. anonim RevenueCat kimliği): yok say.
  end if;
  insert into public.user_entitlements as e (
    user_id, entitlement, is_active, expires_at, product_id, store, environment,
    last_event_id, last_event_type, last_event_at, updated_at
  ) values (
    p_user, coalesce(p_entitlement, 'premium'), p_active, p_expires_at, p_product_id, p_store,
    p_environment, p_event_id, p_event_type, p_event_at, now()
  )
  on conflict (user_id, entitlement) do update set
    is_active = excluded.is_active,
    expires_at = excluded.expires_at,
    product_id = coalesce(excluded.product_id, e.product_id),
    store = coalesce(excluded.store, e.store),
    environment = coalesce(excluded.environment, e.environment),
    last_event_id = excluded.last_event_id,
    last_event_type = excluded.last_event_type,
    last_event_at = excluded.last_event_at,
    updated_at = now()
  where e.last_event_at is null
     or excluded.last_event_at is null
     or excluded.last_event_at >= e.last_event_at;
end;
$$;

revoke all on function public.rc_apply_entitlement(
  uuid, text, boolean, timestamptz, text, text, text, text, text, timestamptz
) from public, anon, authenticated;
grant execute on function public.rc_apply_entitlement(
  uuid, text, boolean, timestamptz, text, text, text, text, text, timestamptz
) to service_role;

-- Çağıran kullanıcının Premium'u sunucuya göre aktif mi? (Yalnızca kendisi için; başkasının durumu
-- sorgulanamaz.) Süresi geçmiş kayıt aktif sayılmaz.
create or replace function public.has_premium()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_entitlements
    where user_id = auth.uid()
      and entitlement = 'premium'
      and is_active
      and (expires_at is null or expires_at > now())
  );
$$;

revoke all on function public.has_premium() from public, anon;
grant execute on function public.has_premium() to authenticated, service_role;
