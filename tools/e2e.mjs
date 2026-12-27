import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync("artifacts", { recursive: true });
const browser = await pw.launch({
  args: [
    ...chromium.args.filter((a) => !a.includes("single-process")),
    "--enable-unsafe-swiftshader",
  ],
  executablePath: await chromium.executablePath(),
  headless: true,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.on("pageerror", (e) => console.log("PAGE", e.message));
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.type(), m.text().slice(0, 300));
  });
  page.setDefaultTimeout(12000);
  await page.goto(process.env.URL || "http://127.0.0.1:3000");
  const shot = async (n) =>
    page.screenshot({ path: "artifacts/" + n + ".png", fullPage: true });
  const click = async (name) =>
    page.getByRole("button", { name }).first().click();
  await page.waitForTimeout(600);
  await shot("home");
  await page.getByLabel("Manager nickname").fill("Arjun");
  await click("Create room");
  await click(/CSK/);
  await shot("room");
  await click("Start auction");
  await page.locator("canvas[data-calls]").waitFor({ timeout: 30000 });
  await shot("hall");
  console.log(
    "Canvas metrics",
    await page
      .locator("canvas")
      .evaluateAll((a) =>
        a.map((e) => [e.width, e.height, e.dataset.calls, e.dataset.fps]),
      ),
  );
  console.log((await page.locator("body").innerText()).slice(0, 350));
  if (await page.getByRole("button", { name: "Lite 2D" }).count())
    await click("Lite 2D");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("mobile");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("Leave Auction");
  await click("Leave now");
  await click("Rejoin room");
  await page
    .locator("aside")
    .getByText(/CSK • Arjun/)
    .waitFor();
  console.log("Rejoin passed");
} finally {
  await browser.close();
}
