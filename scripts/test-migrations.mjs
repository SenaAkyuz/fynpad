// Migration regresyon testi (yerel, production'a dokunmaz).
// Kurulum (package.json'a eklemez): npm i --no-save @electric-sql/pglite
// Çalıştırma: node scripts/test-migrations.mjs
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const repo = process.argv[2] ?? process.cwd();
const db = new PGlite();
db.onNotice?.((n) => console.log('NOTICE', n.message));

await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb, raw_app_meta_data jsonb default '{}'::jsonb, encrypted_password text, created_at timestamptz default now());
  create table auth.identities (id uuid primary key default gen_random_uuid(), user_id uuid references auth.users on delete cascade, provider text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`);

const migDir = path.join(repo, 'supabase', 'migrations');
const files = fs.readdirSync(migDir).filter((f) => f.endsWith('.sql')).sort();
const test = fs.readFileSync(path.join(repo, 'supabase', 'tests', '0017_accounts_transfers.test.sql'), 'utf8');
const [, legacy, after] = test.split(/-- @phase (?:legacy|after)\r?\n/);

for (const f of files) {
  if (f.startsWith('0017')) {
    await db.exec(legacy);
    console.log('seeded legacy data');
  }
  try {
    await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
    console.log('ok', f);
  } catch (e) {
    console.error('MIGRATION FAILED', f, e.message);
    process.exit(1);
  }
}
// Migration idempotent mi? 0017'yi ikinci kez uygula.
await db.exec(fs.readFileSync(path.join(migDir, files.find((f) => f.startsWith('0017'))), 'utf8'));
console.log('ok 0017 (re-run)');

try {
  await db.exec(after);
} catch (e) {
  console.error('TEST FAILED:', e.message);
  process.exit(1);
}
const r = await db.query(`select (select count(*) from public.accounts)::int as accounts, (select count(*) from public.transfers)::int as transfers`);
console.log('AFTER-PHASE COMPLETED (no FAIL raised)', r.rows[0]);
