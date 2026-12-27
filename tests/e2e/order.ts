/**
 * One person's visit in a real browser: arrive as a guest, find a dish, order it, come back to it,
 * see it on a phone and cancel it. No message goes to Genie, so it costs nothing.
 * Needs a running app at BASE_URL (default http://localhost:3000). `npm run verify` starts one.
 */
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, type Page } from "playwright";

const base = process.env.BASE_URL ?? "http://localhost:3000";
assert(
  ["localhost", "127.0.0.1"].includes(new URL(base).hostname),
  "This check places an order, so it only runs against a local app.",
);
const pictures = "test-results/e2e";
await mkdir(pictures, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({
  baseURL: base,
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
const page = await context.newPage();
const faults: string[] = [];
const listen = (at: Page) => {
  at.on("pageerror", (error) => faults.push(error.message));
  at.on("response", (answer) => {
    if (answer.status() >= 500) faults.push(`${answer.status()} from ${answer.url()}`);
  });
};
listen(page);

let step = "";
const say = (words: string) => {
  step = words;
  console.log(`- ${words}`);
};

try {
  say("arrives and starts as a vegetarian guest");
  await page.goto("/");
  await page.getByRole("button", { name: /Vegetarian, no peanuts/ }).click();
  await page.waitForURL((url) => url.pathname === "/");

  say("adds a dish from Explore");
  await page.getByRole("link", { name: "Explore" }).filter({ visible: true }).click();
  await page.waitForURL("**/explore");
  const add = page.getByRole("button", { name: /^Add / }).filter({ visible: true }).first();
  const dish = (await add.getAttribute("aria-label"))?.replace(/^Add /, "");
  assert(dish, "The first dish has no name.");
  await add.click();
  const ticket = page.getByRole("complementary", { name: "Ticket" });
  await ticket.getByText(dish, { exact: true }).waitFor();

  say("still has the dish after a reload");
  await page.reload();
  await ticket.getByText(dish, { exact: true }).waitFor();

  say("reviews the order, and nothing is ordered yet");
  await ticket.getByRole("button", { name: /^Review order for/ }).click();
  const place = ticket.getByRole("button", { name: /^Place order for/ });
  await place.waitFor();
  const total = (await place.innerText()).match(/₹[\d,]+/)?.[0];
  assert(total, "The button does not say what the order costs.");
  assert.equal((await orders(page)).length, 0, "A review placed an order.");

  say("orders once");
  await place.click();
  await ticket.getByRole("button", { name: "Cancel order" }).waitFor();
  assert.equal((await orders(page)).length, 1, "One yes must place one order.");

  say("finds the order after a reload, with the same dish and total");
  await page.getByRole("link", { name: "Orders" }).filter({ visible: true }).click();
  await page.waitForURL("**/orders");
  await page.reload();
  const row = page.getByRole("main").getByRole("listitem").filter({ hasText: dish });
  await row.waitFor();
  assert.equal(await row.count(), 1);
  assert((await row.innerText()).includes(total), `The order does not cost ${total}.`);
  await page.screenshot({ path: `${pictures}/orders.png` });

  say("sees the same order on a phone, with nothing cut off");
  const phone = await context.newPage();
  listen(phone);
  await phone.setViewportSize({ width: 390, height: 844 });
  for (const path of ["/explore", "/orders", "/"]) {
    await phone.goto(path);
    await phone.getByRole("button", { name: /Open ticket/ }).waitFor();
    const beyond = await phone.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    assert(beyond <= 0, `${path} is ${beyond} px wider than the phone.`);
  }
  await phone.getByRole("button", { name: /Open ticket/ }).click();
  const sheet = phone.getByRole("dialog", { name: "Your ticket" });
  await sheet.getByText(dish).first().waitFor();
  await phone.screenshot({ path: `${pictures}/phone-ticket.png` });

  say("cancels it there, and the first tab agrees");
  await sheet.getByRole("button", { name: "Cancel order" }).click();
  await sheet.getByText("Cancelled. Nothing will be delivered").waitFor();
  await page.reload();
  await row.getByText("Cancelled").waitFor();
  assert.equal((await orders(page)).length, 1);

  assert.deepEqual(faults, [], "The browser or the server reported errors.");
  console.log(`PASS: ${dish}, ${total}. Pictures are in ${pictures}.`);
} catch (error) {
  await page.screenshot({ path: `${pictures}/failed.png` }).catch(() => {});
  console.error(`FAIL while the visitor ${step}. Pictures are in ${pictures}.`);
  if (faults.length > 0) console.error(faults.join("\n"));
  console.error(error);
  process.exitCode = 1;
} finally {
  await browser.close();
}

/** What the server has stored for this visitor, whatever the page shows. */
async function orders(at: Page): Promise<unknown[]> {
  const answer = await at.request.get("/api/orders");
  assert(answer.ok(), `/api/orders answered ${answer.status()}`);
  return ((await answer.json()) as { orders: unknown[] }).orders;
}
