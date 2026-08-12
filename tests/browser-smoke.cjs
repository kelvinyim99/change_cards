const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const url = process.env.TEST_URL || "http://127.0.0.1:4173";

(async () => {
  const consoleErrors = [];
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  await page.goto(url);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForLoadState("networkidle");

  assert.equal(await page.locator("#loginDialog").isVisible(), true);
  assert.equal(await page.locator("#loginForm input").count(), 1);
  await page.locator("#playerName").fill("首领本人");
  await page.locator('#loginForm button[type="submit"]').click();
  await page.waitForFunction(() => !document.querySelector("#loginDialog").open);
  await page.waitForTimeout(700);
  assert.equal(await page.locator(".troop-card").count(), 60);
  assert.equal(await page.locator("#collectedCount").innerText(), "23");
  await page.screenshot({ path: path.join(root, "test-artifacts", "collection-desktop.png"), fullPage: true });

  const giant = page.locator('[data-id="giant"]');
  assert.match(await giant.getAttribute("class"), /is-missing/);
  const originalGiant = await giant.elementHandle();
  await giant.click();
  assert.match(await giant.getAttribute("class"), /is-owned/);
  assert.equal(await originalGiant.evaluate((element) => element.isConnected), true);
  await giant.click();
  assert.match(await giant.getAttribute("class"), /is-spare/);
  assert.equal(await originalGiant.evaluate((element) => element.isConnected), true);

  await page.locator("#saveButton").click();
  await page.waitForSelector("#matchesView.is-active");
  await page.waitForTimeout(250);
  assert.ok(await page.locator(".match-card.swap").count() >= 1);
  assert.equal(await page.locator(".match-card:not(.swap)").count(), 0);
  assert.equal(await page.getByText("可赠送给我").count(), 0);
  assert.ok((await page.locator(".partner b").first().innerText()).length > 0);
  assert.ok(Number(await page.locator("#allMatchCount").innerText()) >= 1);
  await page.screenshot({ path: path.join(root, "test-artifacts", "matches-desktop.png"), fullPage: true });

  await page.locator('[data-view="collection"]').click();
  await giant.click();
  await page.locator("#saveButton").click();
  await page.waitForSelector("#matchesView.is-active");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.goto(url);
  await mobile.waitForLoadState("networkidle");
  await mobile.locator("#playerName").fill("首领本人");
  await mobile.locator('#loginForm button[type="submit"]').click();
  await mobile.waitForFunction(() => !document.querySelector("#loginDialog").open);
  await mobile.waitForTimeout(700);
  assert.equal(await mobile.locator(".troop-card").count(), 60);
  await mobile.screenshot({ path: path.join(root, "test-artifacts", "collection-mobile.png"), fullPage: true });
  await mobile.close();

  await browser.close();
  assert.deepEqual(consoleErrors, []);
  console.log("browser smoke passed: login, 60 cards, state cycle, save, matching, responsive layout");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
