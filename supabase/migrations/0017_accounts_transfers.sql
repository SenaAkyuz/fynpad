-- ====================================================================
-- MoneyPad — 0017: Hesaplar (cüzdanlar) ve hesaplar arası transfer
--
-- GERİYE UYUMLULUK (eski uygulama sürümleri):
--   * transactions / recurring_rules tablolarına yalnızca NULL olabilen `account_id` eklenir;
--     mevcut sütunlar, check'ler ve RPC imzaları DEĞİŞMEZ.
--   * Eski sürüm account_id göndermez → BEFORE trigger işlemi o para birimindeki varsayılan
--     hesaba ("Ana Hesap") bağlar (yoksa oluşturur). Tekrarlayan kurallardan üretilen
--     işlemler kuralın hesabını (para birimi uyuyorsa) devralır.
--   * Transferler AYRI tabloda tutulur → gelir/gider toplamlarına ve raporlara hiç girmez;
--     eski sürüm transfer kaydını hiç görmez.
--   * Backfill: mevcut her işlem, kendi para birimindeki varsayılan hesaba bağlanır.
--     Varsayılan hesapların başlangıç bakiyesi 0 → mevcut toplamlar birebir korunur.
--
-- GÜVENLİK: tüm yeni tablolar RLS'li (yalnızca kendi satırları). İşlem/transfer/kural başka
-- kullanıcının hesabına (id, user_id) bileşik FK ile veritabanı seviyesinde bağlanamaz.
--
-- Bakiye SAKLANMAZ; her zaman hesaplanır (başlangıç + gelir − gider + gelen − giden
-- transfer). Eşzamanlı yazımlarda bakiye kayması olmaz.
-- ====================================================================

-- ---------- accounts ----------
create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  -- Varsayılan hesapta i18n anahtarı ('accounts.defaultName'); kullanıcı hesaplarında düz metin.
  name text not null check (length(btrim(name)) between 1 and 60),
  type text not null check (type in ('cash', 'bank', 'credit_card', 'savings')),
  currency text not null check (currency in ('TRY', 'USD', 'EUR')),
  -- İşaretli bakiye. Kredi kartında başlangıç borcu NEGATİF tutulur.
  opening_balance numeric(15,2) not null default 0,
  icon_key text,
  -- Yalnızca kredi kartı için (ileride ekstre/taksit/son ödeme özellikleri).
  credit_limit numeric(15,2) check (credit_limit is null or credit_limit > 0),
  statement_day smallint check (statement_day is null or statement_day between 1 and 31),
  due_day smallint check (due_day is null or due_day between 1 and 31),
  is_default boolean not null default false,
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint accounts_id_user_id_key unique (id, user_id),
  constraint accounts_card_fields_only_for_cards check (
    type = 'credit_card' or (credit_limit is null and statement_day is null and due_day is null)
  ),
  constraint accounts_default_not_archived check (not (is_default and archived_at is not null))
);

-- Kullanıcı + para birimi başına en fazla bir varsayılan hesap.
create unique index if not exists accounts_one_default_per_currency
  on public.accounts (user_id, currency) where is_default;
create index if not exists accounts_user_id_idx on public.accounts (user_id, sort_order);

alter table public.accounts enable row level security;

drop policy if exists "Users view own accounts" on public.accounts;
create policy "Users view own accounts" on public.accounts
  for select using (auth.uid() = user_id);
drop policy if exists "Users insert own accounts" on public.accounts;
create policy "Users insert own accounts" on public.accounts
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users update own accounts" on public.accounts;
create policy "Users update own accounts" on public.accounts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own accounts" on public.accounts;
create policy "Users delete own accounts" on public.accounts
  for delete using (auth.uid() = user_id);

drop trigger if exists on_account_updated on public.accounts;
create trigger on_account_updated
  before update on public.accounts
  for each row execute procedure public.handle_updated_at();

