import fs from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const prefix = process.argv[2];
if (!prefix) throw new Error('Pass a temporary prefix containing @electric-sql/pglite.');
const { PGlite } = createRequire(resolve(prefix, 'package.json'))('@electric-sql/pglite');
const db = new PGlite();
const read = path => fs.readFileSync(path,'utf8');
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; grant usage on schema auth to public;
create schema private;
create function auth.uid() returns uuid language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table public.members (id uuid primary key, role text not null);
create table public.athlete_profiles (athlete_id uuid, status text);
create table public.training_plan_offers (id uuid primary key);
`);
const base=read('database/training-plans.sql');
await db.exec(base.slice(base.lastIndexOf('create table public.training_plans'),base.lastIndexOf('commit;')));
for (const name of ['training-plan-email-approvals','training-plan-draft-editing','training-plan-approved-week-access','training-plan-week-delivery'])
  await db.exec(read(`database/${name}.sql`));
await db.exec('grant select, update on public.training_plans to service_role;');
await db.exec(read('tests/training-week-delivery.sql'));
console.log('PASS: PostgreSQL training week access and delivery');
await db.exec(read('database/training-plan-requests.sql'));
await db.exec(read('database/training-plan-request-handoff.sql'));
await db.exec(read('tests/training-plan-request-handoff.sql'));
console.log('PASS: PostgreSQL one draft per accepted request');
await db.close();
