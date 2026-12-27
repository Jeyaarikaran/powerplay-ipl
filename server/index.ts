import express from "express";
import helmet from "helmet";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { createClient } from "redis";
import {
  cmd,
  entry,
  type ClientEvents,
  type ServerEvents,
} from "../shared/game";
import {
  type Room,
  GameError,
  roomCode,
  enter,
  act,
  view,
  create,
  hash,
  check,
  leave,
  tick,
} from "./engine";
const app = express(),
  http = createServer(app);
const origin = process.env.PUBLIC_ORIGIN;
if (
  process.env.NODE_ENV === "production" &&
  (!process.env.REDIS_URL || !origin)
)
  throw Error("Set REDIS_URL and PUBLIC_ORIGIN");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "script-src": ["'self'", "'wasm-unsafe-eval'"],
        "worker-src": ["'self'", "blob:"],
        "upgrade-insecure-requests": origin?.startsWith("https:") ? [] : null,
      },
    },
    strictTransportSecurity: origin?.startsWith("https:") ? undefined : false,
  }),
);
app.use(express.static("dist"));
const io = new Server<ClientEvents, ServerEvents>(http, {
  transports: ["websocket"],
  maxHttpBufferSize: 8192,
  pingInterval: 6000,
  pingTimeout: 7000,
  allowRequest: (req, cb) => {
    const o = req.headers.origin;
    cb(
      null,
      !o || (origin ? o === origin : o === "http://" + req.headers.host),
    );
  },
});
const redis = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true })
  : null;
const rooms = new Map<string, Room>(),
  prefix = "powerplay:v1:";
const locks = new Map<string, Promise<unknown>>();
function serial<T>(c: string, fn: () => Promise<T>) {
  const p = (locks.get(c) || Promise.resolve()).catch(() => {}).then(fn);
  locks.set(c, p);
  const clean = () => {
    if (locks.get(c) === p) locks.delete(c);
  };
  p.then(clean, clean);
  return p;
}
function sync(r: Room) {
  if ((rooms.get(r.code)?.rev ?? -1) >= r.rev) return;
  rooms.set(r.code, r);
  for (const s of io.sockets.sockets.values()) {
    if (s.data.code !== r.code) continue;
    if (r.members[s.data.key]?.sid !== s.id) {
      s.data.code = "";
      s.emit("removed", "Seat opened on another device or session expired");
      continue;
    }
    s.emit("snapshot", view(r, s.data.key), Date.now());
  }
}
const lua =
  "local v=redis.call('GET',KEYS[1]); if (v and tostring(cjson.decode(v).rev)~=ARGV[1]) or (not v and ARGV[1]~='0') then return 0 end; redis.call('SET',KEYS[1],ARGV[2],'EX',86400); redis.call('PUBLISH',KEYS[2],ARGV[2]); return 1";
