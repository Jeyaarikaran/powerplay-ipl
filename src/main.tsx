import { createRoot } from "react-dom/client";
import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  lazy,
  Suspense,
} from "react";
import { io, type Socket } from "socket.io-client";
import {
  ArrowUpRight,
  ArrowRightLeft,
  Users,
  Copy,
  Check,
  LogOut,
  Box,
  Monitor,
  Trophy,
  Volume2,
  VolumeX,
  ChevronRight,
  Gavel,
  Clock,
  Download,
  Radio,
  X,
  Shield,
} from "lucide-react";
import {
  ids,
  colors,
  players,
  money,
  roles,
  standings,
  abroad,
  limit,
  nextBid,
  type View,
  type Act,
  type Team,
  type Offer,
  type ServerEvents,
  type ClientEvents,
  type Entry,
} from "../shared/game";
import "./style.css";
const Hall = lazy(() => import("./Hall"));
const invited = new URLSearchParams(location.search).get("room") || "";
const link = (code: string) =>
  location.origin + "/?room=" + encodeURIComponent(code);
const name = (v: View, t: Team) => t + " • " + v.seats[t].nick;
type Send = (a: Act, ok?: () => void) => void;
type Props = { v: View; t: Team; send: Send };
let audio: AudioContext | undefined;
function enableAudio() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {}
}
function strike() {
  if (!audio || audio.state !== "running") return;
  const ctx = audio;
  for (const [freq, decay, amp] of [
    [133, 0.18, 0.47],
    [373, 0.1, 0.23],
    [900, 0.06, 0.12],
    [1890, 0.034, 0.065],
  ]) {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.value = freq;
    gain.gain.value = amp;
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + decay);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + decay);
  }
}
class Safe extends React.Component<
  { children: React.ReactNode; fail: () => void },
  { bad: boolean }
> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.bad ? null : this.props.children;
  }
}
function Mark({ team }: { team: Team }) {
  const color = colors[team];
  return (
    <svg
      width="46"
      height="49"
      viewBox="0 0 50 54"
      aria-label={team + " monogram"}
    >
      <path fill={color} d="M3 7 25 1 47 7 45 34Q42 45 25 53Q8 45 5 34Z" />
      <path fill="#101724" d="M6 10 25 5 44 10 42 32Q40 42 25 49Q10 42 8 32Z" />
      <path fill={color} d="M17 14 25 10 33 14 25 18ZM19 38H31L25 43Z" />
      <text
        x="25"
        y="33"
        textAnchor="middle"
        fontSize={team.length > 3 ? 14 : 17}
        fontFamily="Barlow,sans-serif"
        fill={color}
      >
        {team}
      </text>
    </svg>
  );
}
function Brand() {
  return (
    <div className="brand">
      <span>╱╱</span> POWERPLAY <small>27</small>
    </div>
  );
}
function RoleArt({ role }: { role: string }) {
  return (
    <div className={"art " + role}>
      <small>ROLE ART</small>
    </div>
  );
}
function save(blob: Blob, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function exportResult(v: View, kind: string) {
  const ranks = standings(v),
    file = "Powerplay-" + v.code;
  const data = ranks.map(({ squad, ...s }, i) => ({
    rank: i + 1,
    ...s,
    players: squad.map((p) => players[p]),
  }));
  if (kind === "JSON")
    return save(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      file + ".json",
    );
  if (kind === "CSV") {
    const csv = [
      [
        "Rank",
        "Team",
        "Manager",
        "Power",
        "Bat",
        "Bowl",
        "AR",
        "Efficiency",
        "Lakh left",
        "Player",
        "Role",
        "Overseas",
        "Rating",
      ],
      ...data.flatMap((d) =>
        d.players.map((p) => [
          d.rank,
          d.team,
          d.nick,
          d.score,
          d.bat,
          d.bowl,
          d.ar,
          d.efficiency,
          d.cash,
          p.name,
          p.role,
          p.foreign,
          p.rating,
        ]),
      ),
    ]
      .map((row) =>
        row
          .map(
            (x) =>
              '"' +
              String(x)
                .replace(/^[=+@-]/, "'$&")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    return save(
      new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }),
      file + ".csv",
    );
  }
  const canvas = document.createElement("canvas");
  canvas.width = 1400;
  canvas.height = 1350;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0b1323";
  c.fillRect(0, 0, 1400, 1350);
  c.fillStyle = "#ffcb67";
  c.font = "bold 76px Arial";
  c.fillText("POWERPLAY   /   FINAL TEN", 65, 128);
  c.font = "30px Arial";
  c.fillStyle = "white";
  c.fillText(
    "TEAM                MANAGER                                             PLAYERS         POWER",
    72,
    216,
  );
  ranks.forEach((r, i) => {
    const y = 312 + i * 105;
    c.fillStyle = colors[r.team];
    c.font = "bold 44px Arial";
    c.fillText(i + 1 + "  " + r.team, 70, y);
    c.fillStyle = "white";
    c.fillText(r.nick, 340, y, 530);
    c.fillText(String(r.squad.length), 965, y);
    c.fillText(String(r.score), 1170, y);
  });
  canvas.toBlob((b) => b && save(b, file + ".png"));
}
function Squads({ v, t }: { v: View; t?: Team }) {
  const [sel, set] = useState<Team>(t || ids[0]),
    s = v.seats[sel];
  return (
    <div className="panel">
      <div className="flex flex-wrap gap-2">
        {ids.map((i) => (
          <button
            key={i}
            className={sel === i ? "active" : ""}
            onClick={() => set(i)}
          >
            {i} · {v.seats[i].squad.length}
          </button>
        ))}
      </div>
      <h2>{name(v, sel)}</h2>
      <p>
        {money(s.cash)} left · {s.squad.length}/25 players · {abroad(s)}/8
        overseas
      </p>
      {s.squad.map((id) => {
        const p = players[id];
        return (
          <div key={id} className="row">
            <b>{p.name}</b>
            <span>
              {roles[p.role]} · {p.foreign ? "OS" : "IND"} · {p.rating}
            </span>
          </div>
        );
      })}
      {!s.squad.length && <p>No players signed yet.</p>}
    </div>
  );
}
function Pool({ v, t, send }: { v: View; t: Team; send: Send }) {
  const [role, R] = useState(""),
    [status, S] = useState(""),
    [base, B] = useState("");
  const pool = v.unsold
    .map((i) => players[i])
    .filter(
      (p) =>
        (!role || role === p.role) &&
        (!status || status === (p.foreign ? "OS" : "IND")) &&
        (!base || p.base === Number(base)),
    )
    .sort((a, b) => b.rating - a.rating);
  const open = ["Market", "Accelerated", "Claim"].includes(v.phase);
  const seat = v.seats[t];
  return (
    <div className="panel">
      <h2>Unsold pool</h2>
      <p>
        {open
          ? "First claim starts a 5s window. Multiple teams enter a 10s tie-break."
          : "Buying opens in accelerated rounds and the final market."}
      </p>
      <div className="flex gap-2 flex-wrap">
        <select
          aria-label="Role"
          value={role}
          onChange={(e) => R(e.target.value)}
        >
          <option value="">All roles</option>
          {Object.entries(roles).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Nationality"
          value={status}
          onChange={(e) => S(e.target.value)}
        >
          <option value="">All origins</option>
          <option value="IND">Indian</option>
          <option value="OS">Overseas</option>
        </select>
        <select
          aria-label="Base price"
          value={base}
          onChange={(e) => B(e.target.value)}
        >
          <option value="">Any base</option>
          {[...new Set(Object.values(players).map((p) => p.base))]
            .sort((a, b) => a - b)
            .map((b) => (
              <option value={b} key={b}>
                {money(b)}
              </option>
            ))}
        </select>
      </div>
      {pool.map((p) => (
        <div className="row" key={p.id}>
          <div>
            <b>{p.name}</b>
            <p>
              {p.role} · {p.foreign ? "Overseas" : "India"} · {p.rating} ·{" "}
              {money(p.base)}
            </p>
          </div>
          <button
            className="primary"
            disabled={
              !open ||
              (!!v.pid && v.pid !== p.id) ||
              v.claimants.includes(t) ||
              seat.squad.length >= 25 ||
              p.base > limit(seat) ||
              (p.foreign && abroad(seat) >= 8)
            }
            onClick={() => send({ kind: "buy", pid: p.id })}
          >
            {v.claimants.includes(t) && v.pid === p.id
              ? "Claimed"
              : "Buy at Base Price"}
          </button>
        </div>
      ))}
      {!pool.length && <p>No matching players.</p>}
    </div>
  );
}
function OfferCard({
  v,
  t,
  o,
  send,
  counter,
}: { o: Offer; counter: (o: Offer) => void } & Props) {
  const line = (ids: number[], cash: number) =>
    [
      ...ids.map((i) => players[i].name),
      ...(cash > 0 ? [money(cash)] : []),
    ].join(" + ");
  return (
    <div className="offer">
      <b>
        {name(v, o.from)} → {name(v, o.to)}
      </b>
      <p>
        {line(o.give, o.cash)} for {line(o.get, -o.cash)}
      </p>
      <div className="flex gap-2 flex-wrap">
        {o.to === t ? (
          <>
            <button
              className="primary"
              onClick={() => send({ kind: "accept", id: o.id })}
            >
              Accept
            </button>
            <button onClick={() => send({ kind: "reject", id: o.id })}>
              Reject
            </button>
            <button onClick={() => counter(o)}>Counter-offer</button>
          </>
        ) : (
          <button onClick={() => send({ kind: "cancel", id: o.id })}>
            Cancel offer
          </button>
        )}
      </div>
    </div>
  );
}
function Trades({
  v,
  t,
  send,
  seed,
  counter,
}: Props & { seed?: Offer; counter: (o: Offer) => void }) {
  const [to, T] = useState<Team>(seed?.from || ids.find((i) => i !== t)!),
    [give, G] = useState<number[]>(seed?.get || []),
    [get, H] = useState<number[]>(seed?.give || []),
    [cash, C] = useState(seed ? String(-seed.cash / 100) : "0");
  const open = ["Break", "Trading"].includes(v.phase);
  function side(team: Team, items: number[], set: (n: number[]) => void) {
    return (
      <div>
        <b>{name(v, team)}</b>
        <p>
          {money(v.seats[team].cash)} · {v.seats[team].squad.length} players
        </p>
        <div className="scrollmini">
          {v.seats[team].squad.map((i) => (
            <label key={i} className="flex gap-2 items-center">
              <input
                type="checkbox"
                checked={items.includes(i)}
                onChange={(e) =>
                  set(
                    e.target.checked
                      ? [...items, i]
                      : items.filter((x) => x !== i),
                  )
                }
              />
              {players[i].name} · {players[i].role}
            </label>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="panel">
      <h2>Trade desk</h2>
      <p>Both squads must finish with 18–25 players and at most 8 overseas.</p>
      {v.offers
        .filter((o) => o.from === t || o.to === t)
        .map((o) => (
          <OfferCard key={o.id} {...{ v, t, o, send, counter }} />
        ))}
      {!open ? (
        <p>
          Trading opens at mid-auction breaks and before the final rankings.
        </p>
      ) : (
        <>
          <select
            aria-label="Trading partner"
            disabled={!!seed}
            value={to}
            onChange={(e) => {
              T(e.target.value as Team);
              H([]);
            }}
          >
            {ids
              .filter((x) => x !== t)
              .map((x) => (
                <option key={x} value={x}>
                  {name(v, x)}
                </option>
              ))}
          </select>
          <div className="grid gap-4 sm:grid-cols-2 my-4">
            {side(t, give, G)}
            {side(to, get, H)}
          </div>
          <label>
            Cash in crore · positive pays them, negative requests cash
            <input
              type="number"
              min="-120"
              max="120"
              step=".01"
              value={cash}
              onChange={(e) => C(e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={
              (!give.length && !get.length) ||
              !Number.isFinite(+cash) ||
              Math.abs(+cash) > 120
            }
            onClick={() =>
              send(
                {
                  kind: "offer",
                  to,
                  give,
                  get,
                  cash: Math.round(Number(cash) * 100),
                  counter: seed?.id,
                },
                () => {
                  G([]);
                  H([]);
                  C("0");
                },
              )
            }
          >
            {seed ? "Send counter-offer" : "Send trade offer"}
          </button>
        </>
      )}
    </div>
  );
}
function TeamGrid({ v, t, send }: { v: View; t?: Team; send: Send }) {
  return (
    <div className="seats">
      {ids.map((id) => {
        const s = v.seats[id];
        return (
          <button
            key={id}
            className={"seat " + (id === t ? "mine" : "")}
            disabled={v.phase !== "Lobby" || !s.bot}
            onClick={() => send({ kind: "seat", team: id })}
          >
            <Mark team={id} />
            <div>
              <strong>
                {id} {id === t ? " · YOU" : ""}
              </strong>
              <div>{v.phase === "Lobby" && s.bot ? "Select team" : s.nick}</div>
              {s.takeover && <small>[BOT TAKEOVER]</small>}
              {v.phase !== "Lobby" && (
                <small>
                  {money(s.cash)} · {s.squad.length}/25
                </small>
              )}
            </div>
            {v.phase === "Lobby" && s.bot && <ChevronRight size={16} />}
          </button>
        );
      })}
    </div>
  );
}
function Results({ v }: { v: View }) {
  const list = standings(v);
  return (
    <div className="panel">
      <h2>Grand finale</h2>
      <p>
        Power = 25% top four batters / keepers, 25% top four bowlers, 15% top
        two all-rounders, 25% top 18 and 10% spending efficiency. Empty slots
        score zero.
      </p>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "#",
                "Manager",
                "Bat",
                "Bowl",
                "AR",
                "Depth",
                "Efficiency",
                "Power",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((s, i) => (
              <tr key={s.team}>
                <td>{i + 1}</td>
                <td>
                  {name(v, s.team)} {s.takeover ? "[BOT TAKEOVER]" : ""}
                </td>
                {[s.bat, s.bowl, s.ar, s.depth, s.efficiency, s.score].map(
                  (n, j) => (
                    <td key={j}>{n}</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-2 my-4">
        {["CSV", "JSON", "Image"].map((k) => (
          <button key={k} onClick={() => exportResult(v, k)}>
            <Download size={16} />
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}
function App() {
  const last = localStorage.getItem("pp.last") || "";
  const [code, setCode] = useState(invited || last),
    [nick, setNick] = useState(localStorage.getItem("pp.nick") || ""),
    [v, setV] = useState<View>(),
    [online, setOnline] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, say] = useState(""),
    [confirm, ask] = useState(false),
    [tab, setTab] = useState("Teams"),
    [seed, seedOffer] = useState<Offer>(),
    [clock, now] = useState(Date.now()),
    [lite, setLite] = useState(
      () =>
        (localStorage.getItem("pp.lite") ??
          (innerWidth < 680 ? "yes" : "no")) === "yes" ||
        !window.WebGL2RenderingContext,
    ),
    [voice, sound] = useState(true),
    [copied, copy] = useState(false),
    [hiddenOffer, hide] = useState(0);
  const socket = useRef<Socket<ServerEvents, ClientEvents> | null>(null),
    offset = useRef(0),
    myName = useRef(""),
    timer = useRef(0),
    board = useRef<HTMLDivElement>(null);
  const notify = useCallback((s: string) => {
    say(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => say(""), 4800);
  }, []);
  const fallback = useCallback(() => {
    setLite(true);
    notify("Switched to Lite to keep bidding responsive.");
  }, [notify]);
  useEffect(() => {
    if (seed && !v?.offers.some((x) => x.id === seed.id)) seedOffer(undefined);
  }, [v?.rev, seed]);
  function openTab(k: string) {
    setTab(k);
    seedOffer(undefined);
  }
  function counter(o: Offer) {
    setTab("Trades");
    seedOffer({ ...o });
    hide(o.id);
    setTimeout(() => board.current?.scrollIntoView({ behavior: "smooth" }), 50);
  }
  useEffect(() => {
    const id = setInterval(() => now(Date.now() + offset.current), 150);
    return () => {
      clearInterval(id);
      socket.current?.disconnect();
    };
  }, []);
  useEffect(() => {
    if (["Accelerated", "Market", "Claim", "Duel"].includes(v?.phase || ""))
      openTab("Unsold");
    if (["Trading", "Break"].includes(v?.phase || "")) openTab("Trades");
    if (v?.phase === "Final") openTab("Results");
  }, [v?.phase]);
  useEffect(() => {
    if (lite && voice && ["Sold", "Unsold"].includes(v?.phase || "")) strike();
  }, [v?.started]);
  function home() {
    socket.current?.disconnect();
    socket.current = null;
    void audio?.close();
    audio = undefined;
    setV(undefined);
    setOnline(false);
    ask(false);
    setBusy(false);
    openTab("Teams");
    hide(0);
    history.replaceState({}, "", "/");
    window.scrollTo(0, 0);
  }
  function connect(newRoom: boolean) {
    const display = nick.normalize("NFKC").trim().replace(/ +/g, " ");
    if ([...display].length < 2 || [...display].length > 20)
      return notify("Enter a nickname with 2–20 characters.");
    const c = newRoom ? "" : code.trim();
    if (!newRoom && c.length !== 16)
      return notify("Enter the full 16-character code.");
    if (voice) enableAudio();
    const req: Entry = {
      nick: display,
      code: c,
      key:
        (c && localStorage.getItem("key:" + c)) ||
        Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
          n.toString(16).padStart(2, "0"),
        ).join(""),
    };
    myName.current = display;
    socket.current?.disconnect();
    setBusy(true);
    const s: Socket<ServerEvents, ClientEvents> = io({
      transports: ["websocket"],
      autoConnect: false,
      reconnection: true,
    });
    socket.current = s;
    s.on("connect", () => {
      s.emit("enter", req, (res) => {
        if (s !== socket.current) return;
        if (res.error || !res.code) {
          home();
          notify(res.error || "Unable to join");
          return;
        }
        req.code = res.code;
        myName.current = res.nick || display;
        setCode(res.code);
        localStorage.setItem("key:" + res.code, req.key);
        localStorage.setItem("nick:" + res.code, myName.current);
        localStorage.setItem("pp.last", res.code);
        localStorage.setItem("pp.nick", myName.current);
        history.replaceState({}, "", link(res.code));
        setBusy(false);
        setOnline(true);
      });
    });
    s.on("snapshot", (x, n) => {
      if (s !== socket.current) return;
      offset.current = n - Date.now();
      now(n);
      setV(x);
    });
    s.on("disconnect", () => setOnline(false));
    s.on("connect_error", () => {
      setBusy(false);
      notify("Unable to reach the room server. Retrying…");
    });
    s.on("removed", (why) => {
      home();
      notify(why);
    });
    s.connect();
  }
  const t =
    v && ids.find((t) => v.seats[t].nick === myName.current && !v.seats[t].bot);
  const send: Send = (act, ok) => {
    if (!v || !online || !socket.current?.connected)
      return notify("Reconnecting. Try again shortly.");
    socket.current.emit("act", { rev: v.rev, act }, (res) => {
      if (res.error) notify(res.error);
      else {
        if (act.kind === "offer") {
          seedOffer(undefined);
          notify("Trade offer sent");
        }
        ok?.();
      }
    });
  };
  function exit() {
    const s = socket.current;
    if (!s?.connected) return home();
    const done = () => {
      if (socket.current === s) home();
    };
    s.emit("leave", done);
    setTimeout(done, 900);
  }
  async function invite() {
    try {
      await navigator.clipboard.writeText(link(v!.code));
      copy(true);
      setTimeout(() => copy(false), 2000);
    } catch {
      window.prompt("Copy this invite link", link(v!.code));
    }
  }
  const toast = notice ? (
    <div role="status" className="toast">
      {notice}
    </div>
  ) : null;
  if (!v)
    return (
      <main className="welcome">
        <div className="containerx">
          <header>
            <Brand />
            <small className="live">
              <Radio size={16} /> LIVE MULTIPLAYER
            </small>
          </header>
          <div className="entry">
            <div className="pitch">
              <div className="over">
                CRICKET AUCTION &nbsp; / &nbsp; SEASON 2027
              </div>
              <h1>
                BUILD YOUR
                <br />
                <em>FRANCHISE.</em>
              </h1>
              <p>
                Ten tables. One trophy. Bring your friends or take on the
                computer in a live cricket auction.
              </p>
              <div className="features">
                {[
                  ["10", "TEAMS"],
                  ["255", "PLAYERS"],
                  ["₹120 Cr", "PER TEAM"],
                ].map(([n, l]) => (
                  <div key={n}>
                    <b>{n}</b>
                    <small>{l}</small>
                  </div>
                ))}
              </div>
            </div>
            <form
              className="join"
              onSubmit={(e) => {
                e.preventDefault();
                connect(false);
              }}
            >
              <div className="flex gap-2 items-center">
                <Shield className="amber" />
                <h2>Manager sign-in</h2>
              </div>
              <label>
                Manager nickname
                <input
                  placeholder="e.g. Arjun"
                  value={nick}
                  minLength={2}
                  required
                  autoComplete="nickname"
                  onChange={(e) => setNick(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={busy}
                className="primary w-full"
                onClick={() => connect(true)}
              >
                Create room <ArrowUpRight size={19} />
              </button>
              <div className="divider">OR JOIN A ROOM</div>
              <label>
                Room code
                <input
                  value={code}
                  placeholder="16-character code"
                  spellCheck={false}
                  onChange={(e) => setCode(e.target.value)}
                />
              </label>
              <button disabled={busy} className="w-full">
                <Users size={17} />
                {busy
                  ? "Connecting…"
                  : last && code === last
                    ? "Rejoin room"
                    : "Join room"}
              </button>
              <p>
                Use this browser to reclaim your seat. Your rejoin key is saved
                in this browser.
              </p>
            </form>
          </div>
          {toast}
        </div>
      </main>
    );
  const host = v.host === myName.current,
    seat = t ? v.seats[t] : null,
    p = players[v.pid],
    final = v.phase === "Final",
    lobby = v.phase === "Lobby",
    seconds = Math.max(0, Math.ceil((v.end - clock) / 1000));
  const bidding = ["Bidding", "Duel"].includes(v.phase),
    allowed =
      t &&
      seat &&
      bidding &&
      !v.out.includes(t) &&
      v.leader !== t &&
      (v.phase !== "Duel" || v.claimants.includes(t));
  const incoming = v.offers.find((o) => o.to === t && o.id !== hiddenOffer);
  const champ = final ? standings(v)[0] : null;
  return (
    <main className="containerx">
      <header>
        <Brand />
        <div className="flex gap-2 flex-wrap items-center">
          <button title="Copy invite link" onClick={invite}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "Copied" : v.code}
          </button>
          {!lobby && (
            <>
              <button
                aria-label="Toggle sound"
                onClick={() => {
                  enableAudio();
                  sound(!voice);
                }}
              >
                {voice ? <Volume2 size={17} /> : <VolumeX size={17} />}
              </button>
              <button
                onClick={() => {
                  localStorage.setItem("pp.lite", lite ? "no" : "yes");
                  setLite(!lite);
                }}
              >
                {lite ? <Box size={17} /> : <Monitor size={17} />}
                {lite ? "High 3D" : "Lite 2D"}
              </button>
            </>
          )}
          <button onClick={() => (final ? exit() : ask(true))}>
            <LogOut size={16} />
            Leave Auction
          </button>
        </div>
      </header>
      {!online && (
        <div className="offer">
          Reconnecting… bidding paused on this screen.
        </div>
      )}
      {lobby ? (
        <>
          <div className="row flex-wrap">
            <div>
              <div className="over">LIVE LOBBY · {v.host} HOSTS</div>
              <h2>Choose your franchise, {myName.current}</h2>
            </div>
            {host ? (
              <button
                className="primary"
                disabled={!t}
                onClick={() => send({ kind: "start" })}
              >
                <Gavel size={18} />
                Start auction
              </button>
            ) : (
              <p>Waiting for {v.host} to start.</p>
            )}
          </div>
          <p>
            Invite up to nine other managers. Bots take unclaimed seats at
            kickoff.
          </p>
          <TeamGrid v={v} t={t} send={send} />
          <div className="rules">
            <b>Fresh draft · 255 players</b>
            <p>
              Each manager gets ₹120 Cr for 18–25 players, with up to 8
              overseas. Every bid protects the minimum squad reserve. Each 50
              lots opens a short market and trade break. At the final market
              close, any mandatory vacancies are filled from remaining players
              at base price before final trades.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="row topbar">
            <div className="over">
              {online ? "● LIVE" : "OFFLINE"} &nbsp; / &nbsp; LOT {v.lot} OF 255
            </div>
            <b>{v.phase}</b>
            {!final && (
              <b className="flex items-center gap-2">
                <Clock size={16} />
                {seconds}s
              </b>
            )}
          </div>
          <div className="studio">
            <div className="stage">
              {lite ? (
                <div className="flat">
                  {p ? <RoleArt role={p.role} /> : <Trophy size={94} />}
                  <div>
                    <small>{v.phase.toUpperCase()}</small>
                    <h2>
                      {champ
                        ? champ.team + " wins"
                        : p?.name || "Auction interval"}
                    </h2>
                    <p>
                      {p
                        ? [p.role, p.country, "Rating " + p.rating].join(" • ")
                        : "Powerplay 2027"}
                    </p>
                    <b>
                      {v.leader ? name(v, v.leader) : ""}{" "}
                      {v.price ? money(v.price) : ""}
                    </b>
                  </div>
                </div>
              ) : (
                <Safe fail={fallback}>
                  <Suspense fallback={<p className="p-6">Loading the hall…</p>}>
                    <Hall v={v} hit={() => voice && strike()} lite={fallback} />
                  </Suspense>
                </Safe>
              )}
            </div>
            <aside>
              {t && seat && (
                <div className="row">
                  <Mark team={t} />
                  <div className="grow min-w-0">
                    <b>{name(v, t)}</b>
                    <p>
                      {seat.squad.length}/25 · {abroad(seat)}/8 OS
                    </p>
                  </div>
                  <b>{money(seat.cash)}</b>
                </div>
              )}
              {p ? (
                <>
                  <div className="over">
                    {roles[p.role]} · {p.country} · {p.rating} PTS
                  </div>
                  <h2>{p.name}</h2>
                  <p>
                    Base {money(p.base)}{" "}
                    {seat
                      ? " · Bid limit " + money(Math.max(0, limit(seat)))
                      : ""}
                  </p>
                  <div className="price">{money(v.price || p.base)}</div>
                  <p>
                    {v.leader
                      ? name(v, v.leader) +
                        (v.phase === "Sold" ? " won" : " leads")
                      : v.phase === "Unsold"
                        ? "Added to unsold pool"
                        : "Opening price"}
                  </p>
                  {bidding && t && seat && (
                    <div className="flex gap-2">
                      <button
                        className="primary grow"
                        disabled={
                          !allowed || limit(seat) < nextBid(v) || !seconds
                        }
                        onClick={() => send({ kind: "bid" })}
                      >
                        {v.leader === t
                          ? "You lead"
                          : v.out.includes(t)
                            ? "Out"
                            : "Bid " + money(nextBid(v))}
                      </button>
                      <button
                        disabled={!allowed}
                        onClick={() => send({ kind: "pass" })}
                      >
                        Pass
                      </button>
                    </div>
                  )}
                  {["Claim", "Duel"].includes(v.phase) && (
                    <p>
                      Interested · {v.claimants.join(", ")}. First claim holds
                      base price.
                    </p>
                  )}
                  {v.phase === "Claim" && t && (
                    <button
                      className="primary"
                      disabled={v.claimants.includes(t)}
                      onClick={() => send({ kind: "buy", pid: p.id })}
                    >
                      Buy at Base Price
                    </button>
                  )}
                </>
              ) : champ ? (
                <>
                  <Trophy className="amber" />
                  <h2>{champ.team} wins</h2>
                  <p>
                    {champ.nick} · {champ.score} points
                  </p>
                  <button className="primary" onClick={exit}>
                    Leave Room &amp; Return to Home
                  </button>
                </>
              ) : (
                <>
                  <h2>{v.phase}</h2>
                  <p>
                    {["Trading", "Break"].includes(v.phase)
                      ? "Exchange players and cash below."
                      : "Claim an unsold player in one click. At final market close, missing mandatory slots are filled at base."}
                  </p>
                  {host && (
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            "Close this window for every manager now?",
                          )
                        )
                          send({ kind: "advance" });
                      }}
                    >
                      Close {v.phase} window
                    </button>
                  )}
                </>
              )}
            </aside>
          </div>
          <div className="ticker">
            <small>LIVE FEED</small>
            <b>{v.log[0] || "Bidding opens after the reveal"}</b>
          </div>
          <div ref={board} className="tabs">
            {[
              ...(final ? ["Results"] : []),
              "Teams",
              "Squads",
              "Unsold",
              "Trades",
              "Activity",
            ].map((k) => (
              <button
                key={k}
                onClick={() => openTab(k)}
                className={tab === k ? "active" : ""}
              >
                {k === "Trades" && <ArrowRightLeft size={15} />}
                {k}
                {k === "Unsold" ? " " + v.unsold.length : ""}
              </button>
            ))}
          </div>
          {tab === "Teams" && <TeamGrid {...{ v, t, send }} />}
          {tab === "Squads" && <Squads v={v} t={t} />}
          {tab === "Unsold" && t && <Pool {...{ v, t, send }} />}
          {tab === "Trades" && t && (
            <Trades key={seed?.id || 0} {...{ v, t, send, counter, seed }} />
          )}
          {tab === "Results" && final && <Results v={v} />}
          {tab === "Activity" && (
            <div className="panel">
              {v.log.map((s, i) => (
                <div className="row" key={i}>
                  {s}
                </div>
              ))}
            </div>
          )}
          {incoming && t && (
            <div className="incoming">
              <button
                className="float-right"
                aria-label="Hide offer"
                onClick={() => hide(incoming.id)}
              >
                <X size={16} />
              </button>
              <OfferCard {...{ v, t, send, counter }} o={incoming} />
            </div>
          )}
        </>
      )}
      {toast}
      {confirm && (
        <div className="scrim">
          <section className="panel" role="dialog" aria-modal="true">
            <h2>Leave this room?</h2>
            <p>
              {lobby
                ? "Your lobby seat will be released."
                : "A bot takes over immediately. Rejoin with the same code in this browser to reclaim your team."}
            </p>
            <div className="flex gap-3">
              <button autoFocus onClick={() => ask(false)}>
                Stay
              </button>
              <button className="primary" onClick={exit}>
                Leave now
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
