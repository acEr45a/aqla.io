import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

// No connection strings, real identities or external requests.
if (process.argv.length > 2 || process.env.STORY_DATABASE_URL) throw new Error("Use only the embedded test engine.");
const source = process.env.STORY_PGLITE_MODULE;
const { PGlite } = await import(source ? pathToFileURL(source).href : "@electric-sql/pglite");
const db = new PGlite();
const member = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const admin = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const signIn = async id => {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
};
const denied = sql => assert.rejects(db.exec(sql), { code: "42501" });
async function checkAdminCodesDenied() {
  for (const statement of [
    "select * from admin_otps", "insert into admin_otps default values",
    "update admin_otps set used = true", "delete from admin_otps", "truncate admin_otps",
  ]) await denied(statement);
}
try {
  // Intentionally permissive starting grants and policies exercise the added
  // restrictions independently of the existing role and device guards.
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select current_setting('role')$$;
    grant usage on schema auth, public to anon, authenticated, service_role;
    create table public.profiles (
      id uuid primary key, full_name text, role text default 'user',
      admin_trusted_devices jsonb default '[]',
      admin_otp_failed_attempts int not null default 0, admin_otp_locked_until timestamptz
    );
    create function public.is_admin() returns boolean language sql stable security definer as
      $$select exists(select 1 from public.profiles where id = auth.uid() and role in ('admin','super_admin'))$$;
    create table public.admin_otps (id uuid default gen_random_uuid(), used boolean default false);
    grant all on public.admin_otps to public, authenticated, anon;
    grant select, insert, update on public.profiles to anon, authenticated, service_role;
    alter table public.profiles enable row level security;
    alter table public.admin_otps enable row level security;
    create policy old_codes on public.admin_otps for all using (true);
    create policy old_profile on public.profiles for all using (id = auth.uid() or public.is_admin());
    insert into public.profiles (id,role) values ('${admin}','admin');
  `);
  await db.exec(await readFile(new URL("../docs/story/admin-access.draft.sql", import.meta.url), "utf8"));
  await db.exec("set role anon");
  await checkAdminCodesDenied();
  await signIn(member);
  await checkAdminCodesDenied();
  for (const [column, value] of [
    ["role", "'admin'"], ["role", "'super_admin'"], ["role", "'clinician'"], ["role", "null"],
    ["admin_trusted_devices", `'["fake"]'`], ["admin_trusted_devices", "'{}'"], ["admin_otp_failed_attempts", "2"],
    ["admin_otp_locked_until", "now()"],
  ]) await denied(`insert into profiles (id,${column}) values ('${member}',${value})`);
  const register = `insert into profiles (id,full_name,role) values ('${member}','Example','user')
    on conflict (id) do update set full_name = excluded.full_name`;
  await db.exec(register);
  await db.exec(register);
  await db.exec("update profiles set full_name='Updated'");
  await denied("update profiles set role='admin'");
  await denied(`update profiles set admin_trusted_devices='["fake"]'`);
  await denied(`insert into profiles(id) values ('${member}') on conflict(id) do update set admin_otp_failed_attempts=8`);

  await db.exec("set role service_role");
  await db.exec(`insert into admin_otps default values;
    update admin_otps set used=true;
    update profiles set admin_otp_failed_attempts=2, admin_otp_locked_until=now(),
      admin_trusted_devices='["trusted"]' where id='${member}'`);
  assert.equal((await db.query("select used from admin_otps")).rows[0].used, true);
  await signIn(member);
  await denied("update profiles set admin_otp_failed_attempts=0");
  await denied("update profiles set admin_otp_locked_until=null");
  await denied("update profiles set admin_trusted_devices='[]'");
  await signIn(admin);
  await checkAdminCodesDenied();
  await denied(`update profiles set admin_otp_failed_attempts=0 where id='${member}'`);
  await db.exec(`update profiles set role='clinician' where id='${member}'`);
  const { rows } = await db.query("select role, full_name, admin_otp_failed_attempts from profiles where id=$1", [member]);
  assert.deepEqual(rows, [{ role: "clinician", full_name: "Updated", admin_otp_failed_attempts: 2 }]);

  await db.exec("reset role");
  await db.exec(await readFile(new URL("../supabase/migrations/20260902115944_protect_admin_trusted_devices_via_trigger.sql", import.meta.url), "utf8"));
  await signIn(member);
  await db.exec(`update profiles set full_name='Revised', admin_trusted_devices='["fake"]'`);
  await denied("update profiles set admin_otp_failed_attempts=0");
  const profile = await db.query("select full_name,admin_trusted_devices from profiles");
  assert.deepEqual(profile.rows, [{ full_name: "Revised", admin_trusted_devices: ["trusted"] }]);
  await db.exec("set role service_role");
  const updated = await db.query("update profiles set admin_trusted_devices='[]' where id=$1 returning admin_trusted_devices", [member]);
  assert.deepEqual(updated.rows, [{ admin_trusted_devices: [] }]);

  // Explicit regrant in this throwaway fixture checks the restrictive RLS layer.
  await db.exec("reset role; grant select,insert,update,delete on admin_otps to authenticated");
  await signIn(admin);
  assert.deepEqual((await db.query("select * from admin_otps")).rows, []);
  await denied("insert into admin_otps default values");
  assert.equal((await db.query("delete from admin_otps returning id")).rows.length, 0);
  console.log("Embedded PostgreSQL checks passed for admin codes, profile creation, updates and role administration.");
} finally {
  await db.close();
}
