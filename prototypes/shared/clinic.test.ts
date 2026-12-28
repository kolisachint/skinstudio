import { expect, test } from "bun:test";
import { makeSeed, USERS } from "./seed";
import { addDays, inr, TODAY, weekday } from "./format";
import * as c from "./clinic";
import type { Clinic } from "./types";

const [owner, doctor, tenant, reception] = ["an", "ro", "me", "ka"].map((id) => USERS.find((u) => u.id === id)!) as [c.Who, c.Who, c.Who, c.Who];
const ok = (r: c.Result): Clinic => { if (!r.ok) throw new Error(r.say); return r.s; };
const fine: c.Outcome = { skin: "none", action: "", note: "" };
const blank: c.Outcome = { skin: null, action: "", note: "" };
const item = (s: Clinic, id: string) => s.items.find((i) => i.id === id)!;
const pack = (s: Clinic, id: string) => s.packs.find((k) => k.id === id)!;
/** Neha is in the laser room with Dr. Rohan. */
const nehaIn = () => ok(c.step(ok(c.finish(makeSeed(), "t7", doctor, fine)), "t9", doctor));

test("money uses Indian grouping", () => { expect(inr(12_345_600)).toBe("₹1,23,456"); expect(inr(12_345_650)).toBe("₹1,23,456.50"); });
test("the demo day is possible: no double bookings, nobody works on a day off or outside their field", () => {
  const s = makeSeed();
  expect(s.patients).toHaveLength(25);
  const live = s.appts.filter((a) => a.status !== "cancelled" && a.status !== "noshow");
  for (const a of live) {
    const doc = c.DOCTORS.find((x) => x.id === a.doctor)!;
    expect(doc.does.includes(a.service) && !doc.off.includes(weekday(a.date)), a.id).toBe(true);
    expect(c.tenantPatient(c.patient(s, a.patient)) === (a.doctor === c.TENANT), a.id).toBe(true);
    for (const b of live) if (a.id < b.id && a.date === b.date && a.start < b.start + b.mins && b.start < a.start + a.mins) {
      expect(a.doctor === b.doctor || a.room === b.room || a.patient === b.patient || (a.machine !== undefined && a.machine === b.machine), `${a.id} ${b.id}`).toBe(false);
    }
  }
  expect(s.invoices.some((i) => c.tenantPatient(c.patient(s, i.patient)))).toBe(false);
});

