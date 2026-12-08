-- ====================================================================
-- MoneyPad — 0018: Birikim hedeflerine katkı geçmişi
--
-- Geriye uyumlu ve veri kaybetmeyen tasarım:
--   * goals tablosunun hiçbir sütunu değişmez/silinmez; yalnızca (id, user_id) benzersizlik
--     kısıtı eklenir (id zaten birincil anahtar → mevcut veriyle çakışamaz).
--   * Yeni `goal_contributions` tablosu. Yeni uygulama katkıyı buraya yazar ('manual');
--     tetikleyici hedefin current_amount'unu günceller.
--   * ESKİ uygulama goals.current_amount'u doğrudan günceller; bir tetikleyici farkı
--     'adjustment' olarak geçmişe yazar → eski sürümle eklenen katkılar da geçmişte görünür.
--   * Mevcut hedeflerin bugünkü tutarı tek bir 'initial' kayıt olarak geri doldurulur;
--     current_amount DEĞİŞMEZ.
--   * İki tetikleyici birbirini döngüye sokmaz (işlem-yerel `moneypad.goal_sync` bayrağı).
-- Tekrar çalıştırılabilir (idempotent).
-- ====================================================================

-- ---------- goals (id, user_id) benzersizliği: sahiplik FK'si için ----------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'goals_id_user_unique' and conrelid = 'public.goals'::regclass
  ) then
    alter table public.goals add constraint goals_id_user_unique unique (id, user_id);
  end if;
end $$;

-- ---------- goal_contributions ----------
create table if not exists public.goal_contributions (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  user_id uuid not null references auth.users on delete cascade,
  amount numeric(15,2) not null check (amount <> 0),
  kind text not null default 'manual' check (kind in ('manual', 'initial', 'adjustment')),
  note text check (note is null or length(note) <= 200),
  contributed_on date not null default current_date,
  created_at timestamptz not null default now(),
  -- Katkı yalnızca kendi hedefine bağlanabilir; hedef silinince geçmişi de silinir.
  constraint goal_contributions_goal_owner_fk
    foreign key (goal_id, user_id) references public.goals (id, user_id) on delete cascade
);

create index if not exists goal_contributions_goal_idx
  on public.goal_contributions (goal_id, contributed_on desc, created_at desc);
create index if not exists goal_contributions_user_idx on public.goal_contributions (user_id);

alter table public.goal_contributions enable row level security;

drop policy if exists "Users view own goal contributions" on public.goal_contributions;
create policy "Users view own goal contributions" on public.goal_contributions
  for select using (auth.uid() = user_id);

-- İstemci yalnızca 'manual' katkı ekleyebilir; 'initial'/'adjustment' sistem kayıtlarıdır.
-- Güncelleme/silme yok: geçmiş değişmez (düzeltme yeni bir katkıyla yapılır).
drop policy if exists "Users insert own manual goal contributions" on public.goal_contributions;
create policy "Users insert own manual goal contributions" on public.goal_contributions
  for insert with check (auth.uid() = user_id and kind = 'manual');

-- ---------- Katkı → hedef tutarı ----------
-- BEFORE: eksi katkıyı hedefteki tutarla sınırla (bakiye eksiye düşmez); sıfıra düşerse reddet.
create or replace function public.apply_goal_contribution_before()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_value numeric(15,2);
begin
  if new.kind <> 'manual' then
    return new;
  end if;
  select current_amount into current_value
  from public.goals where id = new.goal_id and user_id = new.user_id
  for update;
  if current_value is null then
    -- Hedef yok / başkasının: bileşik FK zaten reddeder; açık hata ver.
    raise exception 'goal_not_found' using errcode = '23503';
  end if;
  if new.amount < 0 and -new.amount > current_value then
    new.amount := -current_value;
  end if;
  if new.amount = 0 then
    raise exception 'goal_contribution_zero' using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.apply_goal_contribution_after()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'manual' then
    return new;
  end if;
  perform set_config('moneypad.goal_sync', 'on', true);
  update public.goals
     set current_amount = current_amount + new.amount
   where id = new.goal_id and user_id = new.user_id;
  perform set_config('moneypad.goal_sync', '', true);
  return new;
end;
$$;

drop trigger if exists on_goal_contribution_before on public.goal_contributions;
create trigger on_goal_contribution_before
  before insert on public.goal_contributions
  for each row execute procedure public.apply_goal_contribution_before();

drop trigger if exists on_goal_contribution_after on public.goal_contributions;
create trigger on_goal_contribution_after
  after insert on public.goal_contributions
  for each row execute procedure public.apply_goal_contribution_after();

-- ---------- Hedef tutarı doğrudan değişti (eski sürüm / düzenleme) → geçmişe yaz ----------
create or replace function public.log_goal_amount_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta numeric(15,2);
begin
  if coalesce(current_setting('moneypad.goal_sync', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.current_amount > 0 then
      insert into public.goal_contributions (goal_id, user_id, amount, kind, contributed_on)
      values (new.id, new.user_id, new.current_amount, 'initial', current_date);
    end if;
    return new;
  end if;
  delta := new.current_amount - old.current_amount;
  if delta <> 0 then
    insert into public.goal_contributions (goal_id, user_id, amount, kind, contributed_on)
    values (new.id, new.user_id, delta, 'adjustment', current_date);
  end if;
  return new;
end;
$$;

drop trigger if exists on_goal_amount_logged on public.goals;
create trigger on_goal_amount_logged
  after insert or update of current_amount on public.goals
  for each row execute procedure public.log_goal_amount_change();

-- Tetikleyici fonksiyonları istemciden çağrılamaz.
revoke all on function public.apply_goal_contribution_before() from public, anon, authenticated;
revoke all on function public.apply_goal_contribution_after() from public, anon, authenticated;
revoke all on function public.log_goal_amount_change() from public, anon, authenticated;

-- ---------- Geri doldurma: mevcut tutar tek 'initial' kayıt (current_amount değişmez) ----------
insert into public.goal_contributions (goal_id, user_id, amount, kind, contributed_on, created_at)
select g.id, g.user_id, g.current_amount, 'initial', g.created_at::date, g.created_at
from public.goals g
where g.current_amount > 0
  and not exists (select 1 from public.goal_contributions c where c.goal_id = g.id);
