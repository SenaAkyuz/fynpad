-- ====================================================================
-- MoneyPad — 0019: Taksitler, borç/alacak
--
-- Geriye uyumlu ve veri kaybetmeyen tasarım:
--   * Mevcut tabloların hiçbir sütunu değişmez/silinmez. transactions'a yalnızca boş
--     geçilebilen installment_plan_id / installment_no eklenir (eski sürümler görmez).
--   * Taksit planı (installment_plans): sunucu, vadesi gelen taksitleri kullanıcının YEREL
--     bugününe kadar normal gider işlemi olarak yazar (tekrarlayan işlemlerle aynı akış).
--     Gelecek taksitler istemcide yalnızca "planlı öğe"dir → iki kez sayılmaz.
--     Kalan borç = toplam − iade − işlenen; işlenen tutar planda tutulur (kullanıcı bir taksit
--     işlemini silse/düzenlese bile kalan taksitler yeniden hesaplanmaz, çift sayılmaz).
--   * Borç/alacak (debts, debt_payments): bakiye saklanmaz, hareketlerden hesaplanır →
--     borç ve ödeme kayıtları tek satırlık yazımlardır, hesap bakiyesiyle atomik tutarlıdır.
--     Fazla ödeme tetikleyicide (satır kilidiyle) reddedilir. Gelir/gider DEĞİLDİR.
--   * Tetikleyici fonksiyonları istemciden çağrılamaz; durum değiştiren işlemler RPC'dir.
-- Tekrar çalıştırılabilir (idempotent).
-- ====================================================================

-- ---------- categories (id, user_id) benzersizliği: sahiplik FK'si için ----------
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'categories_id_user_unique' and conrelid = 'public.categories'::regclass
  ) then
    alter table public.categories add constraint categories_id_user_unique unique (id, user_id);
  end if;
end $$;

-- ====================================================================
-- TAKSİTLER
-- ====================================================================
create table if not exists public.installment_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  account_id uuid not null,
  category_id uuid not null,
  currency text not null check (currency in ('TRY', 'USD', 'EUR')),
  total_amount numeric(15,2) not null check (total_amount > 0),
  installment_count smallint not null check (installment_count between 2 and 36),
  -- 1. taksit alışveriş günü, sonrakiler her ay aynı gün (kısa ayda ayın son günü).
  purchase_date date not null,
  note text check (note is null or length(note) <= 500),
  status text not null default 'active'
    check (status in ('active', 'completed', 'closed', 'cancelled')),
  -- Sunucu yönetir:
  generated_count smallint not null default 0,
  posted_amount numeric(15,2) not null default 0,
  refunded_amount numeric(15,2) not null default 0,
  ended_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint installment_plans_account_owner_fk
    foreign key (account_id, user_id) references public.accounts (id, user_id),
  constraint installment_plans_category_owner_fk
    foreign key (category_id, user_id) references public.categories (id, user_id),
  constraint installment_plans_amounts check (
    posted_amount >= 0 and refunded_amount >= 0
    and posted_amount + refunded_amount <= total_amount
  ),
  constraint installment_plans_generated check (generated_count between 0 and installment_count)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'installment_plans_id_user_unique'
      and conrelid = 'public.installment_plans'::regclass
  ) then
    alter table public.installment_plans
      add constraint installment_plans_id_user_unique unique (id, user_id);
  end if;
end $$;

create index if not exists installment_plans_user_idx on public.installment_plans (user_id, status);
create index if not exists installment_plans_account_idx on public.installment_plans (account_id);

alter table public.installment_plans enable row level security;

drop policy if exists "Users view own installment plans" on public.installment_plans;
create policy "Users view own installment plans" on public.installment_plans
  for select using (auth.uid() = user_id);