// ---------- the acceptance checks of the spec that the prototypes cover ----------
test("1. ₹18,000 package with ₹10,000 paid owes ₹8,000, and one session leaves 5", () => {
  expect(inr(c.dueOf(makeSeed(), "p8"))).toBe("₹8,000");
  const s = ok(c.finish(nehaIn(), "t9", doctor, fine));
  expect(c.left(pack(s, "k1"))).toBe(5);
});
test("2. finishing twice deducts once", () => {
  const s = ok(c.finish(nehaIn(), "t9", doctor, fine));
  expect(c.finish(s, "t9", doctor, fine).ok).toBe(false);
  expect(c.left(pack(s, "k1"))).toBe(5);
});
test("3. earliest valid batch first; expired stock is blocked", () => {
  const s = ok(c.sell(makeSeed(), "thuja", 8, "p7", reception));
  expect(item(s, "thuja").batches.find((b) => b.no === "TH-020")!.qty).toBe(3);
  expect(item(s, "thuja").batches.find((b) => b.no === "TH-027")!.qty).toBe(0);
  expect(c.sell(s, "thuja", 1, "p7", reception).ok).toBe(false);
  expect(item(ok(c.sell(makeSeed(), "graph", 6, "p3", reception)), "graph").batches.map((b) => b.qty)).toEqual([0, 13]);
});
test("4. no overlap for doctor, room or machine", () => {
  const s = makeSeed(), date = TODAY;
  expect(c.clash(s, { patient: "p1", service: "consult", doctor: "an", date, start: 780 })).toContain("Dr. Ananya is with Imran");
  const half = ok(c.book(s, { patient: "p1", service: "consult", doctor: "an", date, start: 800 }, owner));
  expect(c.clash(half, { patient: "p2", service: "consult", doctor: "ro", date, start: 810 })).toContain("Dr. Rohan");
  const day = addDays(TODAY, 1);
  const one = ok(c.book({ ...s, appts: [] }, { patient: "p1", service: "consult", doctor: "an", date: day, start: 630 }, owner));
  expect(c.clash(one, { patient: "p2", service: "consult", doctor: "ro", date: day, start: 630 })).toContain("consult room");
  const laser = { ...one, appts: [{ ...one.appts[0]!, service: "lhr", machine: "diode", room: "r4", mins: 45 }] };
  expect(c.clash(laser, { patient: "p2", service: "lhr", doctor: "ro", date: day, start: 645 })).toContain("Diode laser");
  const free = c.freeTimes(s, { patient: "p1", service: "consult", doctor: "an", date });
  expect(free.length).toBeGreaterThan(0);
  for (const t of free) { const n = ok(c.book(s, { patient: "p1", service: "consult", doctor: "an", date, start: t }, owner)); expect(c.book(n, { patient: "p2", service: "consult", doctor: "an", date, start: t }, owner).ok).toBe(false); }
});
test("5a. reception receives no clinical data, even in the raw records", () => {
  const v = c.viewFor(makeSeed(), reception);
  expect(v.rx).toEqual([]); expect(v.log).toEqual([]); expect(v.stock).toEqual([]);
  expect(v.appts.every((a) => a.note === undefined && a.by === undefined)).toBe(true);
  expect(v.patients.every((p) => p.allergies.length === 0 && p.concern === "" && p.consents.length === 0)).toBe(true);
  expect(v.items.some((i) => i.kind === "Consumable")).toBe(false);
  expect(JSON.stringify(v)).not.toContain("Itching");
});
test("5b. a tenant doctor receives only their own patients, visits and prescriptions, and no clinic money", () => {
  const s = makeSeed(), v = c.viewFor(s, tenant);
  expect(v.patients.map((p) => p.id).sort()).toEqual(["p19", "p24", "p25"]);
  expect(v.appts.every((a) => a.doctor === "me")).toBe(true);
  expect(v.rx.every((x) => x.doctor === "me")).toBe(true);
  expect([v.invoices, v.packs, v.log, v.stock].flat()).toEqual([]);
  expect(v.items.every((i) => i.paise === 0)).toBe(true);
  expect(JSON.stringify(v)).not.toContain("Sneha");
});
test("5c. calling a rule directly does not get round the limits, and the refusal names nobody", () => {
  const s = makeSeed();
  for (const r of [c.step(s, "t8", tenant), c.finish(s, "t6", tenant, fine), c.move(s, "t11", { date: TODAY, start: 780 }, tenant), c.close(s, "t11", "cancelled", tenant)]) expect(r).toEqual({ ok: false, say: "That visit was not found." });
  expect(c.prescribe(s, "p6", ["spf"], "", TODAY, tenant).ok).toBe(false);
  expect(c.book(s, { patient: "p6", service: "consult", doctor: "me", date: TODAY, start: 780 }, tenant).ok).toBe(false);
  expect(c.tick(s, "f1", tenant).ok).toBe(false);
  expect(c.step(s, "t16", doctor)).toEqual({ ok: false, say: "That visit was not found." });
});
test("5d. clinic doctors do not receive the tenant's patients, and the owner does not receive their notes", () => {
  const s = makeSeed(), d = c.viewFor(s, doctor), o = c.viewFor(s, owner);
  expect(d.patients.some(c.tenantPatient) || d.appts.some((a) => a.doctor === "me")).toBe(false);
  expect(d.invoices).toEqual([]);
  expect(o.rx.some((x) => x.doctor === "me")).toBe(false);
  expect(o.appts.filter((a) => a.doctor === "me").every((a) => a.note === undefined)).toBe(true);
  expect(c.prescribe(s, "p24", ["spf"], "", TODAY, owner).ok).toBe(false);
});
test("6. a cancelled bill keeps its number and is logged; only the owner can", () => {
  const s = makeSeed(), id = s.invoices.find((i) => i.patient === "p3" && i.date === TODAY)!.id;
  expect(c.cancelInvoice(s, id, "Entered twice", reception).ok).toBe(false);
  const n = ok(c.cancelInvoice(s, id, "Entered twice", owner));
  expect(n.invoices.find((i) => i.id === id)!.cancelled).toBe("Entered twice");
  expect(n.log[0]!).toMatchObject({ who: "an", patient: "p3" });
  expect(n.log[0]!.what).toContain(id);
  expect(ok(c.sell(n, "spf", 1, "p1", owner)).invoices.at(-1)!.id).not.toBe(id);
});

