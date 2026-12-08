-- ====================================================================
-- 0022: Ana para birimi (profiles.main_currency).
-- Kullanıcının tek para birimi tercihi: yeni kayıtların varsayılanı ve toplamların gösterildiği
-- para birimi. ECB'nin 30 para biriminden biri olabilir.
--
-- Geriye uyumlu:
--  - Yeni sütun NULL olabilir; NULL → uygulama profiles.default_currency'yi kullanır.
--  - profiles.default_currency DEĞİŞMEZ ve TRY/USD/EUR'da kalır: eski uygulama sürümleri yalnızca
--    bu sütunu okur. Ana para birimi bu üçünden biriyse uygulama iki sütunu birlikte yazar.
--  - Hiçbir mevcut satır güncellenmez; kayıt tutarları/para birimleri hiç değişmez.
-- İdempotent: tekrar çalıştırılabilir.
-- ====================================================================

alter table public.profiles add column if not exists main_currency text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass and conname = 'profiles_main_currency_supported'
  ) then
    alter table public.profiles
      add constraint profiles_main_currency_supported check (
        main_currency is null or main_currency in (
          'TRY','USD','EUR','GBP','CHF','JPY','CAD','AUD','NZD','SEK','NOK','DKK',
          'PLN','CZK','HUF','RON','ISK','ILS','CNY','HKD','SGD','KRW','INR','IDR',
          'MYR','PHP','THB','BRL','MXN','ZAR'
        )
      ) not valid;
    alter table public.profiles validate constraint profiles_main_currency_supported;
  end if;
end;
$$;

comment on column public.profiles.main_currency is
  'Ana para birimi (30 ECB para birimi). NULL ise default_currency geçerlidir.';
