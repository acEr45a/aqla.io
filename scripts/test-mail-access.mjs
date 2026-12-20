import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const { PGlite } = await import(
  process.env.STORY_PGLITE_MODULE
    ? pathToFileURL(process.env.STORY_PGLITE_MODULE).href
    : "@electric-sql/pglite"
);
const patch = await readFile(
  new URL("../docs/story/mail-access.draft.sql", import.meta.url),
  "utf8",
);
const roles = ["user", "clinician", "admin", "super_admin"];
const uid = (i) => "00000000-0000-4000-8000-00000000000" + i;
const tables = ["threads", "messages", "draft_history", "user_inbox_settings"];
for (const legacy of [false, true]) {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;grant usage on schema auth to anon,authenticated; create table profiles(id uuid primary key,role text); grant select on profiles to authenticated",
    );
    for (const [i, r] of roles.entries())
      await db.query("insert into profiles values($1,$2)", [uid(i), r]);
    for (const t of tables)
      await db.exec(
        "create table " +
          t +
          "(user_id uuid, n int);grant select,insert,update,delete on " +
          t +
          " to anon,authenticated;insert into " +
          t +
          " select id,1 from profiles",
      );
    const canonical = [
      "threads_clinician_admin_all",
      "messages_clinician_admin_all",
      "draft_history_own",
      "user_inbox_settings_own",
    ];
    const extra = [
      "Clinicians and Admins can view threads",
      "Clinicians and Admins can view messages",
      "Users can manage own drafts",
      "Users can manage own inbox settings",
    ];
    for (const [i, t] of tables.entries()) {
      await db.exec(
        "create policy " + canonical[i] + " on " + t + " for all using(true)",
      );
      if (legacy)
        await db.exec(
          'create policy "' + extra[i] + '" on ' + t + " for all using(true)",
        );
    }
    await db.exec(patch);
    for (const [i, role] of [...roles, "missing", "anon"].entries()) {
      await db.exec("set role " + (role === "anon" ? "anon" : "authenticated"));
      await db.query("select set_config('test.uid',$1,false)", [uid(i)]);
      const staff = ["admin", "super_admin"].includes(role);
      for (const [j, t] of tables.entries()) {
        const expect = staff ? (j < 2 ? 4 : 1) : 0;
        assert.equal(
          (await db.query("select * from " + t)).rows.length,
          expect,
        );
        assert.equal(
          (await db.query("update " + t + " set n=2 returning n")).rows.length,
          expect,
        );
        const insert = (id) =>
          db.query("insert into " + t + " values($1,3)", [id]);
        if (staff) await insert(uid(i));
        else await assert.rejects(insert(uid(i)), (e) => e.code === "42501");
        if (staff && j >= 2)
          await assert.rejects(insert(uid(1)), (e) => e.code === "42501");
        assert.equal(
          (await db.query("delete from " + t + " where n=3 returning n")).rows
            .length,
          staff ? 1 : 0,
        );
        if (!staff)
          assert.equal(
            (await db.query("delete from " + t + " returning n")).rows.length,
            0,
          );
      }
      await db.exec("reset role");
    }
    console.log(
      "Local mail policy tests passed for all four tables and six identities.",
    );
  } finally {
    await db.close();
  }
}
