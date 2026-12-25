import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openSyntheticMember, origin } from './member-browser-fixture.mjs';

const browser = await chromium.launch();
try {
  const { page, errors } = await openSyntheticMember(browser, 1366, { role: 'admin' });
  await page.addInitScript(() => {
    localStorage.setItem('aqla_admin_device_id', 'fixture-device');
    window.accessTest = { trusted: true, allow: true, calls: [], mail: [], resume: [] };
  });
  // Replace only the settings data calls on the local fixture client.
  await page.route('**/src/api/apiClient.js', async route => {
    const response = await route.fetch();
    const original = await response.text();
    await route.fulfill({ response, body: `${original}\n;(${installSettingsFixture.toString()})();` });
  });
  const open = async () => {
    await page.goto(origin + '/admin');
    await page.getByRole('button', { name: 'Testing', exact: true }).click();
    const toggle = page.getByRole('switch').first();
    await toggle.waitFor();
    await page.waitForFunction(() => !document.querySelector('[role=switch]')?.disabled);
    return toggle;
  };
  let toggle = await open();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false', 'Read the newest existing setting, not an arbitrary row');
  for (const want of [true, false]) {
    await toggle.click();
    await page.waitForFunction(value => document.querySelector('[role=switch]')?.getAttribute('aria-checked') === String(value), want);
    await page.getByText('Test Mode is ON for staff QA.', { exact: false }).waitFor({ state: want ? 'visible' : 'hidden' });
    const snapshot = await page.evaluate(() => JSON.parse(sessionStorage.getItem('fixture-app-settings')));
    assert.deepEqual(snapshot, [{ id: 'old', test_mode: true }, { id: 'new', test_mode: want }], 'Update only the chosen row; do not insert');
    toggle = await open();
    assert.equal(await toggle.getAttribute('aria-checked'), String(want), 'Persist across reload');
  }
  await page.evaluate(() => { window.rejectSettings = true; });
  await toggle.click();
  await page.getByRole('alert').filter({ hasText: 'Could not save Test Mode' }).waitFor();
  assert.equal(await toggle.getAttribute('aria-checked'), 'false', 'Rejected write must not look successful');
  assert.deepEqual(errors, []);
  console.log('Admin Test Mode selected latest setting, saved both directions without inserting, survived reload, and reported rejected writes.');
} finally {
  await browser.close();
}

function installSettingsFixture() {
  const original = supabase.from.bind(supabase);
  const key = 'fixture-app-settings';
  const read = () => JSON.parse(sessionStorage.getItem(key) || '[{"id":"old","test_mode":true},{"id":"new","test_mode":false}]');
  const write = rows => sessionStorage.setItem(key, JSON.stringify(rows));
  supabase.from = table => {
    if (table !== 'app_settings') return original(table);
    let newestFirst = false;
    let requestedId;
    let payload;
    let insert = false;
    const chain = {
      select() { return this; },
      order(column, options) { if (column === 'created_at') newestFirst = options.ascending === false; return this; },
      limit() { return this; },
      eq(column, value) { if (column === 'id') requestedId = value; return this; },
      update(value) { payload = value; return this; },
      upsert([value]) { payload = value; insert = true; return this; },
      maybeSingle() {
        let rows = read();
        if (payload) {
          if (window.rejectSettings) return { error: { message: 'Fixture rejected write' } };
          const found = rows.find(row => row.id === requestedId);
          if (!found && !insert) return { data: null };
          if (insert) rows.push({ id: 'duplicate', ...payload });
          else Object.assign(found, payload);
          write(rows);
          return { data: insert ? rows.at(-1) : found };
        }
        if (newestFirst) rows = rows.reverse();
        return { data: rows[0] };
      },
    };
    return chain;
  };
}
