import assert from "node:assert/strict";
import { chromium } from "playwright";
import { openSyntheticMember, origin } from "./member-browser-fixture.mjs";

const browser = await chromium.launch();
const file = { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") };
try {
  for (const width of [1366, 390, 320]) {
    const {page, errors} = await openSyntheticMember(browser, width, {role: "admin"});
    await page.addInitScript(() => {
      localStorage.setItem("aqla_admin_device_id", "fixture-device");
      window.accessTest = {mail: [], calls: [], trusted: true, allow: true, sent: [], saved: [], reject: true};
    });
    await page.goto(origin + (width === 1366 ? "/admin" : "/inbox"));
    if (width === 1366) await page.getByRole("button", {name:"Emails",exact:true}).click();
    await page.waitForFunction(() => window.accessTest.mail.includes("subscribe"));
    await page.getByTitle("Compose",{exact:true}).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByPlaceholder("name@example.com").fill("test@example.invalid");
    await dialog.getByLabel("Message body").fill("Test only");
    const input = dialog.locator('input[type=file]');
    await input.setInputFiles(Array(6).fill(file));
    await dialog.getByText(/Selection unchanged/).waitFor();
    await input.setInputFiles(file);
    await dialog.getByLabel("Remove notes.txt").click();
    await input.setInputFiles(file);
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    const send = dialog.getByRole("button", {name:"Send message"});
    const undo = page.getByRole("button", {name:"Undo send", exact:true});
    async function cancelSend(button, count) {
      await button.click();
      await undo.click();
      assert.equal(await page.evaluate(() => window.accessTest.sent.length), count);
      await page.getByLabel("Remove notes.txt").waitFor();
    }
    await cancelSend(send, 0);
    assert.equal(await dialog.getByLabel("Message body").inputValue(), "Test only");
    await send.click();
    await dialog.getByText(/Fixture rejection/).waitFor();
    assert.equal(await dialog.getByLabel("Remove notes.txt").count(),1);
    await page.evaluate(() => {window.accessTest.reject=false;});
    await send.click();
    await dialog.waitFor({state:"hidden"});
    await page.waitForFunction(() => window.accessTest.saved.length===1);
    const {sent,saved} = await page.evaluate(()=>window.accessTest);
    assert.equal(sent.length,2);
    assert.deepEqual(sent[1].attachmentMail.attachments,[{filename:"notes.txt",content:"aGVsbG8="}]);
    assert.deepEqual(saved[0].attachments,[{name:"notes.txt",size:5,sentOnly:true}]);
    await page.getByLabel("Reply message").fill("Reply test");
    await page.locator('form input[type=file]').setInputFiles(file);
    await cancelSend(page.getByRole("button",{name:"Send reply",exact:true}), 2);
    await page.getByRole("button",{name:"Send reply",exact:true}).click();
    await page.waitForFunction(()=>window.accessTest.saved.length===2);
    await page.getByRole("button",{name:"Forward",exact:true}).click();
    await page.getByLabel("Reply recipient").fill("forward@example.invalid");
    await page.locator('form input[type=file]').setInputFiles(file);
    await cancelSend(page.getByRole("button",{name:"Forward message",exact:true}), 3);
    await page.getByRole("button",{name:"Forward message",exact:true}).click();
    await page.waitForFunction(()=>window.accessTest.saved.length===3);
    assert.equal(await page.evaluate(()=>window.accessTest.sent.length),4);
    for (const body of await page.evaluate(()=>window.accessTest.sent))
      assert.deepEqual(body.attachmentMail.attachments, sent[0].attachmentMail.attachments);
    assert.deepEqual(errors, []);
    console.log("Mocked undo, compose, rejection, retry, reply and forward passed at", width);
    await page.close();
  }
} finally {
  await browser.close();
}
