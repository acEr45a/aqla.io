import assert from "node:assert/strict";
import {chromium} from "playwright";
import {openSyntheticMember,origin} from "./member-browser-fixture.mjs";
const b=await chromium.launch();
try {
for (const [width,role] of [[320,"user"],[1366,"user"],[390,"admin"],[1366,"super_admin"]]) {
 const {page:p,errors}=await openSyntheticMember(b,width,{role});
 if(width===1366) await p.emulateMedia({reducedMotion:"no-preference"});
 const legacy = width === 320 ? "{" : JSON.stringify([{ task: "fixture" }]);
 await p.addInitScript(value => localStorage.setItem("aqla_guest_tests", value), legacy);
 await p.goto(origin+"/dashboard");
 const nav=p.getByRole("navigation",{name:"Main",exact:true});
 await nav.waitFor();
 await (width<768?nav.getByRole("button",{name:"More"}):nav.locator("summary")).press("Enter");
 const menu=width<768?p.getByRole("dialog",{name:"More"}):nav;
 await menu.getByRole("link",{name:"History",exact:true}).waitFor();
 for(const text of ["Inbox","Admin"])assert.equal(await menu.getByRole("link",{name:text,exact:true}).count(),role==="user"?0:1);
 let release;const hold=new Promise(r=>release=r);
 await p.route("**/src/pages/History.jsx*",async route=>{await hold;await route.fallback()});
 await menu.getByRole("link",{name:"History",exact:true}).click();
 await p.waitForURL(origin+"/history");
 try {
  await p.locator("#member-content .aqla-wait").waitFor({timeout:5000});
  // The mobile sheet can briefly hide Main from the accessibility tree as it closes.
  await nav.waitFor({state:"visible",timeout:3000});
  assert(await p.locator("#member-content .aqla-wait").isVisible(), "Main should return before the held route finishes loading");
  const style=await p.locator('.aqla-route-glint').evaluate(el=>[getComputedStyle(el).display,getComputedStyle(el).pointerEvents]);
  assert(width<768?style[0]==="none":style[1]==="none");
 } finally {release()}
 await p.locator("#member-content .aqla-wait").waitFor({state:"detached"});
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.equal(await p.evaluate(() => localStorage.getItem("aqla_guest_tests")), legacy);
 assert.deepEqual(errors,[]);
 console.log(width,role,"History, loader, motion and links passed");
 await p.close();
}
} finally {await b.close()}
