-- ====================================================================
-- 0017 hesaplar/transfer regresyon testleri.
--
-- Çalıştırma: 0001..0016 uygulanmış bir yerel veritabanında ÖNCE "-- @phase legacy" bölümü,
-- sonra 0017 migration'ı, sonra "-- @phase after" bölümü çalıştırılır
-- (bkz. scripts/test-migrations.mjs — PGlite üzerinde). Production'da ÇALIŞTIRMAYIN.
--
-- Kimliğe bürünme Supabase'deki gibi: role authenticated + request.jwt.claim.sub.
-- Her başarısız beklenti `raise exception 'FAIL: ...'` ile durur.
-- ====================================================================

-- @phase legacy
-- 0017 öncesi (eski sürüm) veri: iki kullanıcı, iki para birimi, bir tekrarlayan kural.
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'a@test.local', '{"locale":"tr","default_currency":"TRY"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'b@test.local', '{"locale":"en","default_currency":"USD"}');

insert into public.transactions (id, user_id, category_id, amount, currency, kind, date, note, updated_at)
select v.id::uuid, v.uid::uuid,
  (select id from public.categories c where c.user_id = v.uid::uuid and c.kind = v.kind limit 1),
  v.amount, v.currency, v.kind, v.date::date, null, '2026-01-01T00:00:00Z'
from (values
  ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000a1', 1000.10::numeric, 'TRY', 'income', '2026-11-01'),
  ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000a1', 250.25::numeric, 'TRY', 'expense', '2026-11-02'),
  ('10000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000a1', 40.00::numeric, 'USD', 'expense', '2026-11-03'),
  ('10000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-0000000000b2', 75.50::numeric, 'USD', 'income', '2026-11-04')
) as v(id, uid, amount, currency, kind, date);

-- @phase after
do $$
declare
  a constant uuid := '00000000-0000-0000-0000-0000000000a1';
  b constant uuid := '00000000-0000-0000-0000-0000000000b2';
  n int;
  v_try uuid;
  v_usd uuid;
  v_eur uuid;
  v_bank uuid;
  v_card uuid;
  v_b_acc uuid;
  v_empty uuid;
  v_rule uuid;
  v_tx uuid;
  v_ok boolean;
