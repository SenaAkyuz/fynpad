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
// Her migration testi: supabase/tests/NNNN_*.test.sql. "-- @phase legacy" ilgili migration'dan
// ÖNCE (eski sürüm verisi), "-- @phase after" tüm migration'lardan SONRA çalışır.
const testDir = path.join(repo, 'supabase', 'tests');
const tests = fs
  .readdirSync(testDir)
  .filter((f) => f.endsWith('.test.sql'))
  .sort()
  .map((f) => {
    const [, legacy = '', after = ''] = fs
      .readFileSync(path.join(testDir, f), 'utf8')
      .split(/-- @phase (?:legacy|after)\r?\n/);
    return { file: f, version: f.slice(0, 4), legacy, after };
  });

for (const f of files) {
  for (const t of tests.filter((x) => f.startsWith(x.version))) {
    await db.exec(t.legacy);
    console.log('seeded legacy data for', t.file);
  }
  try {
    await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
    console.log('ok', f);
  } catch (e) {
    console.error('MIGRATION FAILED', f, e.message);
    process.exit(1);
  }
}
// Test edilen migration'lar idempotent mi? İkinci kez uygula.
for (const t of tests) {
  const f = files.find((x) => x.startsWith(t.version));
  await db.exec(fs.readFileSync(path.join(migDir, f), 'utf8'));
  console.log(`ok ${f} (re-run)`);
}

for (const t of tests) {
  try {
    await db.exec(t.after);
    console.log('passed', t.file);
  } catch (e) {
    console.error('TEST FAILED:', t.file, e.message);
    process.exit(1);
  }
}
const r = await db.query(`select (select count(*) from public.accounts)::int as accounts, (select count(*) from public.transfers)::int as transfers, (select count(*) from public.goal_contributions)::int as goal_contributions, (select count(*) from public.installment_plans)::int as installment_plans, (select count(*) from public.debts)::int as debts`);
console.log('AFTER-PHASE COMPLETED (no FAIL raised)', r.rows[0]);
