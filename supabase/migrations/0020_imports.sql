-- ====================================================================
-- MoneyPad — 0020: CSV/Excel içe aktarma
--
-- Geriye uyumlu ve veri kaybetmeyen tasarım:
--   * transactions'a iki BOŞ OLABİLİR sütun eklenir (import_batch_id, import_hash). Mevcut
--     satırlar değişmez; eski sürümler bu sütunları hiç göndermez/okumaz.
--   * Çift kayıt önleme yalnızca İÇE AKTARILAN satırlar arasında ve kesin eşleşmeyle yapılır:
--     (user_id, import_hash) benzersiz. Hash, dosyadaki aynı satırın kaçıncı tekrarı olduğunu da
--     içerir → aynı gün aynı tutarlı iki GERÇEK işlem elenmez; yalnızca aynı dosya/dönem tekrar
--     yüklenirse atlanır. Elle girilmiş işlemlerle olası eşleşmeler istemcide kullanıcıya sorulur.
--   * Yazma yalnızca RPC ile ve tek transaction içinde (ya hep ya hiç); tekrar çağrı idempotent.
--   * Geri alma: 7 gün içinde partinin işlemleri tek seferde silinir.
-- Tekrar çalıştırılabilir (idempotent).
-- ====================================================================

create table if not exists public.import_batches (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  file_name text check (file_name is null or length(file_name) <= 200),
  source text not null check (source in ('csv', 'xlsx')),
  account_id uuid,
  row_count int not null default 0,
  created_at timestamptz not null default now(),
  undone_at timestamptz,
  constraint import_batches_id_user_unique unique (id, user_id),
  constraint import_batches_account_owner_fk
    foreign key (account_id, user_id) references public.accounts (id, user_id)
    on delete set null (account_id)
);

create index if not exists import_batches_user_idx on public.import_batches (user_id, created_at desc);

alter table public.import_batches enable row level security;
drop policy if exists "Users view own import batches" on public.import_batches;
create policy "Users view own import batches"
  on public.import_batches for select using (auth.uid() = user_id);
-- insert/update/delete yalnızca aşağıdaki RPC'lerle (security definer).

alter table public.transactions add column if not exists import_batch_id uuid;
alter table public.transactions add column if not exists import_hash text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'transactions_import_batch_owner_fk'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_import_batch_owner_fk
      foreign key (import_batch_id, user_id)
      references public.import_batches (id, user_id)
      on delete set null (import_batch_id);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'transactions_import_hash_len'
      and conrelid = 'public.transactions'::regclass
  ) then
    alter table public.transactions
      add constraint transactions_import_hash_len
      check (import_hash is null or length(import_hash) between 8 and 100);
  end if;
end $$;

create unique index if not exists transactions_import_hash_unique
  on public.transactions (user_id, import_hash)
  where import_hash is not null;
create index if not exists transactions_import_batch_idx
  on public.transactions (import_batch_id)
  where import_batch_id is not null;

-- İstemci içe aktarma bağlantısını kendisi kuramaz/değiştiremez (yalnızca RPC). Güncellemelerde
-- değer korunur; partinin silinmesiyle FK'nin boşaltması serbesttir.
create or replace function public.guard_transaction_import()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(current_setting('moneypad.import_sync', true), '') = 'on' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if new.import_batch_id is not null or new.import_hash is not null then
      raise exception 'import_link_forbidden' using errcode = '42501';
    end if;
  elsif new.import_hash is distinct from old.import_hash
     or (new.import_batch_id is distinct from old.import_batch_id and new.import_batch_id is not null) then
    raise exception 'import_link_forbidden' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists before_transaction_import_guard on public.transactions;
create trigger before_transaction_import_guard
  before insert or update on public.transactions
  for each row execute function public.guard_transaction_import();

-- İçe aktar: parti + satırlar tek transaction'da. Satırlar:
--   [{ "category_id": uuid, "amount": numeric>0, "kind": "income"|"expense",
--      "date": "YYYY-MM-DD", "note": text|null, "hash": text }]
-- Aynı hash'li satır (daha önce aktarılmış) sessizce atlanır. Aynı parti kimliğiyle tekrar
-- çağrı (ağ yeniden denemesi) çift kayıt üretmez.
create or replace function public.import_my_transactions(
  p_batch_id uuid,
  p_file_name text,
  p_source text,
  p_account_id uuid,
  p_rows jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  acc_currency text;
  owner uuid;
  total int;
  inserted int;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    raise exception 'import_rows_invalid' using errcode = '22023';
  end if;
  total := jsonb_array_length(p_rows);
  if total = 0 or total > 5000 then
    raise exception 'import_rows_limit' using errcode = '22023';
  end if;

  select currency into acc_currency from public.accounts
  where id = p_account_id and user_id = uid and archived_at is null;
  if acc_currency is null then
    raise exception 'import_account_invalid' using errcode = '22023';
  end if;

  select user_id into owner from public.import_batches where id = p_batch_id;
  if owner is not null and owner <> uid then
    raise exception 'import_batch_forbidden' using errcode = '42501';
  end if;
  insert into public.import_batches (id, user_id, file_name, source, account_id)
  values (p_batch_id, uid, left(p_file_name, 200), p_source, p_account_id)
  on conflict (id) do nothing;

  perform set_config('moneypad.import_sync', 'on', true);
  insert into public.transactions
    (user_id, category_id, amount, currency, kind, date, note, account_id, import_batch_id, import_hash)
  select uid, r.category_id, round(r.amount, 2), acc_currency, r.kind, r.date,
         nullif(left(btrim(r.note), 200), ''), p_account_id, p_batch_id, r.hash
  from jsonb_to_recordset(p_rows)
    as r(category_id uuid, amount numeric, kind text, date date, note text, hash text)
  on conflict (user_id, import_hash) where import_hash is not null do nothing;
  get diagnostics inserted = row_count;
  perform set_config('moneypad.import_sync', '', true);

  update public.import_batches
  set row_count = (select count(*) from public.transactions where import_batch_id = p_batch_id)
  where id = p_batch_id;

  return jsonb_build_object('inserted', inserted, 'skipped', total - inserted);
end;
$$;

-- Geri al: partinin işlemleri (7 gün içinde) silinir. Tekrar çağrı 0 döner.
create or replace function public.undo_my_import(p_batch_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  b public.import_batches%rowtype;
  n int;
begin
  if uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;
  select * into b from public.import_batches where id = p_batch_id and user_id = uid for update;
  if b.id is null then
    raise exception 'import_batch_not_found' using errcode = 'P0002';
  end if;
  if b.undone_at is not null then
    return 0;
  end if;
  if b.created_at < now() - interval '7 days' then
    raise exception 'import_undo_expired' using errcode = '22023';
  end if;
  delete from public.transactions where import_batch_id = p_batch_id and user_id = uid;
  get diagnostics n = row_count;
  update public.import_batches set undone_at = now(), row_count = 0 where id = p_batch_id;
  return n;
end;
$$;

-- ---------- yetkiler ----------
revoke all on function public.guard_transaction_import() from public, anon, authenticated;
revoke all on function public.import_my_transactions(uuid, text, text, uuid, jsonb) from public, anon;
grant execute on function public.import_my_transactions(uuid, text, text, uuid, jsonb) to authenticated;
revoke all on function public.undo_my_import(uuid) from public, anon;
grant execute on function public.undo_my_import(uuid) to authenticated;
