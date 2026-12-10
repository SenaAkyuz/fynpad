-- ====================================================================
-- 0021 çoklu para birimi regresyon testleri (PGlite). Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c9', 'c@test.local', '{"locale":"en","default_currency":"USD"}');
insert into public.transactions (id, user_id, category_id, amount, currency, kind, date, note, updated_at)
select '51000000-0000-0000-0000-000000000001', u,
  (select id from public.categories where user_id = u and kind = 'expense' limit 1),
  12.34, 'USD', 'expense', current_date, 'eski', '2026-01-01T00:00:00Z'
from (select '00000000-0000-0000-0000-0000000000c9'::uuid as u) x;

-- @phase after
do $$
declare
  u constant uuid := '00000000-0000-0000-0000-0000000000c9';
  cat uuid;
  acc uuid;
  n int;
  ok boolean;
begin
  -- Eski kayıt aynen duruyor.
  select count(*) into n from public.transactions
  where id = '51000000-0000-0000-0000-000000000001' and amount = 12.34 and currency = 'USD';
  if n <> 1 then raise exception 'FAIL legacy row'; end if;

  -- Her tabloda tam bir adlandırılmış kısıt, eski otomatik kısıt yok.
  select count(*) into n from pg_constraint c
  where c.contype = 'c' and pg_get_constraintdef(c.oid) ~ '\mcurrency\M'
    and pg_get_constraintdef(c.oid) !~ 'default_currency'
    and c.conrelid::regclass::text in ('transactions','recurring_rules','category_budgets','goals','accounts','installment_plans','debts');
  if n <> 7 then raise exception 'FAIL constraint count: % (%)', n, (select string_agg(c.conrelid::regclass::text || ':' || c.conname, ', ') from pg_constraint c where c.contype = 'c' and pg_get_constraintdef(c.oid) like '%currency%'); end if;

  select id into cat from public.categories where user_id = u and kind = 'expense' limit 1;
  perform set_config('request.jwt.claim.sub', u::text, true);
  set local role authenticated;

  -- Yeni para birimi: hesap + işlem (JPY tam sayı).
  acc := public.ensure_my_default_account('JPY');
  insert into public.transactions (user_id, category_id, amount, currency, kind, date, account_id)
  values (u, cat, 1500, 'JPY', 'expense', current_date, acc);
  insert into public.category_budgets (user_id, category_id, amount, currency) values (u, cat, 300, 'GBP');

  -- Desteklenmeyen para birimi reddedilir.
  ok := false;
  begin
    insert into public.transactions (user_id, category_id, amount, currency, kind, date)
    values (u, cat, 1, 'XYZ', 'expense', current_date);
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'FAIL XYZ accepted'; end if;

  ok := false;
  begin
    perform public.ensure_my_default_account('XYZ');
  exception when invalid_parameter_value then ok := true;
  end;
  if not ok then raise exception 'FAIL rpc XYZ accepted'; end if;

  -- Profil varsayılanı hâlâ TRY/USD/EUR ile sınırlı (eski sürüm uyumu).
  reset role;
  ok := false;
  begin
    update public.profiles set default_currency = 'GBP' where id = u;
  exception when check_violation then ok := true;
  end;
  if not ok then raise exception 'FAIL profile widened'; end if;
end;
$$;
