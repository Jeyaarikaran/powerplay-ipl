import { randomInt, createHash } from "node:crypto";
import {
  ids,
  players,
  money,
  abroad,
  limit,
  nextBid,
  type Team,
  type Seat,
  type Offer,
  type View,
  type Act,
  type Phase,
} from "../shared/game";
export type Member = { nick: string; team?: Team; sid: string; until: number };
export type Room = View & {
  members: Record<string, Member>;
  deck: number[];
  botAt: number;
  expires: number;
};
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export class GameError extends Error {}
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new GameError(msg);
}
export function roomCode() {
  const alpha = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
    digit = "23456789",
    sym = "-._~!";
  const pick = (s: string) => s[randomInt(s.length)];
  return shuffle([
    pick(alpha),
    pick(digit),
    pick(sym),
    ...Array.from({ length: 13 }, () => pick(alpha + digit + sym)),
  ]).join("");
}
function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = randomInt(i + 1);
    [a[j], a[i]] = [a[i], a[j]];
  }
  return a;
}
export function create(code: string, now: number): Room {
  const seats = Object.fromEntries(
    ids.map((t) => [
      t,
      { nick: "Auto " + t, bot: true, takeover: false, cash: 12000, squad: [] },
    ]),
  ) as unknown as Room["seats"];
  return {
    code,
    rev: 0,
    host: "",
    seats,
    phase: "Lobby",
    end: 0,
    lot: 0,
    pid: 0,
    price: 0,
    leader: null,
    out: [],
    claimants: [],
    unsold: [],
    offers: [],
    log: [],
    event: 0,
    returnTo: null,
    roundEnd: 0,
    started: 0,
    members: {},
    deck: shuffle(Object.keys(players).map(Number)),
    botAt: 0,
    expires: now + 86400000,
  };
}
export function view(r: Room, key?: string): View {
  const { members, deck, botAt, expires, ...v } = r;
  const team = key && members[key]?.team;
  return {
    ...v,
    offers: v.offers.filter((o) => o.to === team || o.from === team),
  };
}
export const label = (r: Room, t: Team) => t + " • " + r.seats[t].nick;
function log(r: Room, s: string) {
  r.log.unshift(s);
  r.log.length = Math.min(40, r.log.length);
  r.event++;
}
function normal(s: string) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ ._-]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s");
}
export function enter(
  r: Room,
  key: string,
  name: string,
  sid: string,
  now: number,
) {
  let m = r.members[key];
  if (!m) {
    check(r.phase === "Lobby", "Started. Rejoin on the original browser.");
    const nick = name.normalize("NFKC").trim().replace(/ +/g, " ");
    check(
      normal(nick).length >= 2 &&
        [...nick].length >= 2 &&
        [...nick].length <= 20 &&
        /^[\p{L}\p{N}][\p{L}\p{N}\p{M} ._-]+$/u.test(nick),
      "Use 2–20 letters, numbers, spaces, dots, underscores or hyphens",
    );
    check(
      !/(fuck|shit|bitch|cunt|asshole|bastard|dickhead|punda|othaip|motherf|whore|bitch)/i.test(
        normal(nick),
      ) && !/^auto /i.test(nick),
      "Please choose another name",
    );
    check(
      !Object.values(r.members).some((x) => normal(x.nick) === normal(nick)),
      "Nickname already taken",
    );
    check(Object.keys(r.members).length < 10, "Room full");
    m = r.members[key] = { nick, sid, until: now + 30000 };
  } else {
    m.sid = sid;
    m.until = now + 30000;
    if (m.team) {
      Object.assign(r.seats[m.team], { bot: false, takeover: false });
      log(r, m.nick + " rejoined");
    }
  }
  if (!r.host) r.host = m.nick;
}
export function leave(r: Room, k: string) {
  const m = r.members[k];
  if (!m) return;
  m.sid = "";
  if (m.team) {
    if (r.phase === "Lobby")
      Object.assign(r.seats[m.team], {
        nick: "Auto " + m.team,
        bot: true,
        takeover: false,
      });
    else if (r.phase !== "Final") {
      Object.assign(r.seats[m.team], { bot: true, takeover: true });
      log(r, label(r, m.team) + " [BOT TAKEOVER]");
    }
  }
  if (r.phase === "Lobby") delete r.members[k];
  if (r.host === m.nick)
    r.host = Object.values(r.members).find((x) => x.sid)?.nick || "";
}
function phase(r: Room, p: Phase, ms: number, n: number) {
  r.phase = p;
  r.end = ms ? n + ms : 0;
  r.started = n;
  r.botAt = n + 1150;
}
function reset(r: Room) {
  r.price = 0;
  r.leader = null;
  r.out = [];
  r.claimants = [];
  r.pid = 0;
}
function draw(r: Room, n: number) {
  reset(r);
  r.returnTo = null;
  r.lot++;
  r.pid = r.deck.shift()!;
  phase(r, "Reveal", 2600, n);
}
function market(r: Room, n: number) {
  reset(r);
  r.returnTo = null;
  phase(
    r,
    r.deck.length ? "Accelerated" : "Market",
    r.deck.length ? 45000 : 120000,
    n,
  );
  r.roundEnd = r.end;
}
function trading(r: Room, n: number) {
  reset(r);
  r.returnTo = null;
  r.offers = [];
  phase(
    r,
    r.deck.length ? "Break" : "Trading",
    r.deck.length ? 60000 : 120000,
    n,
  );
}
function valid(s: Seat, pid: number, amt: number) {
  return (
    s.squad.length < 25 &&
    amt <= limit(s) &&
    (!players[pid].foreign || abroad(s) < 8)
  );
}
// Protect a feasible completion, including domestic eligibility and limited low-price supply.
function reserve(r: Room, purchase?: [Team, number, number]) {
  const available = [...r.unsold, ...r.deck]
    .filter((x) => x !== purchase?.[1])
    .sort(
      (a, b) =>
        players[a].base - players[b].base ||
        Number(players[b].foreign) - Number(players[a].foreign),
    );
  const plans = ids.map((t) => {
    const s = r.seats[t],
      buy = purchase?.[0] === t ? purchase : null;
    return {
      t,
      need: Math.max(0, 18 - s.squad.length - Number(!!buy)),
      cash: s.cash - (buy?.[2] || 0),
      os: 8 - abroad(s) - Number(!!buy && players[buy[1]].foreign),
    };
  });
  const result: [Team, number][] = [];
  let left = plans.reduce((a, p) => a + p.need, 0);
  for (const pid of available) {
    if (!left) break;
    const p = players[pid],
      a = plans
        .filter((q) => q.need && q.cash >= p.base && (!p.foreign || q.os > 0))
        .sort((a, b) => a.cash / a.need - b.cash / b.need || a.os - b.os)[0];
    if (!a) continue;
    a.cash -= p.base;
    a.need--;
    left--;
    if (p.foreign) a.os--;
    result.push([a.t, pid]);
  }
  return plans.every((p) => !p.need) ? result : null;
}
function allowed(r: Room, t: Team, amt: number) {
  return (
    !r.out.includes(t) &&
    r.leader !== t &&
    (r.phase !== "Duel" || r.claimants.includes(t)) &&
    valid(r.seats[t], r.pid, amt) &&
    !!reserve(r, [t, r.pid, amt])
  );
}
function acquire(r: Room, t: Team, id: number, amount: number) {
  const s = r.seats[t];
  check(valid(s, id, amount), "Purse, squad or overseas limit");
  s.squad.push(id);
  s.cash -= amount;
  r.unsold = r.unsold.filter((i) => i !== id);
}
function settle(r: Room, n: number) {
  const p = players[r.pid];
  if (r.leader) {
    acquire(r, r.leader, r.pid, r.price);
    log(
      r,
      "SOLD • " + p.name + " → " + label(r, r.leader) + " · " + money(r.price),
    );
    phase(r, "Sold", 2300, n);
  } else {
    r.unsold.push(r.pid);
    log(r, "UNSOLD • " + p.name);
    phase(r, "Unsold", 2300, n);
  }
}
function bid(r: Room, t: Team, n: number) {
  const price = nextBid(r);
  check(
    allowed(r, t, price),
    "Cannot bid. Check pass, purse reserve, eligible slots and leader.",
  );
  r.price = price;
  r.leader = t;
  if (r.phase === "Bidding") r.end = n + 10000;
  r.botAt = n + 1150 + randomInt(700);
  log(r, label(r, t) + " bids " + money(price));
}
function buy(r: Room, t: Team, id: number, n: number) {
  check(
    r.unsold.includes(id) &&
      ["Accelerated", "Market", "Claim"].includes(r.phase),
    "Base-price window is closed",
  );
  check(
    !r.claimants.includes(t) && (!r.pid || id === r.pid),
    "Another claim is active",
  );
  check(
    valid(r.seats[t], id, players[id].base) &&
      reserve(r, [t, id, players[id].base]),
    "Cannot claim. Check purse reserve and squad capacity.",
  );
  if (r.phase !== "Claim") {
    r.returnTo = r.phase as "Market" | "Accelerated";
    phase(r, "Claim", 5000, n);
    r.pid = id;
  }
  r.claimants.push(t);
  log(r, label(r, t) + " claims " + players[id].name);
}
function endMarket(r: Room, n: number) {
  if (!r.deck.length) {
    const picks = reserve(r);
    check(picks, "Cannot complete mandatory slots");
    for (const [t, i] of picks) {
      acquire(r, t, i, players[i].base);
      log(
        r,
        "Minimum fill • " +
          label(r, t) +
          " adds " +
          players[i].name +
          " at " +
          money(players[i].base),
      );
    }
  }
  trading(r, n);
}
function transfer(r: Room, o: Offer, execute: boolean) {
  const a = r.seats[o.from],
    b = r.seats[o.to];
  check(
    o.to !== o.from && o.give.length + o.get.length > 0,
    "Include players and a different franchise",
  );
  check(
    (o.give.length && o.get.length) ||
      (o.give.length && o.cash < 0) ||
      (o.get.length && o.cash > 0),
    "Pay the selling franchise",
  );
  const side = (s: Seat, give: number[], get: number[], amount: number) => {
    check(
      new Set(give).size === give.length &&
        give.every((x) => s.squad.includes(x)),
      "Player no longer owned or repeated",
    );
    const next = {
      ...s,
      cash: s.cash - amount,
      squad: s.squad.filter((x) => !give.includes(x)).concat(get),
    };
    check(
      next.cash >= 0 &&
        next.cash <= 12000 &&
        next.squad.length >= 18 &&
        next.squad.length <= 25 &&
        abroad(next) <= 8,
      "Both teams need 18–25 players, ≤8 overseas and ₹0–120 Cr",
    );
    return next;
  };
  const A = side(a, o.give, o.get, o.cash),
    B = side(b, o.get, o.give, -o.cash);
  if (execute) {
    r.seats[o.from] = A;
    r.seats[o.to] = B;
    const desc = (arr: number[], amt: number) =>
      [
        ...arr.map((i) => players[i].name),
        ...(amt > 0 ? [money(amt)] : []),
      ].join(" + ");
    log(
      r,
      "TRADE COMPLETE • " +
        label(r, o.from) +
        " sends " +
        desc(o.give, o.cash) +
        " to " +
        label(r, o.to) +
        " for " +
        desc(o.get, -o.cash),
    );
    r.offers = r.offers.filter(
      (x) => ![x.from, x.to].some((y) => y === o.from || y === o.to),
    );
  }
}
function respond(
  r: Room,
  t: Team,
  id: number,
  accept: boolean,
  n: number,
  cancel = false,
) {
  const o = r.offers.find((x) => x.id === id);
  check(
    o && o.due > n && (cancel ? o.from : o.to) === t,
    "Offer expired or unavailable",
  );
  if (accept) transfer(r, o, true);
  else {
    r.offers = r.offers.filter((x) => x !== o);
    log(r, label(r, t) + (cancel ? " cancelled" : " declined") + " an offer");
  }
}
export function act(r: Room, key: string, a: Act, n: number) {
  const m = r.members[key];
  check(m?.sid, "Session closed");
  if (a.kind === "seat") {
    check(r.phase === "Lobby" && r.seats[a.team].bot, "Seat not available");
    if (m.team)
      Object.assign(r.seats[m.team], { bot: true, nick: "Auto " + m.team });
    m.team = a.team;
    Object.assign(r.seats[a.team], { nick: m.nick, bot: false });
    return;
  }
  const t = m.team;
  check(t, "Choose a team first");
  if (a.kind === "start") {
    check(
      r.host === m.nick &&
        r.phase === "Lobby" &&
        Object.values(r.members).every((u) => u.team),
      "Host starts after everyone selects a team",
    );
    draw(r, n);
    return;
  }
  if (a.kind === "advance") {
    check(
      r.host === m.nick &&
        ["Break", "Trading", "Accelerated", "Market"].includes(r.phase),
      "Only the host can advance this phase",
    );
    r.end = n;
    tick(r, n);
    return;
  }
  if (a.kind === "buy") {
    buy(r, t, a.pid, n);
    return;
  }
  if (a.kind === "bid" || a.kind === "pass") {
    check(["Bidding", "Duel"].includes(r.phase) && r.end > n, "Bidding closed");
    if (a.kind === "bid") bid(r, t, n);
    else {
      check(
        !r.out.includes(t) &&
          r.leader !== t &&
          (r.phase !== "Duel" || r.claimants.includes(t)),
        "Cannot pass",
      );
      r.out.push(t);
      log(r, label(r, t) + " passes");
    }
    return;
  }
  check(["Break", "Trading"].includes(r.phase), "Trading closed");
  if (a.kind === "offer") {
    const o = { ...a, from: t, id: r.rev + 1, due: Math.min(n + 45000, r.end) };
    transfer(r, o, false);
    if (a.counter !== undefined) {
      check(
        r.offers.some(
          (x) =>
            x.id === a.counter && x.from === a.to && x.to === t && x.due > n,
        ),
        "Original offer expired",
      );
      r.offers = r.offers.filter((x) => x.id !== a.counter);
    }
    check(
      !r.offers.some((x) => x.from === t && x.to === o.to),
      "Cancel your pending offer first",
    );
    r.offers.push(o);
    return;
  }
  if ("id" in a)
    respond(r, t, a.id, a.kind === "accept", n, a.kind === "cancel");
}
function botBid(r: Room, n: number) {
  const p = players[r.pid],
    price = nextBid(r);
  const choices = shuffle([...ids]).find((t) => {
    const s = r.seats[t],
      same = s.squad.filter((i) => players[i].role === p.role).length;
    const target = (
      { BAT: 5, WK: 2, AR: 4, BOWL: 6 } as Record<string, number>
    )[p.role];
    const budget = s.cash / Math.max(2, 19 - s.squad.length);
    const cap =
      Math.min(
        budget * (0.8 + (p.rating - 65) / 25),
        p.base + (p.rating - 50) ** 2 * 0.55,
      ) * (same < target ? 1.12 : 0.59);
    return s.bot && price <= cap && allowed(r, t, price);
  });
  if (choices) bid(r, choices, n);
  else r.botAt = r.end;
}
export function tick(r: Room, n: number) {
  let changed = false;
  for (const [k, m] of Object.entries(r.members))
    if (m.sid && m.until <= n) {
      leave(r, k);
      changed = true;
    }
  if (r.end && n >= r.end) {
    switch (r.phase) {
      case "Reveal":
        phase(r, "Bidding", 10000, n);
        break;
      case "Bidding":
      case "Duel":
        settle(r, n);
        break;
      case "Sold":
      case "Unsold":
        if (r.returnTo) {
          const p = r.returnTo;
          r.returnTo = null;
          reset(r);
          phase(r, p, Math.max(1, r.roundEnd - n), n);
        } else if (!r.deck.length || r.lot % 50 === 0) market(r, n);
        else draw(r, n);
        break;
      case "Claim":
        r.leader = r.claimants[0];
        r.price = players[r.pid].base;
        if (r.claimants.length === 1) settle(r, n);
        else {
          phase(r, "Duel", 10000, n);
          log(r, "10s tie-break • " + label(r, r.leader) + " holds base price");
        }
        break;
      case "Accelerated":
      case "Market":
        endMarket(r, n);
        break;
      case "Break":
        r.offers = [];
        draw(r, n);
        break;
      case "Trading":
        check(
          ids.every((t) => r.seats[t].squad.length >= 18),
          "Incomplete squads",
        );
        r.offers = [];
        phase(r, "Final", 0, n);
        log(r, "Final standings confirmed");
        break;
    }
    return true;
  }
  if (r.offers.some((o) => o.due <= n)) {
    r.offers = r.offers.filter((o) => o.due > n);
    changed = true;
  }
  if (n < r.botAt || !r.end) return changed;
  switch (r.phase) {
    case "Bidding":
    case "Duel":
      botBid(r, n);
      return true;
    case "Claim": {
      for (const t of ids) {
        const s = r.seats[t],
          p = players[r.pid];
        if (
          s.bot &&
          s.squad.length < 18 &&
          p.rating >= 80 &&
          !r.claimants.includes(t) &&
          valid(s, p.id, p.base) &&
          reserve(r, [t, p.id, p.base])
        ) {
          buy(r, t, p.id, n);
          break;
        }
      }
      r.botAt = n + 1300;
      return true;
    }
    case "Accelerated":
    case "Market": {
      const team = ids
        .filter((t) => r.seats[t].bot && r.seats[t].squad.length < 18)
        .sort((a, b) => r.seats[a].squad.length - r.seats[b].squad.length)[0];
      const best =
        team &&
        r.unsold
          .slice()
          .sort((a, b) => players[b].rating - players[a].rating)
          .find(
            (i) =>
              valid(r.seats[team], i, players[i].base) &&
              reserve(r, [team, i, players[i].base]),
          );
      if (team && best && r.end - n > 6000) buy(r, team, best, n);
      else r.botAt = r.end;
      return true;
    }
    case "Break":
    case "Trading": {
      const o = r.offers.find((x) => r.seats[x.to].bot);
      if (o) {
        const value = (a: number[]) =>
          a.reduce(
            (v, i) => v + players[i].base + 10 * (players[i].rating - 60),
            0,
          );
        respond(r, o.to, o.id, value(o.give) + o.cash >= value(o.get), n);
      }
      r.botAt = n + 2400;
      return true;
    }
  }
  return changed;
}
