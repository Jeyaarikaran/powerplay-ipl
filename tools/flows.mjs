import chromium from "@sparticuz/chromium";
import { chromium as pw } from "playwright-core";
import assert from "node:assert/strict";
import { createClient } from "redis";
import { mkdirSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { create, enter, act, roomCode, hash } from "../server/engine.ts";
import { players, ids } from "../shared/game.ts";
if (!process.env.TEST_REDIS_URL)
  throw Error("Use an isolated test Redis instance");
const db = createClient({ url: process.env.TEST_REDIS_URL });
await db.connect();
mkdirSync("artifacts", { recursive: true });
const url = process.env.URL || "http://127.0.0.1:3000",
  code = roomCode();
const room = create(code, Date.now()),
  tokens = [0, 1].map(() => randomBytes(24).toString("hex"));
const order = room.deck.sort(
  (a, b) => Number(players[a].foreign) - Number(players[b].foreign),
);
for (let i = 0; i < 10; i++) {
  const team = ids[i];
  if (i < 2) {
    const k = hash(tokens[i]);
    enter(room, k, i ? "Meera" : "Arjun", "", Date.now());
    room.members[k].sid = "seed";
    act(room, k, { kind: "seat", team }, Date.now());
    room.members[k].sid = "";
  }
  const s = room.seats[team];
  s.squad = order.splice(0, 17);
  s.cash = 6500;
}
for (const t of ids) room.seats[t].squad.push(...order.splice(0, 2));
room.unsold = order.splice(0);
room.lot = 255;
room.phase = "Market";
room.roundEnd = room.end = Date.now() + 180000;
room.rev = 1;
room.botAt = room.end;
await db.set("powerplay:v1:room:" + code, JSON.stringify(room), { EX: 600 });
await db.publish("powerplay:v1:events", JSON.stringify(room));
const browser = await pw.launch({
  args: chromium.args.filter((x) => !x.includes("single-process")),
  executablePath: await chromium.executablePath(),
  headless: true,
});
try {
  const a = await browser.newPage(),
    b = await browser.newPage();
  for (const [i, page] of [a, b].entries()) {
    page.setDefaultTimeout(9000);
    page.on("pageerror", (e) => console.error(e));
    await page.goto(url + "/?room=" + encodeURIComponent(code));
    await page.evaluate(
      ([code, key]) => {
        localStorage.setItem("key:" + code, key);
        localStorage.setItem("pp.lite", "yes");
      },
      [code, tokens[i]],
    );
    await page.reload();
    await page.getByLabel("Manager nickname").fill(i ? "Meera" : "Arjun");
    await page
      .locator("button[type=submit],form button:not([type])")
      .first()
      .click();
    await page.getByText("Unsold pool").waitFor();
    page.on("dialog", (d) => d.accept());
  }
  const click = (page, name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await click(a, "Buy at Base Price");
  await b.locator("aside").getByText("Buy at Base Price").click();
  await b.getByText("Duel", { exact: true }).first().waitFor();
  await b.locator("aside button.primary").click();
  await b
    .getByText("Sold", { exact: true })
    .first()
    .waitFor({ timeout: 14000 });
  await click(a, "Close Market window");
  await a.getByText("Trade desk").waitFor();
  await a.locator(".scrollmini").first().getByRole("checkbox").first().check();
  await a.locator(".scrollmini").last().getByRole("checkbox").first().check();
  await click(a, "Send trade offer");
  await b.locator(".incoming").waitFor();
  await b.screenshot({ path: "artifacts/trade.png", fullPage: true });
  await b.locator(".incoming").getByText("Counter-offer").click();
  await b.getByRole("spinbutton").fill("2.5");
  await click(b, "Send counter-offer");
  await a.locator(".incoming").getByText("Accept").click();
  await b.getByText(/TRADE COMPLETE/).waitFor();
  await click(a, "Close Trading window");
  await a.getByText("Grand finale").waitFor();
  await a.screenshot({ path: "artifacts/final.png", fullPage: true });
  for (const kind of ["JSON", "CSV", "Image"]) {
    const download = a.waitForEvent("download");
    await click(a, kind);
    assert.equal(await (await download).failure(), null);
  }
  await click(a, "Leave Room & Return to Home");
  await a.getByText("Manager sign-in").waitFor();
  console.log(
    "Browser flows passed: claim, duel, sale, trade, counter, accept, finale, 3 downloads, leave",
  );
} finally {
  await browser.close();
  await db.del("powerplay:v1:room:" + code);
  await db.quit();
}