-- ---------- transfers ----------
create table if not exists public.transfers (
  -- İstemci UUID'si kabul edilir → çevrimdışı kuyruğun tekrar denemesi çift kayıt üretmez.
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  from_account_id uuid not null,
  to_account_id uuid not null,
  -- Gönderen hesabın para biriminde çıkan / alan hesabın para biriminde giren tutar.
  from_amount numeric(15,2) not null check (from_amount > 0),
  to_amount numeric(15,2) not null check (to_amount > 0),
  date date not null default current_date,
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transfers_distinct_accounts check (from_account_id <> to_account_id),
  constraint transfers_from_owner_fk foreign key (from_account_id, user_id)
    references public.accounts (id, user_id),
  constraint transfers_to_owner_fk foreign key (to_account_id, user_id)
    references public.accounts (id, user_id)
);

create index if not exists transfers_user_date_idx on public.transfers (user_id, date desc);
create index if not exists transfers_from_idx on public.transfers (from_account_id);
create index if not exists transfers_to_idx on public.transfers (to_account_id);

alter table public.transfers enable row level security;

drop policy if exists "Users view own transfers" on public.transfers;
create policy "Users view own transfers" on public.transfers
  for select using (auth.uid() = user_id);
drop policy if exists "Users insert own transfers" on public.transfers;
create policy "Users insert own transfers" on public.transfers
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users update own transfers" on public.transfers;
create policy "Users update own transfers" on public.transfers
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own transfers" on public.transfers;
create policy "Users delete own transfers" on public.transfers
  for delete using (auth.uid() = user_id);

drop trigger if exists on_transfer_updated on public.transfers;
create trigger on_transfer_updated
  before update on public.transfers
  for each row execute procedure public.handle_updated_at();

-- Aynı para birimli hesaplar arasında giden ve gelen tutar eşit olmalı.
create or replace function public.validate_transfer()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  from_cur text;
  to_cur text;
begin
  select currency into from_cur from public.accounts where id = new.from_account_id;
  select currency into to_cur from public.accounts where id = new.to_account_id;
  if from_cur = to_cur and new.from_amount <> new.to_amount then
    raise exception 'transfer_amount_mismatch' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists before_transfer_write on public.transfers;
create trigger before_transfer_write
  before insert or update on public.transfers
  for each row execute procedure public.validate_transfer();

-- ---------- varsayılan hesap ----------
create or replace function public.ensure_default_account(p_user_id uuid, p_currency text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select id into v_id from public.accounts
  where user_id = p_user_id and currency = p_currency and is_default;
  if v_id is not null then
    return v_id;
  end if;

  insert into public.accounts (user_id, name, type, currency, is_default, sort_order)
  values (p_user_id, 'accounts.defaultName', 'cash', p_currency, true, 0)
  on conflict (user_id, currency) where is_default do nothing
  returning id into v_id;

  if v_id is null then
    -- Eşzamanlı başka bir yazım az önce oluşturdu.
    select id into v_id from public.accounts
    where user_id = p_user_id and currency = p_currency and is_default;
  end if;
  return v_id;
end;
$$;

revoke all on function public.ensure_default_account(uuid, text) from public, anon, authenticated;

-- Uygulama: ilk açılışta profil para biriminde varsayılan hesabı garanti eder.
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
  if p_currency not in ('TRY', 'USD', 'EUR') then
    raise exception 'invalid_currency' using errcode = '22023';
  end if;
  return public.ensure_default_account(v_uid, p_currency);
end;
$$;

revoke all on function public.ensure_my_default_account(text) from public, anon;
grant execute on function public.ensure_my_default_account(text) to authenticated;

-- ---------- transactions.account_id ----------
alter table public.transactions add column if not exists account_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'transactions_account_owner_fk'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_account_owner_fk
      foreign key (account_id, user_id)
      references public.accounts (id, user_id);
  end if;
end $$;

create index if not exists transactions_account_id_idx on public.transactions (account_id);

-- ---------- recurring_rules.account_id ----------
alter table public.recurring_rules add column if not exists account_id uuid;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'recurring_rules_account_owner_fk'
      and conrelid = 'public.recurring_rules'::regclass
  ) then
    -- Hesap silinirse kural yaşamaya devam eder; işlemleri varsayılan hesaba düşer.
    alter table public.recurring_rules
      add constraint recurring_rules_account_owner_fk
      foreign key (account_id, user_id)
      references public.accounts (id, user_id)
      on delete set null (account_id);
  end if;
