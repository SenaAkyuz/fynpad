-- ====================================================================
-- 0019 taksit + borç/alacak regresyon testleri (PGlite, scripts/test-migrations.mjs).
-- "-- @phase legacy" 0019'dan ÖNCE, "-- @phase after" tüm migration'lardan SONRA çalışır.
-- Tarihler current_date'e göredir (yerel gün = UTC; test profillerinde saat dilimi yok).
-- Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e5', 'e@test.local', '{"locale":"tr","default_currency":"TRY"}'),
  ('00000000-0000-0000-0000-0000000000f6', 'f@test.local', '{"locale":"en","default_currency":"TRY"}');

-- Eski sürüm: e'nin bir gideri (0019 sütunları yokken).
-- updated_at sabit: 0017 testi tüm işlemlerde backfill'in updated_at'a dokunmadığını doğrular.
insert into public.transactions (id, user_id, category_id, amount, currency, kind, date, updated_at)
select '30000000-0000-0000-0000-000000000001', u,
  (select id from public.categories where user_id = u and kind = 'expense' limit 1),
  99.90, 'TRY', 'expense', current_date - 5, '2026-01-01T00:00:00Z'
from (select '00000000-0000-0000-0000-0000000000e5'::uuid as u) x;

-- @phase after
do $$
declare
  e constant uuid := '00000000-0000-0000-0000-0000000000e5';
  f constant uuid := '00000000-0000-0000-0000-0000000000f6';
  card constant uuid := '40000000-0000-0000-0000-000000000001';
  bank constant uuid := '40000000-0000-0000-0000-000000000002';
  usd constant uuid := '40000000-0000-0000-0000-000000000003';
  f_card constant uuid := '40000000-0000-0000-0000-000000000004';
  p1 constant uuid := '50000000-0000-0000-0000-000000000001';
  p2 constant uuid := '50000000-0000-0000-0000-000000000002';
  p3 constant uuid := '50000000-0000-0000-0000-000000000003';
  d1 constant uuid := '60000000-0000-0000-0000-000000000001';
  d_f constant uuid := '60000000-0000-0000-0000-000000000009';
  pay1 constant uuid := '70000000-0000-0000-0000-000000000001';
  pay3 constant uuid := '70000000-0000-0000-0000-000000000003';
  cat_exp uuid;
  cat_inc uuid;
  f_cat uuid;
  n int;
  v numeric;
  s text;
  ok boolean;
  p public.installment_plans%rowtype;
