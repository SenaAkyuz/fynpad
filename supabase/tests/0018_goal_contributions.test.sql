-- ====================================================================
-- 0018 hedef katkı geçmişi regresyon testleri (PGlite, scripts/test-migrations.mjs).
-- "-- @phase legacy" 0018'den ÖNCE, "-- @phase after" tüm migration'lardan SONRA çalışır.
-- Production'da ÇALIŞTIRMAYIN.
-- ====================================================================

-- @phase legacy
-- 0018 öncesi: eski sürümle oluşturulmuş hedefler (biri tutarlı, biri boş).
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000c3', 'c@test.local', '{"locale":"tr","default_currency":"TRY"}'),
  ('00000000-0000-0000-0000-0000000000d4', 'd@test.local', '{"locale":"en","default_currency":"EUR"}');

insert into public.goals (id, user_id, name, target_amount, current_amount, currency, created_at) values
  ('20000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000c3', 'Tatil', 10000, 2500.50, 'TRY', '2026-06-01T10:00:00Z'),
  ('20000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-0000000000c3', 'Araba', 50000, 0, 'TRY', '2026-07-01T10:00:00Z'),
  ('20000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-0000000000d4', 'Laptop', 1500, 300, 'EUR', '2026-08-01T10:00:00Z');

-- @phase after
do $$
declare
  c constant uuid := '00000000-0000-0000-0000-0000000000c3';
  d constant uuid := '00000000-0000-0000-0000-0000000000d4';
  g1 constant uuid := '20000000-0000-0000-0000-000000000001';
  g2 constant uuid := '20000000-0000-0000-0000-000000000002';
  g3 constant uuid := '20000000-0000-0000-0000-000000000003';
  n int;
  v numeric;
  s numeric;
  ok boolean;
begin
  -- 1) Backfill: tutarı olan her hedefe tek 'initial' (oluşturulma günüyle), tutarlar değişmedi.
  select count(*) into n from public.goal_contributions where kind = 'initial' and goal_id in (g1, g2, g3);
  if n <> 2 then raise exception 'FAIL backfill: % initial (2 bekleniyordu)', n; end if;
  select current_amount into v from public.goals where id = g1;
  if v <> 2500.50 then raise exception 'FAIL backfill: g1 tutarı değişti (%)', v; end if;
  select (contributed_on = '2026-06-01') into strict ok
    from public.goal_contributions where goal_id = g1 and kind = 'initial';
  if not ok then raise exception 'FAIL backfill: initial tarihi hedefin oluşturulma günü değil'; end if;

  -- Kullanıcı c olarak (Supabase gibi).
  perform set_config('request.jwt.claim.sub', c::text, true);
  set local role authenticated;

  -- 2) Yeni uygulama: manuel katkı → hedef tutarı kuruş doğruluğuyla artar.
  insert into public.goal_contributions (goal_id, user_id, amount, note, contributed_on)
  values (g1, c, 100.25, 'maaştan', '2026-12-08');
  select current_amount into v from public.goals where id = g1;
  if v <> 2600.75 then raise exception 'FAIL manual +: % (2600.75 bekleniyordu)', v; end if;

  -- 3) Eksi katkı hedefteki tutarla sınırlanır, bakiye eksiye düşmez.
  insert into public.goal_contributions (goal_id, user_id, amount) values (g2, c, 50);
  insert into public.goal_contributions (goal_id, user_id, amount) values (g2, c, -80);
  select current_amount into v from public.goals where id = g2;
  if v <> 0 then raise exception 'FAIL clamp: g2 = %', v; end if;
  select amount into v from public.goal_contributions where goal_id = g2 order by created_at desc, amount asc limit 1;
  if v <> -50 then raise exception 'FAIL clamp: kaydedilen eksi katkı % (-50 bekleniyordu)', v; end if;

  -- 4) Boş hedeften çekme reddedilir.
  begin
    insert into public.goal_contributions (goal_id, user_id, amount) values (g2, c, -10);
    raise exception 'FAIL zero: boş hedeften çekme kabul edildi';
  exception when check_violation then null;
  end;

  -- 5) Eski uygulama: current_amount doğrudan güncellenir → 'adjustment' kaydı, döngü yok.
  update public.goals set current_amount = current_amount + 99.25 where id = g1;
  select count(*) into n from public.goal_contributions where goal_id = g1 and kind = 'adjustment';
  if n <> 1 then raise exception 'FAIL legacy: % adjustment', n; end if;
  select amount into v from public.goal_contributions where goal_id = g1 and kind = 'adjustment';
  if v <> 99.25 then raise exception 'FAIL legacy: adjustment %', v; end if;

  -- 6) Değişmez: katkı toplamı = hedef tutarı (her hedef için).
  select count(*) into n from public.goals g
  where g.user_id = c
    and g.current_amount <> coalesce((select sum(amount) from public.goal_contributions x where x.goal_id = g.id), 0);
  if n <> 0 then raise exception 'FAIL invariant: % hedefte toplam tutmuyor', n; end if;

  -- 7) Yeni hedef tutarla oluşturulursa 'initial' kaydı.
  insert into public.goals (id, user_id, name, target_amount, current_amount, currency)
  values ('20000000-0000-0000-0000-000000000009', c, 'Ev', 100000, 750, 'TRY');
  select count(*) into n from public.goal_contributions
  where goal_id = '20000000-0000-0000-0000-000000000009' and kind = 'initial' and amount = 750;
  if n <> 1 then raise exception 'FAIL new goal initial: %', n; end if;

  -- 8) İstemci sistem kaydı ekleyemez.
  begin
    insert into public.goal_contributions (goal_id, user_id, amount, kind) values (g1, c, 1, 'adjustment');
    raise exception 'FAIL rls: adjustment eklenebildi';
  exception when insufficient_privilege then null;
  end;

  -- 9) İzolasyon: başkasının katkısı görünmez, başkasının hedefine katkı eklenemez.
  select count(*) into n from public.goal_contributions where user_id = d;
  if n <> 0 then raise exception 'FAIL isolation: d katkıları görünüyor (%)', n; end if;
  begin
    insert into public.goal_contributions (goal_id, user_id, amount) values (g3, c, 10);
    raise exception 'FAIL isolation: başkasının hedefine katkı';
  exception when foreign_key_violation then null;
  end;
  begin
    insert into public.goal_contributions (goal_id, user_id, amount) values (g3, d, 10);
    raise exception 'FAIL isolation: başkası adına katkı';
  exception when insufficient_privilege then null;
  end;

  -- 10) Güncelleme/silme yok (geçmiş değişmez).
  update public.goal_contributions set amount = 1 where goal_id = g1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL immutability: % satır güncellendi', n; end if;
  delete from public.goal_contributions where goal_id = g1;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL immutability: % satır silindi', n; end if;

  reset role;
  perform set_config('request.jwt.claim.sub', '', true);

  -- 11) d'nin hedefi etkilenmedi.
  select current_amount into v from public.goals where id = g3;
  if v <> 300 then raise exception 'FAIL isolation: g3 = %', v; end if;

  -- 12) Hedef silinince geçmişi de silinir.
  delete from public.goals where id = g2;
  select count(*) into n from public.goal_contributions where goal_id = g2;
  if n <> 0 then raise exception 'FAIL cascade: % katkı kaldı', n; end if;
end $$;
