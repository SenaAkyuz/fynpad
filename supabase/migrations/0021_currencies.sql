-- ====================================================================
-- 0021: Çoklu para birimi (ECB'nin günlük kur yayımladığı 30 para birimi).
-- Geriye uyumlu: yalnızca CHECK kısıtları genişler; mevcut veri değişmez.
-- profiles.default_currency BİLEREK TRY/USD/EUR'da kalır (eski uygulama sürümleri
-- varsayılan para birimini tanımazsa işlem ekleyemezdi).
-- İdempotent: tekrar çalıştırılabilir.
-- ====================================================================

do $$
declare
  list constant text :=
    '''TRY'',''USD'',''EUR'',''GBP'',''CHF'',''JPY'',''CAD'',''AUD'',''NZD'',''SEK'',''NOK'',''DKK'','
    '''PLN'',''CZK'',''HUF'',''RON'',''ISK'',''ILS'',''CNY'',''HKD'',''SGD'',''KRW'',''INR'',''IDR'','
    '''MYR'',''PHP'',''THB'',''BRL'',''MXN'',''ZAR''';
  tbl text;
  con record;
  cname text;
begin
  foreach tbl in array array[
    'transactions', 'recurring_rules', 'category_budgets', 'goals', 'accounts', 'installment_plans', 'debts'
  ] loop
    if to_regclass('public.' || tbl) is null then
      continue;
    end if;
    cname := tbl || '_currency_supported';
    -- Eski otomatik adlı "currency in ('TRY','USD','EUR')" kısıtlarını kaldır.
    for con in
      select c.conname
      from pg_constraint c
      where c.conrelid = ('public.' || tbl)::regclass
        and c.contype = 'c'
        and c.conname <> cname
        and pg_get_constraintdef(c.oid) ~ '\mcurrency\M'
        and pg_get_constraintdef(c.oid) !~ 'default_currency'
    loop
      execute format('alter table public.%I drop constraint %I', tbl, con.conname);
    end loop;
    if not exists (
      select 1 from pg_constraint
      where conrelid = ('public.' || tbl)::regclass and conname = cname
    ) then
      -- NOT VALID + VALIDATE: yazmaları uzun süre kilitlemeden mevcut satırları doğrular.
      execute format(
        'alter table public.%I add constraint %I check (currency in (%s)) not valid', tbl, cname, list
      );
      execute format('alter table public.%I validate constraint %I', tbl, cname);
    end if;
  end loop;
end;
$$;

-- Varsayılan hesap RPC'si: yeni para birimlerinde de varsayılan hesap açılabilir.
create or replace function public.ensure_my_default_account(p_currency text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_currency is null or p_currency not in (
    'TRY','USD','EUR','GBP','CHF','JPY','CAD','AUD','NZD','SEK','NOK','DKK','PLN','CZK','HUF',
    'RON','ISK','ILS','CNY','HKD','SGD','KRW','INR','IDR','MYR','PHP','THB','BRL','MXN','ZAR'
  ) then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  return public.ensure_default_account(v_uid, p_currency);
end;
$$;

revoke all on function public.ensure_my_default_account(text) from public, anon;
grant execute on function public.ensure_my_default_account(text) to authenticated;
