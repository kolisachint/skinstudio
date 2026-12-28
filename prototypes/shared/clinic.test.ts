import { expect, test } from "bun:test";
import { makeSeed } from "./seed";
import { addDays, inr, TODAY } from "./format";
import * as c from "./clinic";
import type { Clinic } from "./types";

const ok = (r: c.Result): Clinic => { if (!r.ok) throw new Error(r.say); return r.s; };

test("money uses Indian grouping", () => { expect(inr(12_345_600)).toBe("₹1,23,456"); expect(inr(12_345_650)).toBe("₹1,23,456.50"); });
test("the seed has no double bookings and 25 patients", () => {
  const s = makeSeed();
  expect(s.patients).toHaveLength(25);
  const live = s.appts.filter((a) => a.status !== "cancelled" && a.status !== "noshow");
  for (const a of live) for (const b of live) if (a.id < b.id && a.date === b.date && a.start < b.start + b.mins && b.start < a.start + a.mins) {
    expect(a.doctor === b.doctor || a.room === b.room || a.patient === b.patient || (a.machine !== undefined && a.machine === b.machine), `${a.id} ${b.id}`).toBe(false);
  }
});
test("1. ₹18,000 package with ₹10,000 paid owes ₹8,000, and one session leaves 5", () => {
  let s = makeSeed();
  expect(inr(c.dueOf(s, "p8"))).toBe("₹8,000");
  s = ok(c.step(s, "t6", "owner"));
  s = ok(c.step(s, "t8", "owner"));   // Farhan in
  s = ok(c.step(s, "t8", "owner"));   // Farhan done
  s = ok(c.step(s, "t9", "owner"));
  s = ok(c.step(s, "t9", "owner"));
  expect(c.left(s.packs.find((k) => k.id === "k1")!)).toBe(5);
  expect(c.finish(s, "t9", "owner").ok).toBe(false); // 2. twice deducts once
  expect(c.left(s.packs.find((k) => k.id === "k1")!)).toBe(5);
});
test("a room or doctor cannot hold two people", () => { const r = c.step(makeSeed(), "t8", "owner"); expect(r.ok).toBe(false); expect(r.say).toContain("Sneha Bhosale"); });
test("3. earliest valid batch first; expired stock is blocked", () => {
  let s = ok(c.sell(makeSeed(), "thuja", 8, "p1", "owner"));
  const t = s.items.find((i) => i.id === "thuja")!;
  expect(t.batches.find((b) => b.no === "TH-020")!.qty).toBe(3);
  expect(t.batches.find((b) => b.no === "TH-027")!.qty).toBe(0);
  expect(c.sell(s, "thuja", 1, "p1", "owner").ok).toBe(false);
  s = ok(c.sell(makeSeed(), "graph", 6, "p1", "owner"));
  expect(s.items.find((i) => i.id === "graph")!.batches.map((b) => b.qty)).toEqual([0, 13]);
});
test("4. no overlap for doctor, room or machine", () => {
  const s = makeSeed(), date = TODAY;
  expect(c.clash(s, { patient: "p1", service: "consult", doctor: "an", date, start: 780 })).toContain("Dr. Ananya");
  const half = ok(c.book(s, { patient: "p1", service: "consult", doctor: "an", date, start: 810 }, "owner"));
  expect(c.clash(half, { patient: "p2", service: "consult", doctor: "ro", date, start: 810 })).toContain("consult room");
  const yag = { ...s, appts: s.appts.map((a) => (a.id === "t12" ? { ...a, room: "r4", start: 915 } : a)) };
  expect(c.clash(yag, { patient: "p2", service: "lhr", doctor: "an", date, start: 960 + 30 })).toBeNull();
  expect(c.clash({ ...yag, appts: yag.appts.map((a) => (a.id === "t12" ? { ...a, start: 1000 } : a)) }, { patient: "p2", service: "lhr", doctor: "an", date, start: 990 })).toContain("Diode laser");
  expect(c.clash(s, { patient: "p1", service: "lhr", doctor: "ro", date, start: 1140 })).toContain("works");
  const free = c.freeTimes(s, { patient: "p1", service: "consult", doctor: "an", date });
  expect(free.length).toBeGreaterThan(0);
  for (const t of free) { const n = ok(c.book(s, { patient: "p1", service: "consult", doctor: "an", date, start: t }, "owner")); expect(c.book(n, { patient: "p2", service: "consult", doctor: "an", date, start: t }, "owner").ok).toBe(false); }
});
test("5. reception sees no clinical notes, a doctor sees no money", () => {
  const s = makeSeed();
  const desk = c.story(s, "p3", "reception");
  expect(desk.some((m) => m.kind === "rx" || m.detail.includes("Tolerated"))).toBe(false);
  expect(c.story(s, "p3", "doctor").some((m) => m.kind === "bill")).toBe(false);
  expect(c.prescribe(s, "p3", ["graph"], "", addDays(TODAY, 7), "reception").ok).toBe(false);
});
test("6. a cancelled bill keeps its number and is logged; only the owner can", () => {
  const s = makeSeed(), id = s.invoices.find((i) => i.patient === "p3" && i.date === TODAY)!.id;
  expect(c.cancelInvoice(s, id, "Entered twice", "reception").ok).toBe(false);
  const n = ok(c.cancelInvoice(s, id, "Entered twice", "owner"));
  expect(n.invoices.find((i) => i.id === id)!.cancelled).toBe("Entered twice");
  expect(n.log[0]!.what).toContain(id);
  expect(ok(c.sell(n, "spf", 1, "p1", "owner")).invoices.at(-1)!.id).not.toBe(id);
});
test("a payment cannot be more than what is due", () => { const s = makeSeed(), i = s.invoices.find((x) => c.due(x) === 60_000)!; expect(c.pay(s, i.id, 60_100, "UPI", "owner").ok).toBe(false); expect(c.pay(s, i.id, 60_000, "UPI", "owner").ok).toBe(true); });
test("searching neha finds Neha before Sneha", () => { expect(c.search(makeSeed(), "neha").map((p) => p.name)).toEqual(["Neha Jadhav", "Sneha Bhosale"]); });
test("the next person is one who can really start", () => { const t = c.turns(ok(c.step(ok(c.step(makeSeed(), "t6", "owner")), "t8", "owner")), "owner")[0]!; expect(t.kind === "visit" && t.appt.status).toBe("inroom"); });
test("allergy warning", () => { const s = makeSeed(); expect(c.warnings(c.patient(s, "p7"), s.items.filter((i) => i.id === "graph"))).toHaveLength(1); });
