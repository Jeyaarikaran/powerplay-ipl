import test from "node:test";
import assert from "node:assert/strict";
import {
  act,
  create,
  enter,
  leave,
  roomCode,
  tick,
  view,
  type Room,
} from "../server/engine";
import {
  players,
  nextBid,
  ids,
  abroad,
  standings,
  type Act,
} from "../shared/game";
const at = 5000;
function game() {
  const r = create(roomCode(), at);
  for (const [i, t] of ids.slice(0, 2).entries()) {
    enter(r, t, "Manager " + i, t, at);
    act(r, t, { kind: "seat", team: t }, at);
  }
  return r;
}
function go(r: Room, k: string, a: Act) {
  act(r, k, a, at);
  r.rev++;
}
function pool() {
  const r = game();
  r.phase = "Market";
  r.roundEnd = at + 120000;
  r.end = r.roundEnd;
  r.unsold.push(r.deck.shift()!);
  return r;
}
test("identity, duplicate normalized nicknames, takeover and secret-safe views", () => {
  const r = game();
  assert.match(r.code, /^(?=.*[A-Za-z])(?=.*\d)(?=.*[.!_~-]).{16}$/);
  for (const nick of [
    "a",
    "Manager 0",
    "mANAGER_0",
    "bullshit",
    "A".repeat(21),
  ])
    assert.throws(() => enter(r, "bad", nick, "X", at));
  assert.throws(() => go(r, "MI", { kind: "seat", team: "CSK" }));
  go(r, "CSK", { kind: "start" });
  leave(r, "CSK");
  assert.equal(r.host, "Manager 1");
  assert.ok(r.seats.CSK.takeover);
  assert.ok(r.seats.CSK.bot);
  assert.throws(() => enter(r, "fake", "Manager 0", "new", at));
  enter(r, "CSK", "Different", "new", at);
  assert.equal(r.seats.CSK.nick, "Manager 0");
  assert.ok(!r.seats.CSK.bot);
  assert.ok(!("members" in view(r)) && !("deck" in view(r)));
});
test("reserve, pass, overseas, leader and maximum squad gates", () => {
  const r = game();
  go(r, "CSK", { kind: "start" });
  tick(r, r.end);
  const s = r.seats.CSK;
  s.cash = nextBid(r) + 17 * 30 - 1;
  assert.throws(() => go(r, "CSK", { kind: "bid" }));
  s.cash = 12000;
  go(r, "CSK", { kind: "bid" });
  assert.throws(() => go(r, "CSK", { kind: "bid" }));
  go(r, "MI", { kind: "pass" });
  assert.throws(() => go(r, "MI", { kind: "bid" }));
  const q = pool();
  q.seats.MI.squad = q.deck.filter((i) => players[i].foreign).slice(0, 8);
  const pid = q.deck.filter((i) => players[i].foreign)[8];
  q.unsold.push(pid);
  assert.throws(() => go(q, "MI", { kind: "buy", pid }));
  q.seats.MI.squad = q.deck.slice(0, 25);
  assert.throws(() => go(q, "MI", { kind: "buy", pid }));
});
test("exact single-claim base sale after five seconds", () => {
  const r = pool(),
    pid = r.unsold[0];
  go(r, "CSK", { kind: "buy", pid });
  assert.equal(r.end, at + 5000);
  tick(r, at + 5000);
  assert.equal(r.phase, "Sold");
  assert.equal(r.seats.CSK.cash, 12000 - players[pid].base);
  assert.ok(!r.unsold.includes(pid));
});
test("claimants only, fixed ten seconds, no extension and no double award", () => {
  const r = pool(),
    pid = r.unsold[0];
  enterAs(r);
  go(r, "CSK", { kind: "buy", pid });
  go(r, "MI", { kind: "buy", pid });
  tick(r, r.end);
  assert.equal(r.phase, "Duel");
  assert.equal(r.leader, "CSK");
  assert.throws(() => act(r, "GT", { kind: "bid" }, at + 6000));
  act(r, "MI", { kind: "bid" }, at + 6000);
  assert.equal(r.end, at + 15000);
  tick(r, r.end);
  assert.deepEqual(r.seats.MI.squad, [pid]);
  assert.equal(r.seats.CSK.squad.length, 0);
});
function enterAs(r: Room) {
  r.members.GT = { nick: "Third", sid: "GT", team: "GT", until: at + 30000 };
  r.seats.GT.bot = false;
}
function trade() {
  const r = game();
  r.phase = "Trading";
  r.end = at + 120000;
  const locals = r.deck.filter((i) => !players[i].foreign);
  for (const t of ["MI", "CSK"] as const) {
    const a = r.seats[t];
    a.squad = locals.splice(0, 20);
    a.cash = 6000;
  }
  return r;
}
test("hybrid multi-player counter, strict recipient, stale ownership recheck, cancellation", () => {
  const r = trade(),
    a = r.seats.CSK.squad.slice(0, 2),
    b = r.seats.MI.squad.slice(0, 2);
  go(r, "CSK", { kind: "offer", to: "MI", give: a, get: b, cash: 100 });
  const id = r.offers[0].id;
  assert.throws(() => go(r, "CSK", { kind: "accept", id }));
  go(r, "MI", {
    kind: "offer",
    to: "CSK",
    give: b,
    get: a,
    cash: -200,
    counter: id,
  });
  const current = r.offers[0].id;
  assert.equal(r.offers.length, 1);
  assert.notEqual(current, id);
  go(r, "CSK", { kind: "accept", id: current });
  assert.equal(r.seats.MI.cash, 6200);
  assert.equal(r.seats.CSK.cash, 5800);
  assert.ok(a.every((i) => r.seats.MI.squad.includes(i)));
  go(r, "MI", { kind: "offer", to: "CSK", give: a, get: [], cash: -25 });
  r.seats.MI.squad.pop();
  assert.throws(() => go(r, "CSK", { kind: "accept", id: r.offers[0].id }));
  go(r, "MI", { kind: "cancel", id: r.offers[0].id });
  assert.equal(r.offers.length, 0);
});
test("cash trades, invalid offers, expiry and reject", () => {
  const r = trade(),
    id = r.seats.MI.squad[0],
    offer: Act = { kind: "offer", to: "MI", give: [], get: [id], cash: 50 };
  assert.throws(() => go(r, "CSK", { ...offer, cash: 6001 }));
  assert.throws(() => go(r, "CSK", { ...offer, get: [id, id] }));
  go(r, "CSK", offer);
  go(r, "MI", { kind: "reject", id: r.offers[0].id });
  assert.equal(r.offers.length, 0);
  for (const u of Object.values(r.members)) u.until = at + 60000;
  go(r, "CSK", offer);
  tick(r, at + 45000);
  assert.equal(r.offers.length, 0);
  go(r, "CSK", offer);
  go(r, "MI", { kind: "accept", id: r.offers[0].id });
  assert.equal(r.seats.CSK.cash, 5950);
});
for (const bots of [true, false])
  test(
    "255 lots to rankings with " + (bots ? "bot bidding" : "all unsold"),
    () => {
      const r = game();
      go(r, "CSK", { kind: "start" });
      if (bots) {
        leave(r, "CSK");
        leave(r, "MI");
      } else {
        for (const t of ids) r.seats[t].bot = false;
        for (const m of Object.values(r.members)) m.until = Infinity;
      }
      let n = at,
        steps = 0;
      while (r.phase !== "Final" && steps++ < 30000) {
        n = Math.max(n + 1, Math.min(r.end, r.botAt));
        if (r.phase === "Reveal" || r.phase === "Sold" || r.phase === "Unsold")
          n = r.end;
        tick(r, n);
      }
      assert.equal(r.phase, "Final");
      assert.equal(r.lot, 255);
      const owned = ids.flatMap((t) => r.seats[t].squad);
      assert.equal(owned.length + r.unsold.length, 255);
      assert.equal(new Set(owned.concat(r.unsold)).size, 255);
      for (const s of Object.values(r.seats)) {
        assert.ok(
          s.squad.length >= 18 &&
            s.squad.length <= 25 &&
            s.cash >= 0 &&
            abroad(s) <= 8,
        );
      }
      const ranks = standings(r);
      assert.ok(
        ranks.every((s, i) => i === 0 || ranks[i - 1].score >= s.score),
      );
    },
  );
