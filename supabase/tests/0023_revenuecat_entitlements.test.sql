-- ====================================================================
-- 0023 RevenueCat yetki tablosu regresyon testleri (PGlite). Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e3', 'e@test.local', '{"locale":"tr"}'),
  ('00000000-0000-0000-0000-0000000000e4', 'f@test.local', '{"locale":"en"}');

-- @phase after
do $$
declare
  u constant uuid := '00000000-0000-0000-0000-0000000000e3';
  other constant uuid := '00000000-0000-0000-0000-0000000000e4';
  n int;
  ok boolean;
begin
  -- Webhook (service_role) satın almayı yazar.
  set local role service_role;
  perform public.rc_apply_entitlement(u, 'premium', true, now() + interval '30 days',
    'monthly', 'PLAY_STORE', 'SANDBOX', 'ev1', 'INITIAL_PURCHASE', now() - interval '1 hour');
  -- Daha eski tarihli, sıra dışı gelen EXPIRATION yeni durumu ezmez.
  perform public.rc_apply_entitlement(u, 'premium', false, now() - interval '1 day',
    null, null, null, 'ev0', 'EXPIRATION', now() - interval '2 hours');
  -- Bilinmeyen kullanıcı yok sayılır.
  perform public.rc_apply_entitlement('00000000-0000-0000-0000-0000000000ff', 'premium', true,
    null, null, null, null, 'evx', 'INITIAL_PURCHASE', now());
  reset role;

  select count(*) into n from public.user_entitlements;
  if n <> 1 then raise exception 'FAIL rows %', n; end if;
  select count(*) into n from public.user_entitlements where user_id = u and is_active and last_event_id = 'ev1';
  if n <> 1 then raise exception 'FAIL out-of-order event overwrote state'; end if;

  -- Kullanıcı kendi durumunu görür; has_premium doğru.
  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;
  if not public.has_premium() then raise exception 'FAIL has_premium own'; end if;
  select count(*) into n from public.user_entitlements;
  if n <> 1 then raise exception 'FAIL select own'; end if;

  -- Kullanıcı kendine Premium yazamaz.
  ok := false;
  begin
    insert into public.user_entitlements (user_id, is_active) values (u, true);
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL client insert allowed'; end if;
  ok := false;
  begin
    perform public.rc_apply_entitlement(u, 'premium', true, null, null, null, null, 'h', 'X', now());
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL client rpc allowed'; end if;
  reset role;

  -- Başka kullanıcı ilk kullanıcının satırını görmez, Premium sayılmaz.
  perform set_config('request.jwt.claim.sub', other::text, true);
  set local role authenticated;
  select count(*) into n from public.user_entitlements;
  if n <> 0 then raise exception 'FAIL rls leak'; end if;
  if public.has_premium() then raise exception 'FAIL has_premium other'; end if;
  reset role;

  -- Süresi geçen yeni olay Premium'u kapatır.
  set local role service_role;
  perform public.rc_apply_entitlement(u, 'premium', false, now() - interval '1 minute',
    null, null, null, 'ev2', 'EXPIRATION', now());
  reset role;
  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;
  if public.has_premium() then raise exception 'FAIL expired still premium'; end if;
  reset role;
end;
$$;