if (redis) {
  redis.on("error", (e) => console.error("Redis:", e.message));
  await redis.connect();
  const sub = redis.duplicate();
  sub.on("error", (e) => console.error(e.message));
  await sub.connect();
  await sub.subscribe(prefix + "events", (s) => sync(JSON.parse(s)));
  for await (const keys of redis.scanIterator({ MATCH: prefix + "room:*" }))
    for (const key of keys) {
      const v = await redis.get(key);
      if (v) sync(JSON.parse(v));
    }
}
app.get("/health", (_, res) =>
  res
    .status(redis && !redis.isReady ? 503 : 200)
    .json({ state: redis ? "redis" : "volatile" }),
);
function update(c: string, fn: (r: Room, n: number) => boolean, fresh = false) {
  return serial(c, async () => {
    for (let tries = 0; tries < 5; tries++) {
      const last = rooms.get(c),
        n = Date.now();
      check(
        fresh ? !last : !!last && last.expires > n,
        fresh ? "Try creating again" : "Room not found or expired",
      );
      const r = last ? structuredClone(last) : create(c, n);
      if (!fn(r, n)) return r;
      const rev = r.rev++;
      r.expires = n + 86400000;
      if (
        redis &&
        !(await redis.eval(lua, {
          keys: [prefix + "room:" + c, prefix + "events"],
          arguments: [String(rev), JSON.stringify(r)],
        }))
      ) {
        const data = await redis.get(prefix + "room:" + c);
        check(data, "Room expired");
        sync(JSON.parse(data));
        continue;
      }
      sync(r);
      return r;
    }
    throw Error("Room busy. Retry.");
  });
}
const rates = new Map<string, { n: number; time: number }>();
function rate(k: string, max: number, ms: number) {
  const now = Date.now(),
    v = rates.get(k);
  if (!v || v.time <= now) rates.set(k, { n: 1, time: now + ms });
  else check(++v.n <= max, "Slow down and retry");
}
io.on("connection", (s) => {
  let busy = false;
  function failure(e: unknown) {
    if (e instanceof GameError) return e.message;
    console.error(e);
    return "Service unavailable. Retry.";
  }
  s.on("enter", async (data, ack) => {
    if (typeof ack !== "function") return;
    if (busy || s.data.code) return ack({ error: "Already connecting" });
    busy = true;
    try {
      rate(s.handshake.address, 100, 60000);
      const v = entry.safeParse(data);
      check(v.success, "Invalid name or room code");
      const { code, nick, key } = v.data;
      if (!code) rate("new:" + s.handshake.address, 12, 60000);
      check(
        !code || /^[A-Za-z0-9_.!~-]{16}$/.test(code),
        "Check the 16-character room code",
      );
      const c = code || roomCode(),
        k = hash(key);
      const r = await update(
        c,
        (r, n) => {
          check(s.connected, "Connection closed");
          enter(r, k, nick, s.id, n);
          return true;
        },
        !code,
      );
      s.data = { code: c, key: k };
      ack({ code: c, nick: r.members[k].nick });
      s.emit("snapshot", view(r, s.data.key), Date.now());
    } catch (e) {
      ack({ error: failure(e) });
    } finally {
      busy = false;
    }
  });
  s.on("act", async (data, ack) => {
    if (typeof ack !== "function") return;
    try {
      rate(s.id, 14, 1000);
      const { code, key } = s.data;
      check(code, "Join first");
      const v = cmd.safeParse(data);
      check(v.success, "Invalid action");
      const { rev, act: a } = v.data;
      await update(code, (r, n) => {
        check(r.members[key]?.sid === s.id, "Session replaced");
        check(!r.end || n < r.end, "Window ended");
        check(
          rev === r.rev ||
            (a.kind === "buy" &&
              r.phase === "Claim" &&
              r.pid === a.pid &&
              rev <= r.rev),
          "Room changed. Check latest price and retry.",
        );
        act(r, key, a, n);
        return true;
      });
      ack({});
    } catch (e) {
      ack({ error: failure(e) });
    }
  });
  async function exit() {
    const { code, key } = s.data;
    if (!code) return;
    s.data.code = "";
    await update(code, (r) => {
      if (r.members[key]?.sid !== s.id) return false;
      leave(r, key);
      return true;
    });
  }
  s.on("leave", async (ack) => {
    try {
      await exit();
      if (typeof ack === "function") ack({});
    } catch (e) {
      if (typeof ack === "function") ack({ error: failure(e) });
    }
  });
  s.on("disconnect", () => {
    exit().catch(console.error);
  });
});
setInterval(() => {
  const n = Date.now();
  for (const [c, r] of rooms) {
    if (r.expires < n) {
      rooms.delete(c);
      continue;
    }
    const live = Object.values(r.members);
    if (
      !(
        r.end &&
        (r.end <= n ||
          (r.botAt <= n &&
            [
              "Bidding",
              "Claim",
              "Duel",
              "Accelerated",
              "Market",
              "Break",
              "Trading",
            ].includes(r.phase)))
      ) &&
      !live.some(
        (m) =>
          m.sid && m.until <= n + (io.sockets.sockets.has(m.sid) ? 14000 : 0),
      )
    )
      continue;
    if (locks.has(c)) continue;
    update(c, (x, now) => {
      let renewed = false;
      for (const m of Object.values(x.members))
        if (m.sid && m.until <= now + 14000 && io.sockets.sockets.has(m.sid)) {
          m.until = now + 30000;
          renewed = true;
        }
      return tick(x, now) || renewed;
    }).catch(console.error);
  }
}, 150);
setInterval(() => {
  for (const [k, v] of rates) if (v.time < Date.now()) rates.delete(k);
}, 60000);
http.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () =>
    console.log(
      "Powerplay listening",
      http.address(),
      redis ? "Redis" : "in memory",
    ),
);
