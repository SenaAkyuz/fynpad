-- ====================================================================
-- 0022 ana para birimi regresyon testleri (PGlite). Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d2', 'd@test.local', '{"locale":"tr","default_currency":"EUR"}');

-- @phase after
do $$
declare
  u constant uuid := '00000000-0000-0000-0000-0000000000d2';
  other constant uuid := '00000000-0000-0000-0000-0000000000c9';
  n int;
  ok boolean;
begin
  -- Eski profil aynen duruyor; yeni sütun NULL.
  select count(*) into n from public.profiles
  where id = u and default_currency = 'EUR' and main_currency is null;
  if n <> 1 then raise exception 'FAIL legacy profile'; end if;

  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;

  -- Kullanıcı kendi ana para birimini 30 kurdan birine ayarlayabilir; default_currency değişmez.
  update public.profiles set main_currency = 'GBP' where id = u;
  select count(*) into n from public.profiles
  where id = u and main_currency = 'GBP' and default_currency = 'EUR';
  if n <> 1 then raise exception 'FAIL set main currency'; end if;

  -- Desteklenmeyen kod reddedilir.
  ok := false;
  begin
    update public.profiles set main_currency = 'XYZ' where id = u;
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'FAIL unsupported main currency accepted'; end if;

  -- default_currency hâlâ TRY/USD/EUR ile sınırlı (eski sürümler).
  ok := false;
  begin
    update public.profiles set default_currency = 'GBP' where id = u;
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'FAIL default_currency widened'; end if;

  -- RLS: başka kullanıcının profili güncellenemez.
  update public.profiles set main_currency = 'JPY' where id = other;
  reset role;
  select count(*) into n from public.profiles where id = other and main_currency = 'JPY';
  if n <> 0 then raise exception 'FAIL rls'; end if;
end;
$$;