// ---------- found in the review ----------
test("reception cannot start, finish, prescribe, record consent or write off stock", () => {
  const s = makeSeed();
  expect(c.step(ok(c.finish(s, "t6", owner, blank)), "t8", reception).ok).toBe(false);
  expect(c.finish(s, "t6", reception, fine).ok).toBe(false);
  expect(c.prescribe(s, "p3", ["graph"], "", addDays(TODAY, 7), reception).ok).toBe(false);
  expect(c.agree(s, "t10", true, reception).ok).toBe(false);
  expect(c.bin(s, "thuja", "TH-020", reception).ok).toBe(false);
  expect(c.bin(s, "thuja", "TH-020", owner).ok).toBe(true);
});
test("one clinic doctor can read but not finish another doctor's visit; the owner can, in their own name", () => {
  const s = makeSeed();
  expect(c.finish(s, "t6", doctor, fine)).toEqual({ ok: false, say: "Only Dr. Ananya can finish this visit." });
  const n = ok(c.finish(s, "t7", owner, fine));
  expect(c.appt(n, "t7")!.by).toBe("an");
  expect(n.log[0]!).toMatchObject({ who: "an" });
  expect(n.log[0]!.what).toContain("for Dr. Rohan");
});
test("nothing is written in the record that the doctor did not say", () => {
  const s = makeSeed();
  expect(c.finish(s, "t7", doctor, blank).ok).toBe(false);
  expect(c.finish(s, "t7", doctor, { skin: "other", action: "", note: "" }).ok).toBe(false);
  expect(c.appt(ok(c.finish(s, "t7", doctor, { skin: "other", action: "Small blister. Cooled it.", note: "" })), "t7")!.note).toBe("Other reaction: Small blister. Cooled it.");
  expect(c.appt(ok(c.finish(s, "t6", owner, blank)), "t6")!.note).toBeUndefined();
  expect(JSON.stringify(s)).not.toContain("Tolerated well");
});
test("a treatment cannot start without a signed consent", () => {
  let s = ok(c.step(ok(c.finish(makeSeed(), "t7", doctor, fine)), "t10", reception));
  expect(c.nextStep(s, c.appt(s, "t10")!, doctor)).toEqual({ word: "Get consent", ask: "consent" });
  expect(c.step(s, "t10", doctor).ok).toBe(false);
  expect(c.agree(s, "t10", false, doctor).ok).toBe(false);
  s = ok(c.agree(s, "t10", true, doctor));
  expect(c.step(s, "t10", doctor).ok).toBe(true);
});
test("each prescription carries the name and registration of the doctor who wrote it", () => {
  const s = ok(c.prescribe(makeSeed(), "p8", ["spf"], "", TODAY, doctor));
  expect(s.rx[0]!.doctor).toBe("ro");
  expect(c.story(s, "p8", doctor).find((m) => m.kind === "rx")!.detail).toContain("Dr. Rohan Kulkarni, MD Dermatology, Reg. no. DEMO-M-202");
});
test("a doctor prescribes only in the system they are registered in, and a warning must be checked", () => {
  const s = makeSeed();
  expect(c.prescribe(s, "p8", ["natrum"], "", TODAY, doctor).ok).toBe(false);
  expect(c.prescribe(s, "p7", ["graph"], "", TODAY, owner).ok).toBe(false);
  expect(c.prescribe(s, "p7", ["graph"], "", TODAY, owner, true).ok).toBe(true);
});
test("doctors are booked only for the treatments they may do, on the days they work", () => {
  const s = makeSeed();
  expect(c.clash(s, { patient: "p1", service: "hifut", doctor: "an", date: TODAY, start: 900 })).toBe("Dr. Ananya does not do HIFU.");
  expect(c.clash(s, { patient: "p1", service: "prp", doctor: "ro", date: "2026-12-31", start: 900 })).toBe("Dr. Rohan is off on Thursday.");
  expect(c.clash(s, { patient: "p1", service: "consult", doctor: "an", date: "2027-01-03", start: 900 })).toBe("The clinic is closed on Sunday.");
});
test("medicine goes only to patients with a prescription, and reception is not told the allergy", () => {
  const s = makeSeed();
  expect(c.sell(s, "thuja", 1, "p1", owner).ok).toBe(false);
  expect(c.sell(s, "spf", 1, "", reception).ok).toBe(false);
  const say = c.saleWarning(s, "moist", "p3", reception)!;
  expect(say).toBe("Ask the doctor before you sell this to Sunita Gaikwad.");
  expect(c.sell(s, "moist", 1, "p3", reception).ok).toBe(false);
  expect(c.saleWarning(s, "moist", "p3", owner)).toContain("fragrance");
});
test("the last package session cannot be promised twice, and a used-up package makes a bill", () => {
  const s = makeSeed(), day = addDays(TODAY, 1);
  expect(c.spare(s, pack(s, "k3"))).toBe(0); // one left, and today's visit holds it
  const n = ok(c.book(s, { patient: "p12", service: "hydraf", doctor: "ro", date: day, start: 1080 }, reception));
  expect(n.appts.at(-1)!.pack).toBeUndefined();
  const gone = { ...nehaIn() }; gone.packs = gone.packs.map((k) => (k.id === "k1" ? { ...k, expiry: addDays(TODAY, -1) } : k));
  const f = ok(c.finish(gone, "t9", doctor, fine));
  expect(c.left(pack(f, "k1"))).toBe(6);
  expect(f.invoices.at(-1)!.patient).toBe("p8");
});
test("a no-show needs a start time that has passed, and a moved visit is no longer waiting", () => {
  const s = makeSeed();
  expect(c.close(s, "t11", "noshow", reception).ok).toBe(false);
  expect(c.close(s, "t5", "noshow", reception).ok).toBe(true);
  expect(c.close(s, "t9", "noshow", reception).ok).toBe(false); // she is in the waiting room
  const day = addDays(TODAY, 1), w = { patient: "p8", service: "lhr", doctor: "ro", room: "r2", date: day };
  const n = ok(c.move(s, "t9", { date: day, start: c.freeTimes(s, w, "t9")[0]! }, reception));
  expect(c.appt(n, "t9")!.status).toBe("booked");
  expect(c.step(n, "t9", reception).ok).toBe(false);
});
test("a tenant's visit makes no clinic bill", () => {
  const s = makeSeed(), n = ok(c.finish(s, "t15", tenant, blank));
  expect(n.invoices).toHaveLength(s.invoices.length);
});
test("only everyday steps can be undone, and the record keeps the step and the undo", () => {
  const s = makeSeed(), bill = s.invoices.find((i) => c.due(i) > 0)!;
  const can = (r: c.Result) => r.ok && r.undo;
  expect([c.step(s, "t5", reception), c.close(s, "t5", "noshow", reception), c.tick(s, "f1", reception)].every(can)).toBe(true);
  expect([c.finish(s, "t6", owner, blank), c.pay(s, bill.id, 100, "Cash", reception), c.sell(s, "spf", 1, "p1", reception), c.bin(s, "thuja", "TH-020", owner), c.prescribe(s, "p8", ["spf"], "", TODAY, owner), c.cancelInvoice(s, s.invoices.find((i) => c.paid(i) === 0)!.id, "Twice", owner)].some(can)).toBe(false);
  const n = c.takeBack(ok(c.step(s, "t5", reception)), s, "Ritika Menon is checked in", reception);
  expect(c.appt(n, "t5")!.status).toBe("booked");
  expect(n.log.slice(0, 2).map((l) => l.what)).toEqual(["Undid: Ritika Menon is checked in", "Checked in Ritika Menon"]);
});
test("opening a file is recorded once, by name", () => {
  const s = c.opened(c.opened(makeSeed(), "p8", reception), "p8", reception);
  expect(s.log.filter((l) => l.who === "ka" && l.patient === "p8")).toHaveLength(1);
  expect(c.opened(s, "p8", tenant)).toBe(s);
});
test("a new patient needs an age, a gender, the privacy notice, and a guardian's consent under 18", () => {
  const f: c.NewPatient = { name: "Ira Test", mobile: "0000012345", age: "", gender: "F", guardian: "", agreed: false, notice: true, offers: false };
  expect(c.missing(f)).toContain("age");
  expect(c.missing({ ...f, age: "30" })).toBeNull();
  expect(c.missing({ ...f, age: "30", notice: false })).toContain("privacy");
  expect(c.missing({ ...f, age: "15" })).toContain("guardian's name");
  expect(c.missing({ ...f, age: "15", guardian: "Asha Test" })).toContain("must agree");
  const r = c.addPatient(makeSeed(), { ...f, age: "15", guardian: "Asha Test", agreed: true }, reception);
  expect(r.ok && r.s.patients.at(-1)).toMatchObject({ age: 15, guardian: "Asha Test, consent given", offers: false, consents: [] });
});

