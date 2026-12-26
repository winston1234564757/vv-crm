// Run with Node and Playwright. PW can point to an existing playwright-core installation.
// This smoke test makes no purchase. Every write request and tracking lookup is blocked.
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW || "playwright-core");
const origin = new URL(process.argv[2] || "http://127.0.0.1:3127").origin;
const browser = await chromium.launch();
const receipt = {
  key: randomUUID(), time: Date.now(), care: true,
  delivery: "berezivka", payment: "courier_cash", free: false, extended: false,
  order: { order_no: "QA-2026", public_token: "otest12345678", total: 3600 },
};

try {
  const page = await browser.newPage({ serviceWorkers: "block", reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const request = route.request();
    if (!["GET","HEAD"].includes(request.method()) || new URL(request.url()).pathname.startsWith("/track/")) {
      return route.abort();
    }
    return route.continue();
  });

  const url = origin + "/shop/checkout/success?receipt=" + receipt.key;
  await page.goto(url);
  await page.getByText(/У цій вкладці немає/).waitFor();
  await page.evaluate(data => sessionStorage.setItem("mm.checkout.receipt", JSON.stringify(data)), receipt);
  for (const width of [320,390,1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.reload();
    await page.getByRole("heading", { name: "Замовлення прийнято" }).waitFor();
    await page.getByText(/Запит Care 365\+ отримано/).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    const track = page.getByRole("link", { name: "Відстежити замовлення" });
    const copy = page.getByRole("button", { name: "Скопіювати посилання" });
    assert.equal(await track.getAttribute("href"), "/track/" + receipt.order.public_token);
    for (const control of [track,copy]) {
      assert.ok((await control.boundingBox()).height >= 48, "Action too short at " + width);
    }
    // Avoid changing the system clipboard.
    await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
      configurable: true, value: { writeText: async value => { window.qaLink = value; } },
    }));
    await copy.click();
    assert.equal(await page.evaluate(() => window.qaLink), origin + "/track/" + receipt.order.public_token);
    console.log(width + "px: reload, tracking, copy and target heights passed");
  }
  await page.goto(origin + "/shop/checkout?buy=device&qty=1");
  await page.getByRole("heading", { name: "Перевірте товар" }).waitFor();
  await page.goto(origin + "/shop/checkout/success?receipt=" + randomUUID());
  await page.getByText(/У цій вкладці немає/).waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
