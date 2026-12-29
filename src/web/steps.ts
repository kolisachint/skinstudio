import type { Card } from "../core/diary";
import type { Slip } from "../core/flow";
import { clock, dmy, inr, plural, weekday } from "../core/kit";
import type { Panel } from "./client";

// Reception's rules that need no screen: which words stand under a name, which step comes next, and which free time fits a wish.

// ---------- a wish for a day and a part of the day ----------
/** Morning ends at noon and the evening starts at 4 PM. */
export const partOf = (t: number): string => (t < 720 ? "morning" : t < 960 ? "afternoon" : "evening");
export const inPart = (times: readonly number[], part: string): number[] => times.filter((t) => !part || partOf(t) === part.toLowerCase());
/** Full and half hours are enough to choose from. When the day is nearly full, the quarters show too. */
export function offered(times: readonly number[]): number[] { const l = times.filter((t) => t % 30 === 0); return l.length > 2 ? l : [...times]; }
/** The first free time in the wished part of the day. */
export const firstIn = (times: readonly number[], part: string): number | null => offered(inPart(times, part))[0] ?? null;
/** Sat 02-01-2027, morning. */
export const wishOf = (l: { day: string | null; part: string }): string => [l.day ? `${weekday(l.day).slice(0, 3)} ${dmy(l.day)}` : "Any day", l.part.toLowerCase()].filter(Boolean).join(", ");
/** Reads the day and the part back from the words of a patient's wish. */
export function wished(say: string): { day: string | null; part: string } {
  const d = /(\d\d)-(\d\d)-(\d{4})/.exec(say);
  return { day: d ? `${d[3]}-${d[2]}-${d[1]}` : null, part: /, (morning|afternoon|evening)$/.exec(say)?.[1] ?? "" };
}

// ---------- the doctor's plan ----------
/** Hydrafacial, 4 sessions, from 05-01-2027. */
export const planSay = (p: Slip): string => [p.what, p.sessions > 1 ? plural(p.sessions, "session") : "", p.today ? "today" : p.date ? `${p.sessions > 1 ? "from" : "on"} ${dmy(p.date)}` : ""].filter(Boolean).join(", ");
/** Opens the booking with everything that the doctor chose. A plan for today is a walk-in. */
export const planPanel = (who: number, p: Slip, now: string, back?: Panel): Panel => {
  const soon = p.today && p.date === now;
  return { kind: "book", who, plan: p.id, service: p.service, doctor: p.doctor, ...(soon ? { walkin: true } : p.date && p.date > now ? { date: p.date } : {}), ...(back ? { back } : {}) };
};

// ---------- the words under a name on Today ----------
export const span = (mins: number): string => (mins < 60 ? plural(mins, "minute") : plural(Math.floor(mins / 60), "hour"));
/** Minutes after the booked time, once it is long enough to call. Otherwise 0. */
export const lateBy = (a: Pick<Card, "status" | "start">, now: number, from: number): number => ((a.status === "booked" || a.status === "confirmed") && now - a.start >= from ? now - a.start : 0);
/** "Here about 11:50" is a word for a while only. Ten minutes past that time nobody came, so the visit is late again. Other words stay. */
export function passed(a: Pick<Card, "start" | "coming">, now: number): boolean {
  const m = /(\d{1,2}):(\d\d)$/.exec(a.coming);
  if (!m) return false;
  const t = (Number(m[1]) % 12) * 60 + Number(m[2]), at = Math.abs(t - a.start) < Math.abs(t + 720 - a.start) ? t : t + 720;
  return now >= at + 10;
}
export function arriving(a: Pick<Card, "status" | "start" | "coming">, now: number, from: number): string {
  const late = lateBy(a, now, from);
  return (!passed(a, now) && a.coming) || (late ? `${span(late)} late` : `${clock(a.start)}${a.status === "confirmed" ? " ✓" : ""}`);
}
/** 12:40. Without AM or PM, for a time that is near and a line that is short. */
export const hour = (t: number): string => clock(t).slice(0, -3);
export const seenAt = (a: Pick<Card, "expected">, now: number): string => (a.expected === null ? "" : a.expected <= now ? "Can be seen now" : `Seen about ${hour(a.expected)}`);

// ---------- the desk ----------
/** At the desk are the people of today who are done, or who did not agree to the treatment, until reception lets them go. */
export const atDesk = (a: Pick<Card, "status" | "refused" | "away">): boolean => !a.away && (a.status === "done" || (a.status === "cancelled" && a.refused));
export const owes = (open: readonly { patient: number; date: string; due: number }[], patient: number, today: string): number => open.filter((b) => b.patient === patient && b.date === today).reduce((t, b) => t + b.due, 0);
/** The next treatment of today, of someone who stands at the desk after the first visit. */
export const waitsFor = <T extends Pick<Card, "id" | "patient" | "status">>(day: readonly T[], a: { id: number; patient: number }): T | undefined => day.find((x) => x.patient === a.patient && x.id !== a.id && (x.status === "arrived" || x.status === "inroom"));
export function deskLine(o: { due: number; refused: boolean; rx: number; plan: boolean; waits?: string | undefined }): string { return o.due > 0 ? `${inr(o.due)} due` : o.rx > 0 ? "Prescription" : o.waits ? `Then ${o.waits}` : o.plan ? "Next visit" : o.refused ? "No treatment today" : "Ready to go"; }
export type DeskKey = "print" | "sell" | "pay" | "book";
/** Only the steps that apply, in the order in which they are done. The first open one is the next thing to do. */
export function deskSteps(o: { rx: number; unprinted: number; sell: number; bills: number; due: number; plan: boolean }): { key: DeskKey; done: boolean }[] {
  const all: [DeskKey, boolean, boolean][] = [["print", o.rx > 0, o.unprinted === 0], ["sell", o.sell > 0, false], ["pay", o.bills > 0, o.due <= 0], ["book", o.plan, false]];
  return all.filter((x) => x[1]).map(([key, , done]) => ({ key, done }));
}
// What was printed or not wanted is known on this device only, until the page opens again.
export const printed = new Set<number>(), unwanted = new Set<string>();

// ---------- lists of what waits ----------
export function asksSay(asks: number, answered: number): string {
  if (asks && answered) return `${asks + answered} questions and answers for you`;
  return asks ? `${plural(asks, "question")} for you` : answered ? `${plural(answered, "answer")} for you` : "";
}
/** Reception and the owner clear every visit. A doctor sees only the own ones that nobody else can finish. Only the desk sends people home (`home`). */
export const unfinishedFor = <T extends Pick<Card, "mine" | "status">>(all: readonly T[], every: boolean, home = every): T[] => all.filter((a) => (a.status === "done" ? home : every || (a.mine && a.status === "inroom")));
/** Short enough for half a line on a phone. */
export const asksShort = (asks: number, answered: number): string => (asks && answered ? `${asks + answered} requests for you` : asksSay(asks, answered));
/** Whether a new booking takes this call off the list by itself. Then nobody needs to mark it, and an unfinished booking loses nothing. */
export const clearsItself = (f: { kind: string; plan: unknown }): boolean => Boolean(f.plan) || f.kind === "missed" || f.kind === "cancelled";
