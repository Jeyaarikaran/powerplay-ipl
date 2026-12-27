import raw from "./players.json";
import { z } from "zod";
export const ids = [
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
] as const;
export type Team = (typeof ids)[number];
export const colors: Record<Team, string> = {
  CSK: "#ffce45",
  MI: "#439eff",
  RCB: "#ff555f",
  KKR: "#bc90ff",
  SRH: "#ff863d",
  RR: "#ff75bc",
  DC: "#6088ff",
  PBKS: "#e64a60",
  GT: "#5cdbd7",
  LSG: "#84cefb",
};
export const players = Object.fromEntries(raw.map((x) => [x.id, x])) as Record<
  number,
  (typeof raw)[number]
>;
export const min = Math.min(...raw.map((p) => p.base));
export const money = (n: number) => "₹" + (n / 100).toFixed(2) + " Cr";
export const roles: Record<string, string> = {
  BAT: "Batter",
  BOWL: "Bowler",
  WK: "Keeper",
  AR: "All-rounder",
};
export type Seat = {
  nick: string;
  bot: boolean;
  takeover: boolean;
  cash: number;
  squad: number[];
};
export const abroad = (s: Seat) =>
  s.squad.filter((i) => players[i].foreign).length;
export const limit = (s: Seat) =>
  s.cash - Math.max(0, 17 - s.squad.length) * min;
export type Phase =
  | "Lobby"
  | "Reveal"
  | "Bidding"
  | "Sold"
  | "Unsold"
  | "Accelerated"
  | "Market"
  | "Claim"
  | "Duel"
  | "Break"
  | "Trading"
  | "Final";
export type Offer = {
  id: number;
  from: Team;
  to: Team;
  give: number[];
  get: number[];
  cash: number;
  due: number;
};
export type View = {
  code: string;
  rev: number;
  host: string;
  seats: Record<Team, Seat>;
  phase: Phase;
  end: number;
  lot: number;
  pid: number;
  price: number;
  leader: Team | null;
  out: Team[];
  claimants: Team[];
  unsold: number[];
  offers: Offer[];
  log: string[];
  event: number;
  returnTo: "Market" | "Accelerated" | null;
  roundEnd: number;
  started: number;
};
export const entry = z.strictObject({
  code: z.string().max(16),
  nick: z.string().max(80),
  key: z.string().regex(/^[a-f0-9]{48}$/),
});
const team = z.enum(ids),
  pid = z.number().int().positive().max(10000),
  list = z.array(pid).max(25);
export const action = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("seat"), team }),
  z.strictObject({ kind: z.enum(["start", "pass", "bid", "advance"]) }),
  z.strictObject({ kind: z.literal("buy"), pid }),
  z.strictObject({
    kind: z.literal("offer"),
    to: team,
    give: list,
    get: list,
    cash: z.number().int().min(-12000).max(12000),
    counter: z.number().int().optional(),
  }),
  z.strictObject({
    kind: z.enum(["accept", "reject", "cancel"]),
    id: z.number().int(),
  }),
]);
export const cmd = z.strictObject({
  rev: z.number().int().nonnegative(),
  act: action,
});
export type Act = z.infer<typeof action>;
export type Entry = z.infer<typeof entry>;
export type Reply = { nick?: string; error?: string; code?: string };
export type Ack = (r: Reply) => void;
export interface ClientEvents {
  enter: (data: Entry, ack: Ack) => void;
  act: (data: z.infer<typeof cmd>, ack: Ack) => void;
  leave: (ack: Ack) => void;
}
export interface ServerEvents {
  snapshot: (view: View, now: number) => void;
  removed: (why: string) => void;
}
export const nextBid = (v: View) =>
  v.price ? v.price + 10 : players[v.pid]?.base || 0;
export function standings(v: View) {
  return ids
    .map((team) => {
      const s = v.seats[team],
        sorted = s.squad
          .map((i) => players[i])
          .sort((a, b) => b.rating - a.rating);
      const group = (roles: string[], n: number) =>
        Math.round(
          sorted
            .filter((p) => roles.includes(p.role))
            .slice(0, n)
            .reduce((a, p) => a + p.rating, 0) / n,
        );
      const bat = group(["BAT", "WK"], 4),
        bowl = group(["BOWL"], 4),
        ar = group(["AR"], 2);
      const depth = sorted.slice(0, 18).reduce((a, p) => a + p.rating, 0) / 18;
      const efficiency = Math.round(
        Math.min(100, (depth * 95) / Math.max(1, (12000 - s.cash) / 100)),
      );
      const score = +(
        bat * 0.25 +
        bowl * 0.25 +
        ar * 0.15 +
        depth * 0.25 +
        efficiency * 0.1
      ).toFixed(2);
      return {
        team,
        bat,
        bowl,
        ar,
        efficiency,
        score,
        depth: Math.round(depth),
        ...s,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score || b.cash - a.cash || a.team.localeCompare(b.team),
    );
}
