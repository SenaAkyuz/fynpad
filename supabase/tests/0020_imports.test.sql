-- ====================================================================
-- 0020 içe aktarma regresyon testleri (PGlite, scripts/test-migrations.mjs).
-- Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a7', 'g@test.local', '{"locale":"tr","default_currency":"TRY"}'),
  ('00000000-0000-0000-0000-0000000000b8', 'h@test.local', '{"locale":"en","default_currency":"TRY"}');

-- Eski sürüm işlemi: import sütunları yokken. updated_at sabit (0017 testi bunu denetler).
insert into public.transactions (id, user_id, category_id, amount, currency, kind, date, note, updated_at)
select '31000000-0000-0000-0000-000000000001', u,
  (select id from public.categories where user_id = u and kind = 'expense' limit 1),
  45.00, 'TRY', 'expense', current_date - 3, 'Kahve', '2026-01-01T00:00:00Z'
from (select '00000000-0000-0000-0000-0000000000a7'::uuid as u) x;

-- @phase after
do $$
declare
  g constant uuid := '00000000-0000-0000-0000-0000000000a7';
  h constant uuid := '00000000-0000-0000-0000-0000000000b8';
  acc constant uuid := '41000000-0000-0000-0000-000000000001';
  h_acc constant uuid := '41000000-0000-0000-0000-000000000002';
  b1 constant uuid := '42000000-0000-0000-0000-000000000001';
  b2 constant uuid := '42000000-0000-0000-0000-000000000002';
  b3 constant uuid := '42000000-0000-0000-0000-000000000003';
  cat uuid;
  inc uuid;
  h_cat uuid;
  r jsonb;
  rows1 jsonb;
  n int;
  ok boolean;
