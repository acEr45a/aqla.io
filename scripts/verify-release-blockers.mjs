import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  const { page, errors } = await openSyntheticMember(browser, 1366, { role: "admin" });
  await page.addInitScript(() => {
    localStorage.setItem("aqla_admin_device_id", "fixture-device");
    window.accessTest = { mail: [], calls: [], resume: [], trusted: true, allow: true };
  });
  await page.goto(origin + "/admin");
  const tab = page.getByRole("button", { name: "Users & access", exact: true });
  await tab.waitFor();
  await page.evaluate(async () => {
    const { supabase } = await import("/src/lib/supabase.js");
    const owner = (await supabase.auth.getUser()).data.user.id;
    const from = supabase.from.bind(supabase);
    const db = window.fixtureDb = {
      owner, fail: "profiles", writes: [],
      profiles: [{ id: owner, role: "admin", full_name: "Me" },
        { id: "member", role: "user", full_name: "Sam" }, { id: "root", role: "super_admin" }],
      protocols: [{ id: "other", created_by_id: "other", status: "active", family: "FLOW" }],
    };
    supabase.from = table => {
      if (!["profiles", "protocols"].includes(table)) return from(table);
      const filters = {};
      let update, insert;
      const run = single => {
        const rows = db[table].filter(row => Object.entries(filters).every(([k,v]) => row[k] === v));
        if (update || insert) db.writes.push({ table, filters, update, insert });
        if (db.fail === table || (db.fail === "insert" && insert) || (db.fail === "update" && update)) {
          return { error: { message: "Denied" } };
        }
        if (update) rows.forEach(row => Object.assign(row, update));
        if (insert) {
          rows.splice(0, rows.length, { ...insert, id: crypto.randomUUID() });
          db[table].push(rows[0]);
          if (db.fail === "lost") throw new Error("Offline");
        }
        return { data: structuredClone(single ? rows[0] : rows) };
      };
      return {
        eq(k,v) { filters[k] = v; return this; },
        select() { return this; }, order() { return this; },
        update(fields) { update = fields; return this; },
        insert(fields) { insert = fields; return this; },
        single() { return run(true); }, then(resolve) { resolve(run(false)); },
      };
    };
  });
  await tab.click();
  const reload = page.getByRole("button", { name: "Reload roles" });
  await reload.waitFor();
  await page.evaluate(() => { window.fixtureDb.fail = "update"; });
  await reload.click();
  const sam = page.getByRole("combobox", { name: "Role for Sam" });
  await sam.waitFor();
  assert(await page.getByRole("combobox", { name: "Role for Me" }).isDisabled());
  assert(await page.getByText("Super admin", { exact: true }).count() >= 1);
  const change = async () => {
    await sam.click();
    await page.getByRole("option", { name: "Clinician", exact: true }).click();
  };
  await change();
  await reload.waitFor();
  await page.evaluate(() => { window.fixtureDb.fail = null; });
  await reload.click();
  await change();
  await page.waitForFunction(() => window.fixtureDb.profiles[1].role === "clinician");
  assert.deepEqual(await page.evaluate(() => window.fixtureDb.writes.map(w => w.filters)),
    Array(2).fill({ id: "member", role: "user" }));
  console.log("Role retry, protected rows, rejected and confirmed updates passed");

  await page.evaluate(async () => {
    const { activateProtocolFamily: start } = await import("/src/lib/protocolPlan.js");
    const db = window.fixtureDb;
    let events = 0;
    window.addEventListener("aqla:protocol-changed", () => events++);
    const active = () => db.protocols.filter(p => p.created_by_id === db.owner && p.status === "active");
    const reject = async family => {
      try { await start(family); } catch { return; }
      throw new Error("Expected rejection for " + family);
    };
    await reject("unknown");
    db.fail = "protocols";
    await reject("SPARK");
    if (db.writes.length !== 2) throw new Error("Unexpected write");
    db.fail = null;
    await Promise.all([start("SPARK"), reject("FLOW")]);
    await start("SPARK");
    db.fail = "insert";
    await reject("FLOW");
    if (events !== 1 || active().length !== 1 || active()[0].family !== "SPARK") throw new Error("Restore failed");
    db.fail = "lost";
    await reject("FLOW");
    if (events !== 1 || active().length !== 1 || active()[0].family !== "FLOW") throw new Error("Lost response");
    db.fail = null;
    await start("SPARK", "completed");
    if (events !== 2 || active().length !== 1 || active()[0].family !== "SPARK" ||
        db.protocols.length !== 3 || db.protocols[0].status !== "active" ||
        db.writes.some(w => w.table === "protocols" && (w.insert || w.filters).created_by_id !== db.owner)) {
      throw new Error("Incorrect plan or account scope");
    }
  });
  assert.deepEqual(errors, []);
  console.log("Activation, repeats, overlapping requests, failed saves, lost response and isolation passed");
} finally {
  await browser.close();
}
