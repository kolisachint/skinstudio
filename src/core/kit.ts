// Small tools that every module uses: the database door, dates, money and refusals.
// The app talks to the database only through `Db`: SQLite in the browser, PostgreSQL on the server. docs/DATABASE.md has the rules for queries.

export interface Db {
  all<T = Row>(sql: string, ...p: Val[]): Promise<T[]>;
  get<T = Row>(sql: string, ...p: Val[]): Promise<T | undefined>;
  /** Runs one statement and returns the new row's id. */
  run(sql: string, ...p: Val[]): Promise<number>;
  /** All or nothing. A refusal halfway through leaves no trace. One change runs at a time. */
  tx<T>(f: (db: Db) => Promise<T>): Promise<T>;
}
export type Val = string | number | null;
export type Row = Record<string, Val>;
export type Id = number;

/** A refusal in plain words. The person sees `message`, and nothing is saved. */
export class No extends Error {
  constructor(message: string, readonly code: 400 | 401 | 403 | 404 = 400) { super(message); }
}
export function no(message: string, code: 400 | 401 | 403 | 404 = 400): never { throw new No(message, code); }

// ---------- dates, always in Asia/Kolkata ----------
export interface Now { date: string; min: number; at: string; ms: number }
export function nowAt(ms: number): Now {
  const at = new Date(ms + 330 * 60_000).toISOString().slice(0, 16);
  return { date: at.slice(0, 10), min: Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16)), at, ms };
}
export const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number): string => new Date(day(iso) + n * 86_400_000).toISOString().slice(0, 10);
export const daysFrom = (a: string, b: string): number => Math.round((day(b) - day(a)) / 86_400_000);
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const weekday = (iso: string): string => DAYS[new Date(day(iso)).getUTCDay()] ?? "";
export const isDate = (x: unknown): x is string => typeof x === "string" && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(day(x)) && new Date(day(x)).toISOString().startsWith(x);
export const dmy = (iso: string): string => iso.slice(0, 10).split("-").reverse().join("-");
export function clock(min: number): string {
  const h = Math.floor(min / 60);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(min % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
export function addMonth(iso: string): string {
  const [y = 0, m = 0, d = 0] = iso.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}

// ---------- money and words ----------
const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 12345600 paise gives ₹1,23,456. */
export function inr(paise: number): string {
  const p = Math.abs(paise);
  return `${paise < 0 ? "-" : ""}₹${p % 100 === 0 ? whole.format(p / 100) : exact.format(p / 100)}`;
}
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const initials = (name: string): string => name.replace(/^Dr\.? /, "").split(" ").map((w) => w[0] ?? "").slice(0, 2).join("");
export const digits = (s: string): string => s.replace(/\D/g, "");

// ---------- reading what the browser sent ----------
export type In = Record<string, unknown>;
export function str(i: In, k: string, max = 400): string { const v = i[k]; return typeof v === "string" ? v.trim().slice(0, max) : ""; }
export function need(i: In, k: string, say: string, min = 1): string { const v = str(i, k); return v.length >= min ? v : no(say); }
export function int(i: In, k: string, say = "Something is missing. Try again."): number { const v = i[k]; return typeof v === "number" && Number.isSafeInteger(v) ? v : no(say); }
export function opt(i: In, k: string): number | null { const v = i[k]; return typeof v === "number" && Number.isSafeInteger(v) ? v : null; }
export const yes = (i: In, k: string): boolean => i[k] === true;
export function date(i: In, k: string, say = "Choose a date."): string { const v = i[k]; return isDate(v) ? v : no(say); }
export function pick<T extends string>(i: In, k: string, from: readonly T[], say: string): T { const v = i[k]; return from.includes(v as T) ? (v as T) : no(say); }
export function strs(i: In, k: string): string[] { const v = i[k]; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 40) : []; }
export const list = <T>(s: Val | undefined): T[] => (typeof s === "string" ? (JSON.parse(s) as T[]) : []);
