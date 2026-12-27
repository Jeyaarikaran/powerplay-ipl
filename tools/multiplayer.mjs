import { io } from "socket.io-client";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
const urls = (process.env.URL || "http://127.0.0.1:3000").split(",");
const teams = [
  "CSK",
  "MI",
  "RCB",
  "KKR",
  "SRH",
  "RR",
  "DC",
  "PBKS",
  "GT",
  "LSG",
];
const keys = teams.map(() => randomBytes(24).toString("hex"));
const all = [],
  views = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 425; i++) {
    if (fn()) return;
    await sleep(40);
  }
  throw Error("Timed out: " + fn);
}
let code = "";
async function join(i, k = keys[i]) {
  const s = io(urls[i % urls.length], {
    transports: ["websocket"],
    forceNew: true,
    reconnection: false,
  });
  all.push(s);
  s.on("snapshot", (v) => {
    views[i] = v;
  });
  const reply = await s
    .timeout(4000)
    .emitWithAck("enter", { code, nick: "User " + i, key: k });
  if (!reply.error) code = reply.code;
  return { s, reply };
}
const act = (i, act, rev = views[i].rev) =>
  all[i].timeout(4000).emitWithAck("act", { act, rev });
try {
  for (const [i, team] of teams.entries()) {
    const { reply } = await join(i);
    assert.equal(reply.error, undefined);
    await until(() => views[i]);
    assert.equal((await act(i, { kind: "seat", team })).error, undefined);
  }
  await until(() => views[0].rev === 20);
  assert.equal(code.length, 16);
  assert.equal((await act(0, { kind: "start" })).error, undefined);
  await until(() => views.every((v) => v.phase === "Bidding"));
  const rev = views[0].rev;
  const results = await Promise.all(
    teams.map((_, i) => act(i, { kind: "bid" }, rev)),
  );
  assert.equal(results.filter((r) => !r.error).length, 1);
  await until(() =>
    views.every(
      (v) =>
        v.leader === views[0].leader &&
        v.price === views[0].price &&
        v.price > 0,
    ),
  );
  const win = views[0].leader;
  console.log("Ten clients, one winning bid", win, views[0].price);
  assert.ok((await act(1, { kind: "bid", price: 1 })).error);
  await all[0].timeout(3000).emitWithAck("leave");
  await until(() => views[1].seats.CSK.takeover);
  const fake = await join(10, randomBytes(24).toString("hex"));
  assert.ok(fake.reply.error);
  const back = await join(0);
  assert.ok(!back.reply.error);
  await until(() => views[1].seats.CSK.takeover === false);
  await until(() => views[1].phase === "Sold");
  assert.equal(views[1].seats[win].squad[0], views[1].pid);
  console.log(
    "Validated takeover, key-based rejoin, invalid action rejection and settlement",
  );
} finally {
  for (const s of all) s.disconnect();
}
