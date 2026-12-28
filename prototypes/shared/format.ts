const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const exact = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Paise to rupees with Indian digit grouping: 12345600 gives ₹1,23,456. */
export function inr(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const p = Math.abs(paise);
  return `${sign}₹${p % 100 === 0 ? whole.format(p / 100) : exact.format(p / 100)}`;
}

/** The demo clinic runs on a fixed clock so every visitor sees the same busy morning. */
export const TODAY = "2026-12-29";
export const NOW = 11 * 60 + 40;

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysFrom(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
export function dmy(iso: string): string {
  const [y = "", m = "", d = ""] = iso.split("-");
  return `${d}-${m}-${y}`;
}
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export function weekday(iso: string): string {
  return DAYS[new Date(`${iso}T00:00:00Z`).getUTCDay()] ?? "";
}
export function dayLabel(iso: string): string {
  const n = daysFrom(TODAY, iso);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  return weekday(iso);
}
export function clock(min: number): string {
  const h = Math.floor(min / 60);
  const m = String(min % 60).padStart(2, "0");
  return `${h % 12 === 0 ? 12 : h % 12}:${m} ${h < 12 ? "AM" : "PM"}`;
}
/** "today at 4:00 PM" or "30-12-2026 at 4:00 PM", for messages. */
export function when(iso: string, min: number): string {
  return `${iso === TODAY ? "today" : dmy(iso)} at ${clock(min)}`;
}
export function initials(name: string): string {
  return name.split(" ").map((w) => w[0] ?? "").slice(0, 2).join("");
}
export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}
