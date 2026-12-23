import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
try {
  for (const [path, method] of [["login","signInWithPassword"], ["register","signUp"], ["forgot-password","resetPasswordForEmail"]]) {
    const { page, errors } = await openSyntheticMember(browser, path === "register" ? 320 : 1366, {role:"guest"});
    await page.route("https://challenges.cloudflare.com/turnstile/**", route => route.abort());
    await page.addInitScript(() => {
      window.calls = [];
      window.installWidget = () => {
        window.turnstile = {
          render(el, config) {
            window.challenge = config;
            el.textContent = "Fixture verification";
            return "fixture";
          },
          remove() {},
        };
      };
    });
    await page.goto(origin + "/" + path);
    if (path === "register") await page.getByRole("button",{name:"I understand"}).click();
    const button = page.locator('form button[type="submit"]');
    const retry = page.getByRole("button",{name:"Retry verification"});
    await retry.waitFor();
    assert(await button.isDisabled());
    await page.evaluate(async () => {
      const {supabase} = await import("/src/lib/supabase.js");
      for (const name of ["signInWithPassword","signUp","resend","resetPasswordForEmail"]) {
        supabase.auth[name] = async (args, options) => {
          const token = (options ?? args.options)?.captchaToken;
          window.calls.push({name, token, leaked: !!args.options?.data?.captchaToken});
          if (name === "signInWithPassword" && token === "fresh") await window.switchAccount(0);
          return token === "rejected" ? {error:new Error("Captcha rejected")} : {data:{}};
        };
      }
      window.installWidget();
    });
    await retry.click();
    await page.waitForFunction(() => !!window.challenge);
    await page.locator("#email").fill("fixture@example.invalid");
    if (path !== "forgot-password") await page.locator("#password").fill("Example-Test-123!");
    if (path === "register") await page.locator("#confirm").fill("Example-Test-123!");
    await page.locator("form").evaluate(form=>form.requestSubmit());
    assert.deepEqual(await page.evaluate(()=>window.calls),[]);
    await page.evaluate(()=>window.challenge.callback("expired"));
    await page.evaluate(()=>window.challenge["expired-callback"]());
    await retry.waitFor();
    assert(await button.isDisabled());
    await retry.click();
    await page.getByText("Fixture verification").waitFor();
    await page.evaluate(()=>window.challenge.callback("rejected"));
    await button.click();
    await page.getByText(/Captcha rejected|Could not request a reset/).first().waitFor();
    assert(await button.isDisabled());
    await page.evaluate(()=>window.challenge.callback("fresh"));
    await page.locator("form").evaluate(form=>{form.requestSubmit();form.requestSubmit();});
    await page.waitForFunction(()=>window.calls.length >= 2);
    assert.deepEqual(await page.evaluate(()=>window.calls),["rejected","fresh"].map(token=>({name:method,token,leaked:false})));
    if (path === "register") {
      await page.waitForFunction(()=>window.challenge.action === "resend");
      const resend = page.getByRole("button",{name:"Resend",exact:true});
      assert(await resend.isDisabled());
      await page.evaluate(()=>window.challenge.callback("resend-token"));
      await resend.click();
      assert.deepEqual(await page.evaluate(()=>window.calls[2]),{name:"resend",token:"resend-token",leaked:false});
    } else if (path === "forgot-password") {
      await page.getByText(/If an account exists/).waitFor();
    } else await page.waitForURL(url=>["/mind","/dashboard"].includes(url.pathname));
    assert.deepEqual(errors,[]);
    console.log(path,"passed blocked script, missing/expired/rejected tokens, retry and single dispatch");
    await page.close();
  }
} finally { await browser.close(); }