test("a screen left open on a hidden patient shows no name and does not break", () => { expect(c.patient(c.viewFor(makeSeed(), tenant), "p8").name).toBe("Not shown"); });
test("a payment cannot be more than what is due", () => { const s = makeSeed(), i = s.invoices.find((x) => c.due(x) === 60_000)!; expect(c.pay(s, i.id, 60_100, "UPI", owner).ok).toBe(false); expect(c.pay(s, i.id, 60_000, "UPI", reception).ok).toBe(true); expect(c.pay(s, i.id, 60_000, "UPI", doctor).ok).toBe(false); });
test("searching neha finds Neha before Sneha", () => { expect(c.search(makeSeed(), "neha").map((p) => p.name)).toEqual(["Neha Jadhav", "Sneha Bhosale"]); });
test("each person's list starts with their own next step", () => {
  const first = (u: c.Who, s = makeSeed()) => { const t = c.turns(c.viewFor(s, u), u)[0]!; return t.kind === "visit" ? t.appt.id : t.invoice.patient; };
  expect(first(doctor)).toBe("t7");
  expect(first(tenant)).toBe("t15");
  expect(first(owner)).toBe("t6");
  expect(first(owner, ok(c.finish(makeSeed(), "t6", owner, blank)))).toBe("t8");
  expect(["p3", "p4"]).toContain(first(reception));
});
