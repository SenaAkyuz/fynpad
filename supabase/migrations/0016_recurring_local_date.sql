-- ====================================================================
-- MoneyPad (FynPad) — 0016: tekrarlayan işlemler kullanıcının YEREL tarihine göre
-- ====================================================================
--
-- Bu migration YIKICI DEĞİLDİR: bir kolon ekler, fonksiyonları yeniden tanımlar ve cron
-- zamanlamasını günceller. Hiçbir veri silinmez/değiştirilmez.
--
-- Sorun: üretim sınırı sunucunun UTC `current_date`'iydi. Türkiye (UTC+3) için yerel
-- 00:00–03:00 arasında sunucu hâlâ "dün"deydi → o günün tekrarlayan işlemleri ancak 03:00'ten
-- sonra oluşuyordu; gece işi de (00:05 UTC = 03:05 TR) aynı gecikmeyle çalışıyordu.
-- Negatif ofsetli bölgelerde ise gece işi işlemi kullanıcının yerel gününden ÖNCE üretebiliyordu.
--
-- Çözüm:
--   1. profiles.timezone (IANA adı, ör. 'Europe/Istanbul'). İstemci set_my_timezone() ile yazar.
--   2. user_local_date(user_id): kullanıcının saat dilimindeki bugünün tarihi (geçersiz/boş → UTC).
--   3. Tüm sınırlar (istemci RPC'si, kural oluşturma catch-up'ı, gece işi) current_date yerine
--      user_local_date kullanır → işlem yerel gece yarısında üretilebilir, asla yerel günden önce değil.
--   4. Gece işi saatlik çalışır: her kullanıcının yerel gece yarısından en geç ~1 saat sonra
--      işlemler oluşur (uygulama açıldığında zaten anında oluşur). İş idempotent ve hafiftir.
--
-- Güvenlik sınırları (0011/0012) aynen korunur: search_path = '', auth.uid(), geleceğe üretim yok,
-- 400 günlük catch-up penceresi, (recurring_rule_id, date) unique index + ROW_COUNT sayacı.

-- 1) Kolon ------------------------------------------------------------
alter table public.profiles add column if not exists timezone text;

-- 2) Yerel tarih -------------------------------------------------------
create or replace function public.user_local_date(p_user_id uuid)
returns date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz text;
begin
  select p.timezone into tz from public.profiles p where p.id = p_user_id;
  if tz is null or not exists (select 1 from pg_catalog.pg_timezone_names where name = tz) then
    tz := 'UTC';
  end if;
  return (pg_catalog.now() at time zone tz)::date;
end;
$$;

revoke all on function public.user_local_date(uuid) from public, anon, authenticated;

-- 3) İstemcinin saat dilimini kaydetmesi -------------------------------
create or replace function public.set_my_timezone(p_timezone text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_timezone is null or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = p_timezone
  ) then
    raise exception 'Invalid timezone';
  end if;
  update public.profiles
  set timezone = p_timezone
  where id = current_user_id and timezone is distinct from p_timezone;
end;
$$;

revoke all on function public.set_my_timezone(text) from public, anon;
grant execute on function public.set_my_timezone(text) to authenticated;

-- 4) process_recurring_rules: sınır = kullanıcının yerel bugünü ----------
create or replace function public.process_recurring_rules(
  p_user_id uuid,
  p_target_date date default current_date
) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.recurring_rules%rowtype;
  cur_date date;
  upto date;
  created_count int := 0;
  already_exists boolean;
  inserted_rows int;
  max_catchup_days constant int := 400;
  earliest_allowed date;
  local_today date := public.user_local_date(p_user_id);
begin
  -- Geleceğe (kullanıcının yerel bugününden sonrasına) işlem üretme.
  p_target_date := least(coalesce(p_target_date, local_today), local_today);
  earliest_allowed := p_target_date - max_catchup_days;

  for r in
    select * from public.recurring_rules
    where user_id = p_user_id
      and active = true
      and start_date <= p_target_date
      and (end_date is null or end_date >= start_date)
  loop
    cur_date := greatest(
      r.start_date,
      coalesce(r.last_generated_date + interval '1 day', r.start_date)::date
    );
    cur_date := greatest(cur_date, earliest_allowed);
    upto := least(p_target_date, coalesce(r.end_date, p_target_date));

    while cur_date <= upto loop
      if public.recurring_rule_fires_on(r, cur_date) then
        select exists(
          select 1 from public.transactions
          where recurring_rule_id = r.id and date = cur_date
        ) into already_exists;

        if not already_exists then
          insert into public.transactions (
            user_id, category_id, amount, currency, kind, date, note, recurring_rule_id
          ) values (
            r.user_id, r.category_id, r.amount, r.currency, r.kind, cur_date, r.note, r.id
          )
          on conflict (recurring_rule_id, date) where recurring_rule_id is not null
          do nothing;

          get diagnostics inserted_rows = row_count;
          created_count := created_count + inserted_rows;
        end if;
      end if;

      cur_date := cur_date + interval '1 day';
    end loop;

    if upto >= r.start_date then
      update public.recurring_rules
      set last_generated_date = greatest(coalesce(last_generated_date, upto), upto)
      where id = r.id;
    end if;
  end loop;

  return created_count;
