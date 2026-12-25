// Isolated Vite regression check. Run with live Pulse disabled.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { openSyntheticMember, origin } from './member-browser-fixture.mjs';

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  for (const [role, width] of [['guest', 390], ['user', 320], ['admin', 1366], ['super_admin', 390], ['user', 1366]]) {
    const globe = width === 1366 && role === 'user';
    const { page, errors } = await openSyntheticMember(browser, width, { role, globe });
    const requests = [];
    page.on('request', req => {
      if (new URL(req.url()).pathname.startsWith('/api/pulse')) requests.push(req.method());
    });
    const fits = async () => {
      assert.deepEqual(errors, []);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    };
    const today = async () => {
      await page.waitForURL(origin + '/dashboard');
      await page.locator('[data-tour="signals"]').waitFor();
      const adminLink = page.locator('a[href="/admin"]');
      if (role === "user") assert.equal(await adminLink.count(), 0);
      else if (width >= 768) await adminLink.first().waitFor();
      await fits();
    };
    await page.goto(origin + '/docs');
    if (role === 'guest') {
      await page.locator('a[href="/login?returnTo=%2Fdashboard"]').click();
      await page.waitForURL(origin + '/login?returnTo=%2Fdashboard');
      await page.goto(origin + '/docs#pulse');
      await page.locator('a[href="/login?returnTo=%2Fcommunity"]').click();
      await page.waitForURL(origin + '/login?returnTo=%2Fcommunity');
      await fits();
    } else {
      await page.getByRole('link', {name:'Dashboard',exact:true}).click();
      await today();
      await page.goto(origin);
      await page.getByRole('link', {name:'Dashboard',exact:true}).click();
      await today();
      await page.goto(origin + '/#pulse');
      await page.locator('.pulse-teaser__link[href="/community"]').click();
      await page.waitForURL(origin + '/community');
      await page.locator('.pulse-map-controls select').waitFor();
      await page.getByText('The Pulse is offline',{exact:true}).waitFor();
      const button = name => page.getByRole('button',{name,exact:true});
      if (globe) {
        const canvas = page.locator('.pulse-map canvas');
        await canvas.waitFor();
        await button('Pause rotation').click();
        await canvas.scrollIntoViewIfNeeded();
        const {x,y,width:w,height:h} = await canvas.boundingBox();
        const before = await canvas.screenshot();
        await page.mouse.move(x+w/2,y+h/2);
        await page.mouse.down();
        await page.mouse.move(x+w*.75,y+h/2,{steps:8});
        await page.mouse.up();
        await page.waitForTimeout(200);
        assert.ok(!before.equals(await canvas.screenshot()), 'Dragging should rotate the globe');
        await button('Resume rotation').click();
      } else {
        await page.locator('.pulse-flat-map svg').waitFor();
      }
      await page.locator('.pulse-map-controls select').selectOption('OM');
      await page.getByText('Oman · Activity unavailable',{exact:true}).waitFor();
      if (globe) {
        await button('Resume rotation').waitFor();
        await button('Show flat map').click();
      } else {
        await button('Show globe').click();
        await page.getByText(/3D unavailable/).waitFor();
      }
      await page.locator('.pulse-flat-map svg').waitFor();
      assert.equal(await page.locator('.pulse-map-controls select').inputValue(),'OM');
      assert.doesNotMatch(await page.locator('.pulse-page').innerText(),/\b0 active|sample members|Connecting to The Pulse/);
      assert.equal(await page.locator('.pulse-page [role="switch"]').count(),0);
      await fits();
      await page.getByRole('link',{name:'Today',exact:true}).click();
      await today();
      assert.deepEqual(requests, []);
    }
    console.log(role, width, 'passed');
    await page.close();
  }
} finally {
  await browser.close();
}