-- Oluşturma doğrudan (çevrimdışı kuyruk, istemci UUID'si). Güncelleme/silme yalnızca RPC ile.
drop policy if exists "Users insert own installment plans" on public.installment_plans;
create policy "Users insert own installment plans" on public.installment_plans
  for insert with check (auth.uid() = user_id);

drop trigger if exists on_installment_plan_updated on public.installment_plans;
create trigger on_installment_plan_updated
  before update on public.installment_plans
  for each row execute procedure public.handle_updated_at();

-- ---------- transactions: taksit bağlantısı ----------
alter table public.transactions add column if not exists installment_plan_id uuid;
alter table public.transactions add column if not exists installment_no smallint;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'transactions_installment_owner_fk'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_installment_owner_fk
      foreign key (installment_plan_id, user_id)
      references public.installment_plans (id, user_id)
      on delete set null (installment_plan_id);
  end if;
end $$;

create unique index if not exists transactions_installment_unique
  on public.transactions (installment_plan_id, installment_no)
  where installment_plan_id is not null;

-- İstemci taksit bağlantısını kendisi kuramaz/değiştiremez (yalnızca sunucu üretir).
-- Eski sürümler bu sütunlara hiç dokunmaz; güncellemelerde değer korunur.
create or replace function public.guard_transaction_installment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('moneypad.installment_sync', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.installment_plan_id is not null or new.installment_no is not null then
      raise exception 'installment_link_forbidden' using errcode = '42501';
    end if;
  elsif new.installment_plan_id is distinct from old.installment_plan_id
     or new.installment_no is distinct from old.installment_no then
    -- Plan silindiğinde FK'nin "set null"ı da buradan geçer: yalnızca boşaltmaya izin ver.
    if new.installment_plan_id is not null or new.installment_no is distinct from old.installment_no then
      raise exception 'installment_link_forbidden' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists before_transaction_installment_guard on public.transactions;
create trigger before_transaction_installment_guard
  before insert or update on public.transactions
  for each row execute procedure public.guard_transaction_installment();

-- Plan oluşturma doğrulaması: kredi kartı, aynı para birimi, gider kategorisi.
-- Sunucu alanları istemciden gelse bile sıfırlanır.
create or replace function public.validate_installment_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  acc record;
  cat_kind text;
begin
  select type, currency, archived_at into acc
  from public.accounts where id = new.account_id and user_id = new.user_id;
  if acc is null then
    raise exception 'account_not_found' using errcode = '23503';
  end if;
  if acc.type <> 'credit_card' then
    raise exception 'installment_requires_credit_card' using errcode = '23514';
  end if;
  if acc.currency <> new.currency then
    raise exception 'account_currency_mismatch' using errcode = '23514';
  end if;
  select kind into cat_kind from public.categories where id = new.category_id and user_id = new.user_id;
  if cat_kind is distinct from 'expense' then
    raise exception 'installment_requires_expense_category' using errcode = '23514';
  end if;
  new.status := 'active';
  new.generated_count := 0;
  new.posted_amount := 0;
  new.refunded_amount := 0;
  new.ended_on := null;
  return new;
end;
$$;

drop trigger if exists before_installment_plan_insert on public.installment_plans;
create trigger before_installment_plan_insert
  before insert on public.installment_plans
  for each row execute procedure public.validate_installment_plan();

-- n. taksitin tarihi: alışveriş günü + (n−1) ay; Postgres kısa ayda ayın son gününe sığdırır.
create or replace function public.installment_due_date(p_purchase date, p_no int)
returns date
language sql
immutable
set search_path = ''
as $$ select (p_purchase + make_interval(months => p_no - 1))::date $$;

-- Bir planın vadesi gelen taksitlerini yazar. Tutar: kalan / kalan adet, kuruş artığı
-- sıradaki taksite (toplam her zaman tam tutar). Plan satırı kilitlenir → eşzamanlı güvenli.
create or replace function public.process_installment_plan(p_plan_id uuid, p_until date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.installment_plans%rowtype;
  n int;
  d date;
  remaining_cents bigint;
  left_count int;
  amt_cents bigint;
  created int := 0;
begin
  select * into p from public.installment_plans where id = p_plan_id for update;
  if p.id is null or p.status <> 'active' then
    return 0;
  end if;

  perform set_config('moneypad.installment_sync', 'on', true);
  while p.generated_count < p.installment_count loop
    n := p.generated_count + 1;
    d := public.installment_due_date(p.purchase_date, n);
    exit when d > p_until;
    remaining_cents := round((p.total_amount - p.refunded_amount - p.posted_amount) * 100);
    left_count := p.installment_count - p.generated_count;
    amt_cents := remaining_cents - floor(remaining_cents::numeric / left_count) * (left_count - 1);
    if amt_cents > 0 then
      insert into public.transactions (
        user_id, category_id, amount, currency, kind, date, note, account_id,
        installment_plan_id, installment_no
      ) values (
        p.user_id, p.category_id, amt_cents / 100.0, p.currency, 'expense', d, p.note,
        p.account_id, p.id, n
      )
      on conflict (installment_plan_id, installment_no) where installment_plan_id is not null
      do nothing;
      created := created + 1;
    end if;
    p.posted_amount := p.posted_amount + amt_cents / 100.0;
    p.generated_count := n;
  end loop;
  perform set_config('moneypad.installment_sync', '', true);

  if p.generated_count >= p.installment_count then
    p.status := 'completed';
    p.ended_on := public.installment_due_date(p.purchase_date, p.installment_count);
  end if;
  update public.installment_plans
     set generated_count = p.generated_count,
         posted_amount = p.posted_amount,
         status = p.status,
         ended_on = p.ended_on
   where id = p.id;
  return created;
end;
$$;

-- Yeni plan: vadesi gelenler (genelde 1. taksit) hemen yazılır.
create or replace function public.after_installment_plan_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.process_installment_plan(new.id, public.user_local_date(new.user_id));
  return new;
end;
$$;

drop trigger if exists after_installment_plan_insert on public.installment_plans;
create trigger after_installment_plan_insert
  after insert on public.installment_plans
  for each row execute procedure public.after_installment_plan_insert();

create or replace function public.process_installment_plans(p_user_id uuid, p_until date)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  total int := 0;
begin
  for r in
    select id from public.installment_plans
    where user_id = p_user_id and status = 'active'
    order by created_at
  loop
    total := total + public.process_installment_plan(r.id, p_until);
  end loop;
  return total;
end;
$$;

-- Planı sahibine göre kilitleyerek getirir (RPC'ler için).
create or replace function public.lock_my_installment_plan(p_plan_id uuid)
returns public.installment_plans
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.installment_plans%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into p from public.installment_plans
  where id = p_plan_id and user_id = auth.uid() for update;
  if p.id is null then
    raise exception 'installment_plan_not_found' using errcode = 'P0002';
  end if;
  return p;
end;
$$;

-- Erken kapatma: kalan borç bugün tek işlem olarak yazılır, plan kapanır. Tekrar çağrı no-op.
create or replace function public.close_my_installment_plan(p_plan_id uuid)
returns public.installment_plans
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.installment_plans%rowtype;
  today date;
  remaining numeric(15,2);
begin
  p := public.lock_my_installment_plan(p_plan_id);
  if p.status <> 'active' then
    return p;
  end if;
  today := public.user_local_date(p.user_id);
  -- Önce vadesi gelmiş olanları normal yaz (kapatma tarihi öncesi taksitler).
  perform public.process_installment_plan(p.id, today);
  select * into p from public.installment_plans where id = p_plan_id;
  if p.status <> 'active' then
    return p;
  end if;
  remaining := p.total_amount - p.refunded_amount - p.posted_amount;
  if remaining > 0 then
    perform set_config('moneypad.installment_sync', 'on', true);
    insert into public.transactions (
      user_id, category_id, amount, currency, kind, date, note, account_id,
      installment_plan_id, installment_no
    ) values (
      p.user_id, p.category_id, remaining, p.currency, 'expense', today, p.note,
      p.account_id, p.id, p.generated_count + 1
    )
    on conflict (installment_plan_id, installment_no) where installment_plan_id is not null
    do nothing;
    perform set_config('moneypad.installment_sync', '', true);
  end if;
  update public.installment_plans
     set status = 'closed',
         posted_amount = p.posted_amount + greatest(remaining, 0),
         generated_count = installment_count,
         ended_on = today
   where id = p.id
  returning * into p;
  return p;
end;
$$;

-- İptal: alışveriş tamamen geri alınır. İşlenmiş taksit işlemleri silinir (kart borcu düşer),
-- gelecek taksitler üretilmez. Tekrar çağrı no-op.
create or replace function public.cancel_my_installment_plan(p_plan_id uuid)
returns public.installment_plans
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.installment_plans%rowtype;
begin
  p := public.lock_my_installment_plan(p_plan_id);
  if p.status = 'cancelled' then
    return p;
  end if;
  if p.status = 'closed' then
    raise exception 'installment_plan_closed' using errcode = '23514';
  end if;
  delete from public.transactions where installment_plan_id = p.id and user_id = p.user_id;
  update public.installment_plans
     set status = 'cancelled',
         posted_amount = 0,
         refunded_amount = total_amount,
         ended_on = public.user_local_date(p.user_id)
   where id = p.id
  returning * into p;
  return p;
end;
$$;

-- Kısmi iade: henüz işlenmemiş kalan borçtan düşer; kalan taksitler yeniden bölünür.
-- p_expected_refunded: istemcinin gördüğü iade toplamı → çift gönderim tek iade olur.
create or replace function public.refund_my_installment_plan(
  p_plan_id uuid,
  p_amount numeric,
  p_expected_refunded numeric
) returns public.installment_plans
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.installment_plans%rowtype;
  remaining numeric(15,2);
begin
  p := public.lock_my_installment_plan(p_plan_id);
  if p.refunded_amount <> round(p_expected_refunded, 2) then
    return p; -- zaten uygulanmış (tekrar gönderim)
  end if;
  if p.status <> 'active' then
    raise exception 'installment_plan_not_active' using errcode = '23514';
  end if;
  if p_amount is null or round(p_amount, 2) <= 0 then
    raise exception 'invalid_amount' using errcode = '22023';
  end if;
  remaining := p.total_amount - p.refunded_amount - p.posted_amount;
  if round(p_amount, 2) > remaining then
    raise exception 'refund_exceeds_remaining' using errcode = '23514';
  end if;
  update public.installment_plans
     set refunded_amount = refunded_amount + round(p_amount, 2),
         status = case when round(p_amount, 2) = remaining then 'closed' else status end,
         generated_count = case when round(p_amount, 2) = remaining then installment_count
                                else generated_count end,
         ended_on = case when round(p_amount, 2) = remaining
                         then public.user_local_date(p.user_id) else ended_on end
   where id = p.id
  returning * into p;
  return p;
end;
$$;

-- ====================================================================
-- BORÇ / ALACAK
-- ====================================================================
create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  -- borrowed: ben borç aldım (yükümlülük) · lent: ben borç verdim (alacak / varlık)
  direction text not null check (direction in ('borrowed', 'lent')),
  person_name text not null check (length(btrim(person_name)) between 1 and 80),
  amount numeric(15,2) not null check (amount > 0),
  currency text not null check (currency in ('TRY', 'USD', 'EUR')),
  -- İsteğe bağlı: para bu hesaptan çıktı (lent) / bu hesaba girdi (borrowed).
  account_id uuid,
  start_date date not null default current_date,
  due_date date,
  note text check (note is null or length(note) <= 500),
  -- Sunucu yönetir (ödemelerin toplamı):
  paid_amount numeric(15,2) not null default 0,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint debts_account_owner_fk
    foreign key (account_id, user_id) references public.accounts (id, user_id),
  constraint debts_paid_range check (paid_amount >= 0 and paid_amount <= amount),
  constraint debts_due_after_start check (due_date is null or due_date >= start_date)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'debts_id_user_unique' and conrelid = 'public.debts'::regclass
  ) then
    alter table public.debts add constraint debts_id_user_unique unique (id, user_id);
  end if;
end $$;

create index if not exists debts_user_idx on public.debts (user_id, settled_at);
create index if not exists debts_account_idx on public.debts (account_id);

alter table public.debts enable row level security;

drop policy if exists "Users view own debts" on public.debts;
create policy "Users view own debts" on public.debts
  for select using (auth.uid() = user_id);
drop policy if exists "Users insert own debts" on public.debts;
create policy "Users insert own debts" on public.debts
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users update own debts" on public.debts;
create policy "Users update own debts" on public.debts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users delete own debts" on public.debts;
create policy "Users delete own debts" on public.debts
  for delete using (auth.uid() = user_id);

drop trigger if exists on_debt_updated on public.debts;
create trigger on_debt_updated
  before update on public.debts
  for each row execute procedure public.handle_updated_at();

create table if not exists public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  debt_id uuid not null,
  amount numeric(15,2) not null check (amount > 0),
  date date not null default current_date,
  -- İsteğe bağlı: tahsilat bu hesaba girdi (lent) / ödeme bu hesaptan çıktı (borrowed).
  account_id uuid,
  note text check (note is null or length(note) <= 200),
  created_at timestamptz not null default now(),
  constraint debt_payments_debt_owner_fk
    foreign key (debt_id, user_id) references public.debts (id, user_id) on delete cascade,
  constraint debt_payments_account_owner_fk
    foreign key (account_id, user_id) references public.accounts (id, user_id)
);

create index if not exists debt_payments_debt_idx on public.debt_payments (debt_id, date desc);
create index if not exists debt_payments_account_idx on public.debt_payments (account_id);

alter table public.debt_payments enable row level security;

drop policy if exists "Users view own debt payments" on public.debt_payments;
create policy "Users view own debt payments" on public.debt_payments
  for select using (auth.uid() = user_id);
drop policy if exists "Users insert own debt payments" on public.debt_payments;
create policy "Users insert own debt payments" on public.debt_payments
  for insert with check (auth.uid() = user_id);
-- Güncelleme yok (yanlış ödeme silinip yeniden girilir); silme var.
drop policy if exists "Users delete own debt payments" on public.debt_payments;
create policy "Users delete own debt payments" on public.debt_payments
  for delete using (auth.uid() = user_id);

-- Borç yazımı: hesap para birimi aynı olmalı; yön/para birimi sonradan değişmez;
-- ödenen tutar ve kapanış yalnızca ödeme tetikleyicisinden gelir.
create or replace function public.validate_debt()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  acc_currency text;
begin
  if new.account_id is not null then
    select currency into acc_currency from public.accounts
    where id = new.account_id and user_id = new.user_id;
    if acc_currency is not null and acc_currency <> new.currency then
      raise exception 'account_currency_mismatch' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.paid_amount := 0;
    new.settled_at := null;
    return new;
  end if;

  if new.direction is distinct from old.direction or new.currency is distinct from old.currency then
    raise exception 'debt_locked_fields' using errcode = '23514';
  end if;
  if coalesce(current_setting('moneypad.debt_sync', true), '') <> 'on' then
    new.paid_amount := old.paid_amount;
  end if;
  if new.amount < new.paid_amount then
    raise exception 'debt_amount_below_paid' using errcode = '23514';
  end if;
  new.settled_at := case
    when new.paid_amount >= new.amount then coalesce(old.settled_at, pg_catalog.now())
    else null
  end;
  return new;
end;
$$;

drop trigger if exists before_debt_write on public.debts;
create trigger before_debt_write
  before insert or update on public.debts
  for each row execute procedure public.validate_debt();

-- Ödeme: borç satırı kilitlenir; kalanı aşan ödeme reddedilir (yarış durumunda da).
create or replace function public.validate_debt_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  d record;
  acc_currency text;
begin
  -- Çevrimdışı tekrar: aynı istemci UUID'si zaten yazılmış → PK ihlali (23505) dönsün.
  if exists (select 1 from public.debt_payments where id = new.id) then
    return new;
  end if;
  select amount, paid_amount, currency into d
  from public.debts where id = new.debt_id and user_id = new.user_id for update;
  if d is null then
    raise exception 'debt_not_found' using errcode = '23503';
  end if;
  if new.amount > d.amount - d.paid_amount then
    raise exception 'debt_overpayment' using errcode = '23514';
  end if;
  if new.account_id is not null then
    select currency into acc_currency from public.accounts
    where id = new.account_id and user_id = new.user_id;
    if acc_currency is not null and acc_currency <> d.currency then
      raise exception 'account_currency_mismatch' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists before_debt_payment_insert on public.debt_payments;
create trigger before_debt_payment_insert
  before insert on public.debt_payments
  for each row execute procedure public.validate_debt_payment();

create or replace function public.sync_debt_paid_amount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target uuid := coalesce(new.debt_id, old.debt_id);
begin
  perform set_config('moneypad.debt_sync', 'on', true);
  update public.debts d
     set paid_amount = coalesce(
       (select sum(amount) from public.debt_payments x where x.debt_id = d.id), 0)
   where d.id = target;
  perform set_config('moneypad.debt_sync', '', true);
  return null;
end;
$$;

drop trigger if exists after_debt_payment_change on public.debt_payments;
create trigger after_debt_payment_change
  after insert or delete on public.debt_payments
  for each row execute procedure public.sync_debt_paid_amount();

-- ====================================================================
-- Hesap para birimi kilidi: taksit/borç kayıtları da kapsanır (0017 gövdesi + yeni tablolar)
-- ====================================================================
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
    or exists (select 1 from public.installment_plans where account_id = old.id)
    or exists (select 1 from public.debts where account_id = old.id)
    or exists (select 1 from public.debt_payments where account_id = old.id)
  ) then
    raise exception 'account_currency_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Taksit planı olan kart başka türe çevrilemez.
create or replace function public.guard_account_type()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.type = 'credit_card' and new.type <> 'credit_card'
     and exists (select 1 from public.installment_plans where account_id = old.id) then
    raise exception 'account_type_locked' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists before_account_type_change on public.accounts;
create trigger before_account_type_change
  before update of type on public.accounts
  for each row execute procedure public.guard_account_type();

-- ====================================================================
-- Üretim akışı: tekrarlayan işlemlerle birlikte taksitler de işlenir (eski sürümler dahil)
-- ====================================================================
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
  until_date date;
begin
  if current_user_id is null then
    raise exception 'Not authenticated';
  end if;
  local_today := public.user_local_date(current_user_id);
  until_date := least(coalesce(p_target_date, local_today), local_today);
  return public.process_recurring_rules(current_user_id, until_date)
    + public.process_installment_plans(current_user_id, until_date);
end;
$$;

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
  for u in select distinct user_id from public.installment_plans where status = 'active' loop
    total_created := total_created
      + public.process_installment_plans(u.user_id, public.user_local_date(u.user_id));
  end loop;
  return total_created;
end;
$$;

-- ---------- yetkiler ----------
revoke all on function public.guard_transaction_installment() from public, anon, authenticated;
revoke all on function public.validate_installment_plan() from public, anon, authenticated;
revoke all on function public.installment_due_date(date, int) from public, anon;
revoke all on function public.process_installment_plan(uuid, date) from public, anon, authenticated;
revoke all on function public.after_installment_plan_insert() from public, anon, authenticated;
revoke all on function public.process_installment_plans(uuid, date) from public, anon, authenticated;
revoke all on function public.lock_my_installment_plan(uuid) from public, anon, authenticated;
revoke all on function public.validate_debt() from public, anon, authenticated;
revoke all on function public.validate_debt_payment() from public, anon, authenticated;
revoke all on function public.sync_debt_paid_amount() from public, anon, authenticated;
revoke all on function public.guard_account_type() from public, anon, authenticated;
revoke all on function public.process_recurring_rules_all_users() from public, anon, authenticated;

revoke all on function public.close_my_installment_plan(uuid) from public, anon;
grant execute on function public.close_my_installment_plan(uuid) to authenticated;
revoke all on function public.cancel_my_installment_plan(uuid) from public, anon;
grant execute on function public.cancel_my_installment_plan(uuid) to authenticated;
revoke all on function public.refund_my_installment_plan(uuid, numeric, numeric) from public, anon;
grant execute on function public.refund_my_installment_plan(uuid, numeric, numeric) to authenticated;
revoke all on function public.process_my_recurring_rules(date) from public, anon;
grant execute on function public.process_my_recurring_rules(date) to authenticated;