begin
  -- Eski sürüm işlemi bozulmadı.
  select count(*) into n from public.transactions
  where id = '30000000-0000-0000-0000-000000000001' and installment_plan_id is null and amount = 99.90;
  if n <> 1 then raise exception 'FAIL legacy tx'; end if;

  select id into cat_exp from public.categories where user_id = e and kind = 'expense' limit 1;
  select id into cat_inc from public.categories where user_id = e and kind = 'income' limit 1;
  select id into f_cat from public.categories where user_id = f and kind = 'expense' limit 1;
  insert into public.accounts (id, user_id, name, type, currency, credit_limit, statement_day, due_day)
  values (f_card, f, 'F Kart', 'credit_card', 'TRY', 5000, 10, 20);

  perform set_config('request.jwt.claim.sub', e::text, true);
  set local role authenticated;

  insert into public.accounts (id, user_id, name, type, currency, credit_limit, statement_day, due_day)
  values (card, e, 'Kart', 'credit_card', 'TRY', 10000, 5, 15);
  insert into public.accounts (id, user_id, name, type, currency) values (bank, e, 'Banka', 'bank', 'TRY');
  insert into public.accounts (id, user_id, name, type, currency) values (usd, e, 'Dolar', 'bank', 'USD');

  -- 1) Bugün alınan 1000 / 3: 1. taksit hemen, kuruş artığı ilk taksitte (333.34).
  --    İstemci sunucu alanlarını uydursa da sıfırlanır.
  insert into public.installment_plans (id, user_id, account_id, category_id, currency,
    total_amount, installment_count, purchase_date, note, posted_amount, generated_count)
  values (p1, e, card, cat_exp, 'TRY', 1000, 3, current_date, 'Telefon', 999, 3);
  select * into p from public.installment_plans where id = p1;
  if p.generated_count <> 1 or p.posted_amount <> 333.34 or p.status <> 'active' then
    raise exception 'FAIL p1 create: gen % posted % status %', p.generated_count, p.posted_amount, p.status;
  end if;
  select count(*) into n from public.transactions
  where installment_plan_id = p1 and installment_no = 1 and amount = 333.34
    and account_id = card and kind = 'expense' and date = current_date;
  if n <> 1 then raise exception 'FAIL p1 first installment'; end if;

  -- 2) İki ay önce alınan 1200 / 6: vadesi gelen 3 taksit (200'er) yazılır.
  insert into public.installment_plans (id, user_id, account_id, category_id, currency,
    total_amount, installment_count, purchase_date)
  values (p2, e, card, cat_exp, 'TRY', 1200, 6, (current_date - interval '2 months')::date);
  select count(*), sum(amount) into n, v from public.transactions where installment_plan_id = p2;
  if n <> 3 or v <> 600 then raise exception 'FAIL p2 catch-up: % tx, %', n, v; end if;

  -- 3) Üretim tekrar çalışınca çift işlem oluşmaz (uygulama açılışı / eski sürüm).
  perform public.process_my_recurring_rules(current_date);
  perform public.process_my_recurring_rules(current_date);
  select count(*) into n from public.transactions where installment_plan_id in (p1, p2);
  if n <> 4 then raise exception 'FAIL idempotent processing: %', n; end if;

  -- 4) Kısmi iade kalan (işlenmemiş) borçtan düşer; çift gönderim tek iade.
  p := public.refund_my_installment_plan(p2, 300, 0);
  if p.refunded_amount <> 300 then raise exception 'FAIL refund'; end if;
  p := public.refund_my_installment_plan(p2, 300, 0);
  if p.refunded_amount <> 300 then raise exception 'FAIL refund replay: %', p.refunded_amount; end if;
  begin
    perform public.refund_my_installment_plan(p2, 300.01, 300);
    raise exception 'FAIL refund over remaining accepted';
  exception when check_violation then null;
  end;

  -- 5) Erken kapatma: kalan tek işlem, toplam tam tutar; tekrar çağrı no-op.
  p := public.close_my_installment_plan(p1);
  if p.status <> 'closed' or p.posted_amount <> 1000 then
    raise exception 'FAIL close: % %', p.status, p.posted_amount;
  end if;
  p := public.close_my_installment_plan(p1);
  select count(*), sum(amount) into n, v from public.transactions where installment_plan_id = p1;
  if n <> 2 or v <> 1000 then raise exception 'FAIL close sum: % tx %', n, v; end if;

  -- 6) İptal: işlenen taksitler silinir; kapalı plan iptal edilemez.
  insert into public.installment_plans (id, user_id, account_id, category_id, currency,
    total_amount, installment_count, purchase_date)
  values (p3, e, card, cat_exp, 'TRY', 500, 2, current_date);
  p := public.cancel_my_installment_plan(p3);
  select count(*) into n from public.transactions where installment_plan_id = p3;
  if p.status <> 'cancelled' or n <> 0 then raise exception 'FAIL cancel: % %', p.status, n; end if;
  begin
    perform public.cancel_my_installment_plan(p1);
    raise exception 'FAIL cancel closed accepted';
  exception when check_violation then null;
  end;

  -- 7) İstemci taksit bağlantısı kuramaz/değiştiremez; tutar/not düzenlemesi serbest (eski sürüm).
  begin
    insert into public.transactions (user_id, category_id, amount, currency, kind, date, installment_plan_id, installment_no)
    values (e, cat_exp, 1, 'TRY', 'expense', current_date, p2, 9);
    raise exception 'FAIL forged installment insert';
  exception when insufficient_privilege then null;
  end;
  begin
    update public.transactions set installment_no = 5 where installment_plan_id = p2 and installment_no = 1;
    raise exception 'FAIL installment_no update';
  exception when insufficient_privilege then null;
  end;
  update public.transactions set note = 'düzeltildi' where installment_plan_id = p2 and installment_no = 1;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL legacy edit of installment tx'; end if;

  -- 8) Doğrulamalar: kart dışı hesap, gelir kategorisi, başkasının kartı.
  begin
    insert into public.installment_plans (user_id, account_id, category_id, currency, total_amount, installment_count, purchase_date)
    values (e, bank, cat_exp, 'TRY', 100, 2, current_date);
    raise exception 'FAIL non-card plan';
  exception when check_violation then null;
  end;
  begin
    insert into public.installment_plans (user_id, account_id, category_id, currency, total_amount, installment_count, purchase_date)
    values (e, card, cat_inc, 'TRY', 100, 2, current_date);
    raise exception 'FAIL income category plan';
  exception when check_violation then null;
  end;
  begin
    insert into public.installment_plans (user_id, account_id, category_id, currency, total_amount, installment_count, purchase_date)
    values (e, f_card, cat_exp, 'TRY', 100, 2, current_date);
    raise exception 'FAIL other user card plan';
  exception when foreign_key_violation then null;
  end;

  -- 9) Plan doğrudan güncellenemez/silinemez (yalnızca RPC).
  update public.installment_plans set refunded_amount = 0 where id = p2;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL direct plan update'; end if;
  delete from public.installment_plans where id = p2;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL direct plan delete'; end if;

  -- 10) Taksit planı olan kartın türü/para birimi değişmez.
  begin
    update public.accounts set type = 'bank', credit_limit = null, statement_day = null, due_day = null where id = card;
    raise exception 'FAIL card type change';
  exception when check_violation then null;
  end;

  -- ---------- Borç / alacak ----------
  -- 11) Alacak: bankadan 1000 verildi; kısmi tahsilatlar; fazla ödeme reddedilir.
  insert into public.debts (id, user_id, direction, person_name, amount, currency, account_id, start_date, due_date, paid_amount)
  values (d1, e, 'lent', 'Ali', 1000, 'TRY', bank, current_date - 10, current_date + 20, 500);
  select paid_amount into v from public.debts where id = d1;
  if v <> 0 then raise exception 'FAIL debt paid_amount forged: %', v; end if;

  insert into public.debt_payments (id, user_id, debt_id, amount, date, account_id)
  values (pay1, e, d1, 400, current_date - 3, bank);
  select paid_amount into v from public.debts where id = d1;
  if v <> 400 then raise exception 'FAIL partial payment: %', v; end if;

  begin
    insert into public.debt_payments (user_id, debt_id, amount, date) values (e, d1, 600.01, current_date);
    raise exception 'FAIL overpayment accepted';
  exception when check_violation then null;
  end;

  -- Çevrimdışı tekrar: aynı ödeme kimliği → 23505 (fazla ödeme değil).
  begin
    insert into public.debt_payments (id, user_id, debt_id, amount, date, account_id)
    values (pay1, e, d1, 400, current_date - 3, bank);
    raise exception 'FAIL duplicate payment accepted';
  exception when unique_violation then null;
  end;

  begin
    insert into public.debt_payments (user_id, debt_id, amount, date, account_id) values (e, d1, 10, current_date, usd);
    raise exception 'FAIL currency mismatch payment';
  exception when check_violation then null;
  end;

  insert into public.debt_payments (id, user_id, debt_id, amount, date, account_id)
  values (pay3, e, d1, 600, current_date, bank);
  select (settled_at is not null) into ok from public.debts where id = d1;
  if not ok then raise exception 'FAIL settle'; end if;

  -- Ödeme silinince borç yeniden açılır; ödeme güncellenemez.
  delete from public.debt_payments where id = pay3;
  select (settled_at is null and paid_amount = 400) into ok from public.debts where id = d1;
  if not ok then raise exception 'FAIL reopen after payment delete'; end if;
  update public.debt_payments set amount = 1 where id = pay1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL payment update allowed'; end if;

  -- 12) Kilitli alanlar ve tutar alt sınırı; istemci paid_amount'u değiştiremez.
  begin
    update public.debts set direction = 'borrowed' where id = d1;
    raise exception 'FAIL direction change';
  exception when check_violation then null;
  end;
  begin
    update public.debts set amount = 399 where id = d1;
    raise exception 'FAIL amount below paid';
  exception when check_violation then null;
  end;
  update public.debts set paid_amount = 0, person_name = 'Ali Veli' where id = d1;
  select paid_amount into v from public.debts where id = d1;
  if v <> 400 then raise exception 'FAIL paid_amount client update: %', v; end if;
  begin
    insert into public.debts (user_id, direction, person_name, amount, currency, account_id)
    values (e, 'borrowed', 'X', 10, 'TRY', usd);
    raise exception 'FAIL debt currency mismatch';
  exception when check_violation then null;
  end;

  -- 13) Hesap para birimi kilidi borç bağlantısını da kapsar (bankada işlem yok, yalnızca borç).
  begin
    update public.accounts set currency = 'USD' where id = bank;
    raise exception 'FAIL currency lock with debt';
  exception when check_violation then null;
  end;

  reset role;
  perform set_config('request.jwt.claim.sub', f::text, true);
  insert into public.debts (id, user_id, direction, person_name, amount, currency)
  values (d_f, f, 'borrowed', 'Ayşe', 50, 'TRY');
  set local role authenticated;

  -- 14) İzolasyon: f, e'nin borç/plan/ödemelerini görmez; e'nin borcuna ödeme ekleyemez.
  select count(*) into n from public.debts where user_id = e;
  if n <> 0 then raise exception 'FAIL isolation debts'; end if;
  select count(*) into n from public.installment_plans where user_id = e;
  if n <> 0 then raise exception 'FAIL isolation plans'; end if;
  select count(*) into n from public.debt_payments where user_id = e;
  if n <> 0 then raise exception 'FAIL isolation payments'; end if;
  begin
    insert into public.debt_payments (user_id, debt_id, amount) values (f, d1, 1);
    raise exception 'FAIL cross-user payment';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.close_my_installment_plan(p2);
    raise exception 'FAIL cross-user close';
  exception when no_data_found then null;
  end;

  reset role;
  perform set_config('request.jwt.claim.sub', '', true);

  -- 15) Gece işi: p2'nin kalan 3 taksiti (iade sonrası 300 / 3 = 100) bir yıl sonrasına kadar.
  perform public.process_installment_plan(p2, current_date + 365);
  select * into p from public.installment_plans where id = p2;
  select count(*), sum(amount) into n, v from public.transactions where installment_plan_id = p2;
  if p.status <> 'completed' or n <> 6 or v <> 900 or p.posted_amount + p.refunded_amount <> p.total_amount then
    raise exception 'FAIL p2 completion: % % tx %', p.status, n, v;
  end if;
  select string_agg(amount::text, ',' order by installment_no) into s
  from public.transactions where installment_plan_id = p2;
  if s <> '200.00,200.00,200.00,100.00,100.00,100.00' then raise exception 'FAIL p2 split: %', s; end if;

  -- 16) Kullanıcı silme (hesap silme akışı) tüm yeni kayıtlarla birlikte çalışır.
  delete from auth.users where id = e;
  select count(*) into n from public.installment_plans where user_id = e;
  if n <> 0 then raise exception 'FAIL cascade plans'; end if;
  select count(*) into n from public.debts where user_id = e;
  if n <> 0 then raise exception 'FAIL cascade debts'; end if;

  -- f'nin verisi etkilenmedi.
  select count(*) into n from public.debts where id = d_f;
  if n <> 1 then raise exception 'FAIL f debt lost'; end if;
end $$;
