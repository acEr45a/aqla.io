import assert from "node:assert/strict";
import { chromium } from "playwright";
import { origin, openSyntheticMember } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const width of [1366, 320]) {
    const { page, errors } = await openSyntheticMember(browser, width);
    await page.addInitScript(() => {
      localStorage.removeItem("aqla_tour_done_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
    });
    await page.goto(origin + "/dashboard");
    const button = name => page.getByRole("button", { name, exact:true });
    await button("Skip tour").waitFor();
    if (width === 320) await button("Skip tour").click();
    else {
      for (let i=0; i<15 && !await button("Finish").count(); i++) await button("Next").click();
      await button("Finish").click();
      await button("Maybe later").click();
    }
    await page.waitForTimeout(400);
    assert.equal(await page.getByRole("dialog").count(), 0);
    await page.evaluate(async () => {
      const {supabase} = await import("/src/lib/supabase.js");
      const original = supabase.from.bind(supabase);
      const rows = {};
      window.attempts = [];
      supabase.from = table => {
        if (!["daily_check_ins","assessments"].includes(table)) return original(table);
        const filters = {};
        let inserted;
        return {
          eq(k,v) {filters[k]=v;return this;},
          gte(){return this;}, lte(){return this;}, select(){return this;}, limit(){return this;}, order(){return this;},
          insert(row){inserted=row;window.attempts.push(row.id);return this;},
          async single(){
            if (window.attempts.length === 1) throw new Error("offline");
            rows[table]=inserted;
            throw new Error("lost reply");
          },
          async maybeSingle(){
            const row = rows[table];
            return {data: row && Object.entries(filters).every(([k,v])=>row[k]===v) ? row : null};
          },
          then(resolve){resolve({data:rows[table]?[rows[table]]:[]});},
        };
      };
    });
    const check = page.locator('[data-tour="checkin"]');
    await check.click();
    assert(await button("Save check-in").isDisabled());
    const dialog = page.getByRole("dialog");
    for (const group of await dialog.locator("fieldset fieldset").all()) await group.getByText("6",{exact:true}).click();
    await page.getByTestId("demand-learning").click();
    await button("Save check-in").click();
    await button("Retry save").click();
    await page.getByText("Check-in complete",{exact:true}).waitFor();
    const attempts = await page.evaluate(()=>window.attempts);
    assert.equal(attempts.length,2);
    assert.equal(attempts[0],attempts[1]);
    await page.evaluate(()=>{history.pushState({}, "", "/assessment");dispatchEvent(new PopStateEvent("popstate"));});
    await page.locator("fieldset [role=group]").first().waitFor();
    assert(await button("Continue").isDisabled());
    for (let i=0;i<5;i++){
      const groups = page.locator("fieldset [role=group]");
      assert.equal(await groups.count(),4);
      for (const g of await groups.all()) await g.locator("button").first().click();
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await button(i===4?"Submit answers":"Continue").click();
      if(i<4) await page.getByText("Chapter "+(i+2)+" of 5",{exact:false}).first().waitFor();
    }
    await page.getByText("Review your 20 answers").click();
    assert.equal(await page.locator("details[open] li").count(),20);
    assert.equal(await page.locator("dd").count(),8);
    assert.equal(await page.evaluate(()=>window.attempts.length),3);
    assert.deepEqual(errors,[]);
    console.log("Tour, optional check-in, retry, questionnaire and answers passed",width);
    await page.close();
  }
} finally { await browser.close(); }
