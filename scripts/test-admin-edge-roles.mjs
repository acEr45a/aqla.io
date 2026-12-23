// Run the actual handlers offline with fixture-only Auth, database and mail.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import ts from "typescript";

const functions = ["sendAdminOtp", "verifyAdminAccess", "send-email"];
const handlers = new Map(functions.map(name => {
  const source = readFileSync(new URL("../supabase/functions/" + name + "/index.ts", import.meta.url), "utf8");
  const { outputText, diagnostics } = ts.transpileModule(source.replace(/^import .*$/gm, ""), {
    compilerOptions: { target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true,
  });
  assert.deepEqual(diagnostics, []);
  return [name, new vm.Script(outputText, { filename: name })];
}));

async function run(name, role, options = {}) {
  let handler;
  const emails = [], writes = [], reads = [];
  const user = { id: "staff", email: "staff@example.invalid", user_metadata: { role: "admin" } };
  const profile = { role, admin_trusted_devices: ["trusted"] };
  const db = {
    from(table) {
      reads.push(table);
      const filters = {};
      let patch;
      return {
        select() { return this; }, order() { return this; }, gte() { return this; },
        eq(field, value) { filters[field] = value; return this; },
        update(value) { patch = value; writes.push(value); return this; },
        insert(rows) { writes.push(...rows); return { error: options.insertError }; },
        limit() { return { data: name === "verifyAdminAccess" ? [{ id: "code" }] : [] }; },
        then(resolve) { resolve({ data: [{ email: "member@example.invalid" }] }); },
        single() {
          if (table === "profiles") {
            assert.equal(filters.id, user.id);
            return { data: profile, error: options.profileError };
          }
          assert.equal(filters.user_id, user.id);
          assert.equal(filters.used, false);
          assert.equal(patch.used, true);
          return { data: options.lostRace ? null : { id: "code" } };
        },
      };
    },
  };
  handlers.get(name).runInNewContext({
    serve: fn => { handler = fn; }, Response, atob, crypto: webcrypto,
    Deno: { env: { get: key => key } },
    createClient: (_, key, config) => {
      if (key === "SUPABASE_SERVICE_ROLE_KEY") return db;
      assert.equal(config.global.headers.Authorization, "Bearer fixture");
      return { auth: { getUser: () => ({ data: { user }, error: options.authError }) } };
    },
    fetch: async (_, request) => {
      emails.push(JSON.parse(request.body));
      return new Response("{}", { status: 200 });
    },
  });
  const response = await handler(new Request("https://fixture.invalid", {
    method: "POST", headers: options.guest ? {} : { Authorization: "Bearer fixture" },
    body: JSON.stringify(options.envelope ?? { user_id: "other", role: "admin", email: "other@example.invalid",
      to: "target@example.invalid", subject: "Fixture", text: "Example", device_id: "trusted", ...options.body }),
  }));
  return { status: response.status, body: await response.json(), emails, writes, reads };
}

for (const name of functions) {
  for (const [role, options, status] of [
    ["admin", { guest: true }, 401], ["admin", { authError: true }, 401],
    ["admin", { profileError: true }, 403], [null, {}, 403], ["user", {}, 403], ["clinician", {}, 403],
  ]) {
    const result = await run(name, role, options);
    assert.equal(result.status, status, name);
    assert.deepEqual(result.reads, status === 401 ? [] : ["profiles"]);
    assert.deepEqual(result.writes, []);
    assert.deepEqual(result.emails, []);
  }
}
for (const role of ["admin", "super_admin"]) {
  const otp = await run("sendAdminOtp", role);
  assert.equal(otp.body.sent, true);
  assert.deepEqual(otp.emails[0].to, ["staff@example.invalid"]);
  assert.equal(otp.writes[0].user_id, "staff");
  assert.match(otp.writes[0].code, /^[0-9]{6}$/);
  assert.equal((await run("verifyAdminAccess", role)).body.verified, true);
  assert.equal((await run("verifyAdminAccess", role, { body: { otp: "123456" } })).body.verified, true);
  assert.deepEqual((await run("send-email", role)).emails[0].to, ["target@example.invalid"]);
}
assert.equal((await run("verifyAdminAccess", "admin", { body: { otp: "123456" }, lostRace: true })).status, 409);
assert.deepEqual((await run("sendAdminOtp", "admin", { insertError: true })).emails, []);
const bulk = { body: { sendToAll: true } };
assert.equal((await run("send-email", "super_admin", bulk)).status, 403);
assert.deepEqual((await run("send-email", "admin", bulk)).emails[0].to, ["member@example.invalid"]);
const attachment = {filename: "report.pdf", content: "JVBERg=="};
const sendFiles = (attachments, extra = {}, role = "admin") => run("send-email", role, {
  envelope: { attachmentMail: { to: "reader@example.invalid", attachments, ...extra } },
});
const accepted = await sendFiles([attachment, {filename: "notes.txt", content: "YWJj"}]);
assert.equal(accepted.status, 200);
assert.deepEqual(accepted.emails[0].attachments, [attachment, {filename: "notes.txt", content: "YWJj"}]);
assert.equal((await sendFiles([attachment], {}, "user")).status, 403);
for (const bad of [[], Array(6).fill(attachment), [null], [{...attachment, path: "https://example.invalid"}],
  [{...attachment, filename: "../report.pdf"}], [{...attachment, content: "a==="}],
  [{...attachment, content: "AAAA".repeat(1750000)}]]) {
  const result = await sendFiles(bad);
  assert.equal(result.status, 400);
  assert.deepEqual(result.emails, []);
}
assert.equal((await sendFiles([attachment], {sendToAll:true})).status, 400);
assert.equal((await run("send-email", "admin", {body:{attachments:[attachment]}})).status, 400);
console.log("Attachment payload, limits and rejection checks passed.");
console.log("Admin Edge role, OTP delivery, consumption and broadcast checks passed offline.");