end;
$$;

revoke all on function public.process_recurring_rules(uuid, date) from public, anon, authenticated;

-- 5) İstemci RPC'si ------------------------------------------------------
create or replace function public.process_my_recurring_rules(
  p_target_date date default current_date
) returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  local_today date;
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;
  local_today := public.user_local_date(current_user_id);
  return public.process_recurring_rules(
    current_user_id,
    least(coalesce(p_target_date, local_today), local_today)
  );
end;
$$;

revoke all on function public.process_my_recurring_rules(date) from public, anon;
grant execute on function public.process_my_recurring_rules(date) to authenticated;

-- 6) Gece işi: her kullanıcı kendi yerel bugününe kadar ---------------------
create or replace function public.process_recurring_rules_all_users()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  total_created int := 0;
begin
  for u in select distinct user_id from public.recurring_rules where active = true loop
    total_created := total_created
      + public.process_recurring_rules(u.user_id, public.user_local_date(u.user_id));
  end loop;
  return total_created;
end;
$$;

revoke all on function public.process_recurring_rules_all_users() from public, anon, authenticated;

-- 7) Kural oluşturma: catch-up sınırı yerel bugün (0015 gövdesi, tek fark son perform) ---
create or replace function public.create_recurring_rule_with_initial_transaction(
  p_client_request_id uuid,
  p_category_id uuid,
  p_amount numeric,
  p_currency text,
  p_kind text,
  p_note text,
  p_frequency text,
  p_day_of_week int,
  p_day_of_month int,
  p_month_of_year int,
  p_start_date date,
  p_end_date date,
  p_initial_transaction_date date
) returns public.recurring_rules
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := auth.uid();
  created_rule public.recurring_rules%rowtype;
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;
  if p_client_request_id is null then
    raise exception 'client_request_id is required';
  end if;
  if not exists (
    select 1 from public.categories
    where id = p_category_id and user_id = current_user_id
  ) then
    raise exception 'Category is not available to current user';
  end if;

  insert into public.recurring_rules (
    user_id, category_id, amount, currency, kind, note,
    frequency, day_of_week, day_of_month, month_of_year,
    start_date, end_date, client_request_id
  ) values (
    current_user_id, p_category_id, p_amount, p_currency, p_kind, p_note,
    p_frequency, p_day_of_week, p_day_of_month, p_month_of_year,
    p_start_date, p_end_date, p_client_request_id
  )
  on conflict (user_id, client_request_id) where client_request_id is not null
  do nothing
  returning * into created_rule;

  if created_rule.id is null then
    select * into created_rule
    from public.recurring_rules
    where user_id = current_user_id
      and client_request_id = p_client_request_id;
  end if;

  if p_initial_transaction_date is not null then
    insert into public.transactions (
      user_id, category_id, amount, currency, kind, date, note, recurring_rule_id
    ) values (
      current_user_id, created_rule.category_id, created_rule.amount, created_rule.currency,
      created_rule.kind, p_initial_transaction_date, created_rule.note, created_rule.id
    )
    on conflict (recurring_rule_id, date) where recurring_rule_id is not null
    do nothing;
  end if;

  perform public.process_recurring_rules(current_user_id, public.user_local_date(current_user_id));
  return created_rule;
end;
$$;

revoke all on function public.create_recurring_rule_with_initial_transaction(
  uuid, uuid, numeric, text, text, text, text, int, int, int, date, date, date
) from public, anon;
grant execute on function public.create_recurring_rule_with_initial_transaction(
  uuid, uuid, numeric, text, text, text, text, int, int, int, date, date, date
) to authenticated;

-- 8) Cron: saatlik (her saatin 5. dakikası) ---------------------------------
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule('fynpad-recurring-rules')
      where exists (select 1 from cron.job where jobname = 'fynpad-recurring-rules');
    perform cron.schedule(
      'fynpad-recurring-rules',
      '5 * * * *',
      $cron$select public.process_recurring_rules_all_users()$cron$
    );
  else
    raise notice 'pg_cron extension not enabled — schedule skipped.';
  end if;
exception when others then
  raise notice 'pg_cron schedule skipped (%).', sqlerrm;
end;
$$;

-- ====================================================================
-- DOĞRULAMA (elle, SQL Editor)
-- ====================================================================
--   select public.user_local_date(auth.uid());            -- oturumla: yerel bugün
--   select timezone from public.profiles limit 5;           -- istemci açıldıktan sonra dolu olmalı
--   select jobname, schedule from cron.job;                 -- 'fynpad-recurring-rules' | '5 * * * *'