begin
  -- Eski işlem bozulmadı, yeni sütunlar boş.
  select count(*) into n from public.transactions
  where id = '31000000-0000-0000-0000-000000000001' and import_hash is null and import_batch_id is null;
  if n <> 1 then raise exception 'FAIL legacy tx'; end if;

  select id into cat from public.categories where user_id = g and kind = 'expense' limit 1;
  select id into inc from public.categories where user_id = g and kind = 'income' limit 1;
  select id into h_cat from public.categories where user_id = h and kind = 'expense' limit 1;
  insert into public.accounts (id, user_id, name, type, currency) values (h_acc, h, 'H Banka', 'bank', 'TRY');

  perform set_config('request.jwt.claim.sub', g::text, true);
  set local role authenticated;
  insert into public.accounts (id, user_id, name, type, currency) values (acc, g, 'Banka', 'bank', 'TRY');

  -- 1) Aynı gün aynı tutarlı İKİ gerçek kahve (#1, #2) + bir gelir: üçü de girer.
  rows1 := jsonb_build_array(
    jsonb_build_object('category_id', cat, 'amount', 45, 'kind', 'expense', 'date', current_date - 1, 'note', 'Kahve', 'hash', 'hash-kahve#1'),
    jsonb_build_object('category_id', cat, 'amount', 45, 'kind', 'expense', 'date', current_date - 1, 'note', 'Kahve', 'hash', 'hash-kahve#2'),
    jsonb_build_object('category_id', inc, 'amount', 1000.005, 'kind', 'income', 'date', current_date - 2, 'note', 'Maaş', 'hash', 'hash-maas#1')
  );
  r := public.import_my_transactions(b1, 'ekstre.csv', 'csv', acc, rows1);
  if (r->>'inserted')::int <> 3 then raise exception 'FAIL import 1: %', r; end if;
  select count(*) into n from public.transactions
  where import_batch_id = b1 and currency = 'TRY' and account_id = acc;
  if n <> 3 then raise exception 'FAIL import 1 rows: %', n; end if;
  select count(*) into n from public.transactions where import_batch_id = b1 and amount = 1000.01;
  if n <> 1 then raise exception 'FAIL amount rounding'; end if;

  -- 2) Ağ yeniden denemesi (aynı parti): çift kayıt yok.
  r := public.import_my_transactions(b1, 'ekstre.csv', 'csv', acc, rows1);
  if (r->>'inserted')::int <> 0 or (r->>'skipped')::int <> 3 then raise exception 'FAIL retry: %', r; end if;

  -- 3) Çakışan dönem dosyası: bilinen 3 satır atlanır, yeni 1 satır girer.
  r := public.import_my_transactions(b2, 'ekstre2.xlsx', 'xlsx', acc, rows1 || jsonb_build_array(
    jsonb_build_object('category_id', cat, 'amount', 12.5, 'kind', 'expense', 'date', current_date, 'note', null, 'hash', 'hash-yeni#1')));
  if (r->>'inserted')::int <> 1 or (r->>'skipped')::int <> 3 then raise exception 'FAIL overlap: %', r; end if;
  select row_count into n from public.import_batches where id = b2;
  if n <> 1 then raise exception 'FAIL batch row_count: %', n; end if;

  -- 4) İstemci import bağlantısını uyduramaz / değiştiremez; normal düzenleme serbest.
  ok := false;
  begin
    insert into public.transactions (user_id, category_id, amount, currency, kind, date, import_hash)
    values (g, cat, 1, 'TRY', 'expense', current_date, 'forged-hash#1');
  exception when others then ok := sqlstate = '42501';
  end;
  if not ok then raise exception 'FAIL forged import insert'; end if;
  ok := false;
  begin
    update public.transactions set import_hash = 'xxxxxxxxxx#1' where import_batch_id = b1;
  exception when others then ok := sqlstate = '42501';
  end;
  if not ok then raise exception 'FAIL import_hash update'; end if;
  update public.transactions set note = 'Kahve (düzeltildi)' where import_hash = 'hash-kahve#1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL edit imported tx'; end if;

  -- 5) Başkasının hesabı / kategorisi: hiçbir satır yazılmaz (ya hep ya hiç).
  ok := false;
  begin
    perform public.import_my_transactions(b3, 'x.csv', 'csv', h_acc, rows1);
  exception when others then ok := sqlstate = '22023';
  end;
  if not ok then raise exception 'FAIL other user account'; end if;
  ok := false;
  begin
    perform public.import_my_transactions(b3, 'x.csv', 'csv', acc, jsonb_build_array(
      jsonb_build_object('category_id', cat, 'amount', 5, 'kind', 'expense', 'date', current_date, 'hash', 'hash-a#1'),
      jsonb_build_object('category_id', h_cat, 'amount', 5, 'kind', 'expense', 'date', current_date, 'hash', 'hash-b#1')));
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL other user category accepted'; end if;
  select count(*) into n from public.transactions where import_hash = 'hash-a#1';
  if n <> 0 then raise exception 'FAIL partial import kept'; end if;
  ok := false;
  begin
    perform public.import_my_transactions(b3, 'x.csv', 'csv', acc, '[]'::jsonb);
  exception when others then ok := sqlstate = '22023';
  end;
  if not ok then raise exception 'FAIL empty import'; end if;

  -- 6) Geri alma: yalnızca o parti silinir; tekrar çağrı 0.
  if public.undo_my_import(b1) <> 3 then raise exception 'FAIL undo'; end if;
  if public.undo_my_import(b1) <> 0 then raise exception 'FAIL undo replay'; end if;
  select count(*) into n from public.transactions where import_batch_id = b2;
  if n <> 1 then raise exception 'FAIL undo touched other batch'; end if;
  select count(*) into n from public.transactions where id = '31000000-0000-0000-0000-000000000001';
  if n <> 1 then raise exception 'FAIL undo touched legacy'; end if;
  -- Geri alınan satırlar yeniden içe aktarılabilir.
  r := public.import_my_transactions(b3, 'ekstre.csv', 'csv', acc, rows1);
  if (r->>'inserted')::int <> 3 then raise exception 'FAIL reimport after undo: %', r; end if;

  -- 7) Başka kullanıcı: partileri göremez, geri alamaz.
  perform set_config('request.jwt.claim.sub', h::text, true);
  select count(*) into n from public.import_batches;
  if n <> 0 then raise exception 'FAIL batches visible to other user'; end if;
  ok := false;
  begin
    perform public.undo_my_import(b2);
  exception when others then ok := sqlstate = 'P0002';
  end;
  if not ok then raise exception 'FAIL other user undo'; end if;
  ok := false;
  begin
    perform public.import_my_transactions(b2, 'x.csv', 'csv', h_acc, jsonb_build_array(
      jsonb_build_object('category_id', h_cat, 'amount', 5, 'kind', 'expense', 'date', current_date, 'hash', 'hash-h#1')));
  exception when others then ok := sqlstate = '42501';
  end;
  if not ok then raise exception 'FAIL batch id hijack'; end if;

  reset role;
  raise notice '0020 OK';
end $$;