begin
  -- 1) Backfill: her eski işlem kendi para birimindeki varsayılan hesapta, updated_at korunur.
  select count(*) into n from public.transactions where account_id is null;
  if n <> 0 then raise exception 'FAIL backfill: % işlem hesapsız', n; end if;

  select count(*) into n from public.transactions t
  join public.accounts acc on acc.id = t.account_id
  where acc.currency <> t.currency or acc.user_id <> t.user_id or not acc.is_default;
  if n <> 0 then raise exception 'FAIL backfill: % işlem yanlış hesapta', n; end if;

  select count(*) into n from public.transactions where updated_at <> '2026-01-01T00:00:00Z';
  if n <> 0 then raise exception 'FAIL backfill: updated_at değişti (% satır)', n; end if;

  select count(*) into n from public.accounts where is_default and opening_balance <> 0;
  if n <> 0 then raise exception 'FAIL backfill: varsayılan hesap bakiyesi 0 değil'; end if;

  select count(*) into n from public.accounts where user_id = b and is_default;
  if n <> 1 then raise exception 'FAIL backfill: B için % varsayılan hesap (1 beklenirdi)', n; end if;

  -- Kullanıcı A olarak çalış.
  perform set_config('request.jwt.claim.sub', a::text, true);
  set local role authenticated;

  select id into v_try from public.accounts where is_default and currency = 'TRY';
  select id into v_usd from public.accounts where is_default and currency = 'USD';

  -- 2) RLS: A, B'nin hesaplarını görmez.
  select count(*) into n from public.accounts where user_id = b;
  if n <> 0 then raise exception 'FAIL rls: A, B hesaplarını görüyor'; end if;

  -- 3) Eski sürüm insert (account_id yok) → varsayılan hesap; yeni para birimi → yeni varsayılan.
  insert into public.transactions (user_id, category_id, amount, currency, kind, date)
  values (a, (select id from public.categories where kind = 'expense' limit 1), 12.30, 'EUR', 'expense', '2026-11-05')
  returning id into v_tx;
  select id into v_eur from public.accounts where is_default and currency = 'EUR';
  if v_eur is null or (select account_id from public.transactions where id = v_tx) <> v_eur then
    raise exception 'FAIL legacy insert: EUR varsayılan hesaba bağlanmadı';
  end if;

  -- 4) Eski sürüm düzenleme: yalnızca para birimi değişti → yeni para biriminin varsayılanı.
  update public.transactions set currency = 'TRY' where id = v_tx;
  if (select account_id from public.transactions where id = v_tx) <> v_try then
    raise exception 'FAIL legacy update: para birimi değişince hesap taşınmadı';
  end if;

  -- 5) Yeni hesaplar.
  insert into public.accounts (user_id, name, type, currency, opening_balance)
  values (a, 'Banka', 'bank', 'TRY', 500.00) returning id into v_bank;
  insert into public.accounts (user_id, name, type, currency, opening_balance, credit_limit, statement_day, due_day)
  values (a, 'Kart', 'credit_card', 'TRY', -120.00, 10000, 5, 15) returning id into v_card;

  -- Kart alanları kart olmayan hesapta reddedilir.
  v_ok := false;
  begin
    insert into public.accounts (user_id, name, type, currency, credit_limit) values (a, 'X', 'cash', 'TRY', 100);
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: nakit hesapta kart limiti kabul edildi'; end if;

  -- 6) Yeni sürüm: para birimi uyuşmayan hesap reddedilir.
  v_ok := false;
  begin
    insert into public.transactions (user_id, category_id, amount, currency, kind, date, account_id)
    values (a, (select id from public.categories where kind = 'expense' limit 1), 5, 'USD', 'expense', '2026-11-06', v_bank);
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: USD işlem TRY hesaba yazıldı'; end if;

  -- 7) Transfer kuralları.
  insert into public.transfers (id, user_id, from_account_id, to_account_id, from_amount, to_amount, date)
  values ('20000000-0000-0000-0000-000000000001', a, v_bank, v_card, 100.00, 100.00, '2026-11-07');

  v_ok := false;  -- aynı kimlik tekrar → çift kayıt yok
  begin
    insert into public.transfers (id, user_id, from_account_id, to_account_id, from_amount, to_amount, date)
    values ('20000000-0000-0000-0000-000000000001', a, v_bank, v_card, 100.00, 100.00, '2026-11-07');
  exception when unique_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: aynı transfer iki kez yazıldı'; end if;

  v_ok := false;  -- aynı para biriminde tutarlar farklı olamaz
  begin
    insert into public.transfers (user_id, from_account_id, to_account_id, from_amount, to_amount)
    values (a, v_bank, v_card, 100.00, 90.00);
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: eşit olmayan aynı-kur transfer kabul edildi'; end if;

  v_ok := false;  -- aynı hesaba transfer olmaz
  begin
    insert into public.transfers (user_id, from_account_id, to_account_id, from_amount, to_amount)
    values (a, v_bank, v_bank, 1, 1);
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: aynı hesaba transfer kabul edildi'; end if;

  -- Farklı para birimi: tutarlar bağımsız.
  insert into public.transfers (user_id, from_account_id, to_account_id, from_amount, to_amount)
  values (a, v_usd, v_try, 10.00, 345.67);

  -- Düzenleme ve silme.
  update public.transfers set from_amount = 150.00, to_amount = 150.00
  where id = '20000000-0000-0000-0000-000000000001';
  v_ok := false;
  begin
    update public.transfers set to_amount = 1 where id = '20000000-0000-0000-0000-000000000001';
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: düzenlemede tutar uyumsuzluğu kabul edildi'; end if;

  -- 8) Bakiye (DB tarafı referans hesabı): Banka 500 − 150 = 350; Kart −120 + 150 = 30.
  if (select opening_balance
        + coalesce((select sum(case when kind = 'income' then amount else -amount end)
                    from public.transactions where account_id = v_bank), 0)
        - coalesce((select sum(from_amount) from public.transfers where from_account_id = v_bank), 0)
        + coalesce((select sum(to_amount) from public.transfers where to_account_id = v_bank), 0)
      from public.accounts where id = v_bank) <> 350.00 then
    raise exception 'FAIL bakiye: banka';
  end if;

  -- 9) İşlemi olan hesap silinemez / para birimi değişmez; boş hesap silinir.
  v_ok := false;
  begin
    delete from public.accounts where id = v_bank;
  exception when foreign_key_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: transferli hesap silindi'; end if;

  v_ok := false;
  begin
    update public.accounts set currency = 'USD' where id = v_try;
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: işlemli hesabın para birimi değişti'; end if;

  insert into public.accounts (user_id, name, type, currency) values (a, 'Boş', 'savings', 'EUR')
  returning id into v_empty;
  update public.accounts set currency = 'USD' where id = v_empty;  -- boşken serbest
  delete from public.accounts where id = v_empty;

  -- Varsayılan hesap arşivlenemez.
  v_ok := false;
  begin
    update public.accounts set archived_at = now() where id = v_try;
  exception when check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL: varsayılan hesap arşivlendi'; end if;

  -- 10) Tekrarlayan kural hesabı devralınır; para birimi uyuşmazsa varsayılana düşer.
  insert into public.recurring_rules (user_id, category_id, amount, currency, kind, frequency, day_of_month, start_date, account_id)
  values (a, (select id from public.categories where kind = 'expense' limit 1), 9.99, 'TRY', 'expense', 'monthly', 1, '2026-11-01', v_card)
  returning id into v_rule;
  insert into public.transactions (user_id, category_id, amount, currency, kind, date, recurring_rule_id)
  values (a, (select category_id from public.recurring_rules where id = v_rule), 9.99, 'TRY', 'expense', '2026-11-01', v_rule)
  returning id into v_tx;
  if (select account_id from public.transactions where id = v_tx) <> v_card then
    raise exception 'FAIL: kural işlemi kuralın hesabına bağlanmadı';
  end if;
  insert into public.transactions (user_id, category_id, amount, currency, kind, date, recurring_rule_id)
  values (a, (select category_id from public.recurring_rules where id = v_rule), 3, 'USD', 'expense', '2026-11-02', v_rule)
  returning id into v_tx;
  if (select account_id from public.transactions where id = v_tx) <> v_usd then
    raise exception 'FAIL: para birimi uyuşmayan kural işlemi varsayılana düşmedi';
  end if;

  -- 11) İzolasyon: B olarak A'nın hesabına yazamaz, A'nın transferlerini göremez.
  perform set_config('request.jwt.claim.sub', b::text, true);
  select count(*) into n from public.transfers;
  if n <> 0 then raise exception 'FAIL rls: B, A transferlerini görüyor'; end if;
  select id into v_b_acc from public.accounts where is_default;

  v_ok := false;
  begin
    insert into public.transactions (user_id, category_id, amount, currency, kind, date, account_id)
    values (b, (select id from public.categories where kind = 'income' limit 1), 1, 'TRY', 'income', '2026-11-08', v_bank);
  exception when foreign_key_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL izolasyon: B, A hesabına işlem yazdı'; end if;

  v_ok := false;
  begin
    insert into public.transfers (user_id, from_account_id, to_account_id, from_amount, to_amount)
    values (b, v_b_acc, v_bank, 1, 1);
  exception when foreign_key_violation or check_violation then v_ok := true; end;
  if not v_ok then raise exception 'FAIL izolasyon: B, A hesabına transfer yaptı'; end if;

  v_ok := false;
  begin
    insert into public.accounts (user_id, name, type, currency) values (a, 'Sahte', 'cash', 'TRY');
  exception when insufficient_privilege then v_ok := true; end;
  if not v_ok then raise exception 'FAIL rls: B, A adına hesap açtı'; end if;

  update public.accounts set name = 'hack' where user_id = a;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL rls: B, A hesabını güncelledi'; end if;

  reset role;
  perform set_config('request.jwt.claim.sub', '', true);

  -- 12) Hesap silme (auth.users) her şeyi hatasız temizler.
  delete from auth.users where id = a;
  select count(*) into n from public.accounts where user_id = a;
  if n <> 0 then raise exception 'FAIL: kullanıcı silinince hesaplar kaldı'; end if;

  raise notice 'ALL 0017 TESTS PASSED';
end $$;