end $$;

-- İşlemin hesabını çözer ve para birimi tutarlılığını sağlar.
create or replace function public.resolve_transaction_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  acc_currency text;
  rule_account uuid;
begin
  -- Eski sürüm bir düzenlemede yalnızca para birimini değiştirdiyse (hesap aynı kaldı)
  -- hesap artık uyuşmaz → yeni para biriminin varsayılan hesabına taşı.
  if tg_op = 'UPDATE'
     and new.account_id is not null
     and new.account_id is not distinct from old.account_id
     and new.currency is distinct from old.currency then
    select currency into acc_currency from public.accounts where id = new.account_id;
    if acc_currency is distinct from new.currency then
      new.account_id := null;
    end if;
  end if;

  if new.account_id is null and new.recurring_rule_id is not null then
    select a.id into rule_account
    from public.recurring_rules r
    join public.accounts a on a.id = r.account_id and a.user_id = r.user_id
    where r.id = new.recurring_rule_id
      and r.user_id = new.user_id
      and a.currency = new.currency;
    new.account_id := rule_account;
  end if;

  if new.account_id is null then
    new.account_id := public.ensure_default_account(new.user_id, new.currency);
    return new;
  end if;

  select currency into acc_currency
  from public.accounts where id = new.account_id and user_id = new.user_id;
  if acc_currency is not null and acc_currency <> new.currency then
    raise exception 'account_currency_mismatch' using errcode = '23514';
  end if;
  -- acc_currency null → hesap yok/başkasının: bileşik FK reddeder.
  return new;
end;
$$;

drop trigger if exists before_transaction_resolve_account on public.transactions;
create trigger before_transaction_resolve_account
  before insert or update on public.transactions
  for each row execute procedure public.resolve_transaction_account();

-- İçinde işlem/transfer olan hesabın para birimi değiştirilemez.
create or replace function public.guard_account_currency()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency and (
    exists (select 1 from public.transactions where account_id = old.id)
    or exists (
      select 1 from public.transfers
      where from_account_id = old.id or to_account_id = old.id
    )
  ) then
    raise exception 'account_currency_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists before_account_currency_change on public.accounts;
create trigger before_account_currency_change
  before update of currency on public.accounts
  for each row execute procedure public.guard_account_currency();

-- ---------- backfill (idempotent) ----------
-- updated_at'ı değiştirmemek için güncelleme tetikleyicisi backfill boyunca kapatılır.
alter table public.transactions disable trigger on_transaction_updated;

insert into public.accounts (user_id, name, type, currency, is_default, sort_order)
select distinct t.user_id, 'accounts.defaultName', 'cash', t.currency, true, 0
from public.transactions t
where t.account_id is null
on conflict (user_id, currency) where is_default do nothing;

update public.transactions t
set account_id = a.id
from public.accounts a
where t.account_id is null
  and a.user_id = t.user_id
  and a.currency = t.currency
  and a.is_default;

alter table public.transactions enable trigger on_transaction_updated;

-- Profil para biriminde de varsayılan hesap (hiç işlemi olmayan kullanıcılar dahil).
insert into public.accounts (user_id, name, type, currency, is_default, sort_order)
select p.id, 'accounts.defaultName', 'cash', p.default_currency, true, 0
from public.profiles p
on conflict (user_id, currency) where is_default do nothing;
