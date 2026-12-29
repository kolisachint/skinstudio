import { afterEach, beforeEach, expect, test } from "bun:test";
import { acts, gets } from "../src/core/api";
import { rights } from "../src/core/access";
import { DEMO_CODE, DEMO_LINKS } from "../src/core/seed";
import { clinic, type Person, type Role } from "./help";

// How a visit passes from one person to the next, through real logins. docs/WORKFLOWS.md has the scenarios.

let c: Awaited<ReturnType<typeof clinic>>, desk: Person, doctor: Person, owner: Person, tenant: Person, staff: Person;
const ROLES: Role[] = ["owner", "doctor", "reception", "staff", "tenant"], DAY = "2026-12-29", TUE = "2027-01-05", SIGN = "M8 60 L30 10 L40 90 L62 44", OK = { area: "Face", skin: "No reaction" };
const all = async () => { [owner, doctor, desk, staff, tenant] = await Promise.all(ROLES.map((r) => c.signIn(r))) as [Person, Person, Person, Person, Person]; };
beforeEach(async () => { c = await clinic(); await all(); });
afterEach(() => c.stop());
const web = async (what: string, body: object) => { const r = await c.nobody.raw(`/api/web/${what}`, { body: JSON.stringify(body) }), v = await r.json() as Record<string, unknown>; return { code: r.status, v, say: String(v["say"] ?? v["error"] ?? "") }; };
const of = async (patient: number, who = desk, date = DAY) => { const v = (await who.get("day", { date })).visits.find((x) => x.patient === patient); if (!v) throw new Error(`No visit of ${patient}`); return v; };
const rows = async (sql: string, ...p: (string | number)[]) => await c.app.db.all(sql, ...p);
const calls = async (patient: number, kind = "") => (await rows("select kind, ref, why, date, done from follows where patient = ? and done is null order by id", patient)).filter((x) => !kind || x["kind"] === kind);
const asks = async (kind: string) => await rows("select kind, by, to_user, to_role, say, patient, appt from asks where kind = ? order by id", kind);
/** The free moment of a doctor who has nobody in the room. */
const free = async () => { const v = (await owner.get("day")).visits.filter((x) => x.status === "inroom" && x.doctor !== 3); for (const x of v) await owner.do("visit.finish", { id: x.id, ...OK }); };

test("the whole visit: website, reception, doctor, treatment, desk, next visit and the call after it", async () => {
  await free(); await desk.do("visit.close", { id: (await of(9)).id, as: "cancelled", why: "Has a cold" }); // room for one more today
  expect((await web("request", { service: 5, date: TUE, part: "Morning", name: "Mira Demo", mobile: "00000 00901" })).code).toBe(200);
  const l = (await desk.get("leads")).list.find((x) => x.name === "Mira Demo");
  expect(l).toMatchObject({ service: 5, day: TUE, part: "Morning", tries: 0, known: null, interest: "Hydrafacial" });
  // Reception confirms a consultation for later today, all in one step.
  const made = await desk.do("lead.confirm", { id: l?.id, age: 29, gender: "F", notice: true, service: 1, doctor: 2, date: DAY, start: 1080 });
  expect(made.send).toEqual({ patient: made.id, appt: made.appt });
  expect((await desk.get("leads")).list.find((x) => x.name === "Mira Demo")).toMatchObject({ status: "converted", patient: made.id, known: { id: made.id } });
  await desk.do("visit.arrive", { id: made.appt });
  // The first-visit check, and an empty list means none.
  expect(await doctor.get("visit", { id: made.appt })).toMatchObject({ firstVisit: true, asked: null });
  expect((await doctor.refused("do", "patient.asked", { id: made.id })).say).toBe("Choose the allergies, or none.");
  await doctor.do("patient.asked", { id: made.id, allergies: ["Latex"], history: "Asthma as a child" });
  expect((await doctor.get("visit", { id: made.appt })).asked).toEqual({ at: "2026-12-29T11:40", by: "Dr. Rohan" });
  expect((await desk.get("visit", { id: made.appt }))).toMatchObject({ firstVisit: false, asked: null });
  await doctor.do("visit.start", { id: made.appt });
  // The doctor plans a treatment for today, prescribes a cream, and finishes.
  await doctor.do("plan.set", { appt: made.appt, service: 5, sessions: 3, date: TUE });
  const plan = await doctor.do("plan.set", { appt: made.appt, service: 5, sessions: 4, today: true });
  // The file shows the open plan and the allergy words to those who write in it. Reception gets neither.
  const file = await doctor.get("patient", { id: made.id }), front = await desk.get("patient", { id: made.id });
  expect(file.plans).toMatchObject([{ id: plan.id, what: "Hydrafacial", sessions: 4 }]); expect(file.allergens).toContain("Latex");
  expect([front.plans, front.allergens]).toEqual([[], undefined]);
  const cream = { type: "product", item: 8, name: "Sunscreen SPF 50", dose: "Every morning" }, rx = await doctor.do("rx.make", { patient: made.id, lines: [cream], complaint: "SECRET complaint", diagnosis: "SECRET diagnosis", notes: "SECRET notes", advice: "Stay out of the sun." });
  await doctor.do("visit.finish", { id: made.appt, note: "SECRET visit note" });
  // The desk: print, sell, take the money, book. None of the medical words.
  const d = await desk.get("desk", { appt: made.appt });
  expect(d).toMatchObject({ rx: [{ id: rx.id, doctor: "Dr. Rohan", version: 1 }], sell: [{ item: 8, name: "Sunscreen SPF 50", medicine: false }], due: 80_000, refused: false, tenant: false, phone: "00000 00901", plan: { id: plan.id, what: "Hydrafacial", sessions: 4, today: true, date: DAY } });
  const paper = await desk.get("desk.rx", { id: rx.id }), text = JSON.stringify([d, paper, await desk.get("day"), await desk.get("calls"), await desk.get("patient", { id: made.id })]);
  expect(paper).toMatchObject({ name: "Mira Demo", age: 29, gender: "F", date: DAY, advice: "Stay out of the sun.", version: 1, signed: "Dr. Rohan Kulkarni, MD Dermatology, Reg. no. SAMPLE-0002" });
  expect(text).not.toMatch(/SECRET|Latex|Asthma|diagnosis|complaint|checked/);
  expect((await rows("select count(*) n from nexts where patient = ? and status = 'open'", made.id))[0]?.["n"]).toBe(1);
  await desk.do("bill.make", { patient: made.id, lines: [{ kind: "product", ref: 8, qty: 1 }] });
  await desk.do("bill.pay", { id: d.invoice, paise: 50_000, mode: "UPI" });
  expect(await desk.get("desk", { appt: made.appt })).toMatchObject({ sell: [], due: 30_000 });
  // The planned treatment follows today. The plan is booked, and undo opens it again.
  const walk = await desk.do("visit.walkin", { patient: made.id, service: 5, plan: plan.id });
  expect((await desk.get("desk", { appt: made.appt })).plan).toBeNull();
  await desk.do("undo", { id: walk.undo });
  expect((await desk.get("desk", { appt: made.appt })).plan?.id).toBe(plan.id);
  expect((await desk.refused("do", "visit.walkin", { patient: made.id, service: 3, plan: plan.id })).say).toBe("The doctor planned Hydrafacial.");
  const go = await desk.do("visit.walkin", { patient: made.id, service: 5, plan: plan.id });
  // The desk is done, with money open. This can be taken back.
  const away = await desk.do("visit.away", { id: made.appt });
  expect(away.say).toBe("Mira Demo can go home. ₹950 is still open"); // the visit and the cream
  expect([(await desk.refused("do", "visit.away", { id: made.appt })).code, (await desk.get("visit", { id: made.appt })).away]).toEqual([400, true]);
  await desk.do("undo", { id: away.undo });
  expect((await desk.get("visit", { id: made.appt })).away).toBe(false);
  // The treatment: consent, staff log it, the doctor sees that it is ready.
  await doctor.do("consent.sign", { patient: made.id, kind: "treatment", service: 5, signer: "Mira Demo", signature: SIGN });
  await staff.do("visit.start", { id: go.id });
  expect(await staff.get("visit", { id: go.id })).toMatchObject({ ready: false, prep: [{ name: "Hydrafacial tip", qty: 1 }] });
  await staff.do("session.log", { id: go.id, ...OK });
  expect(await doctor.get("visit", { id: go.id })).toMatchObject({ ready: true, next: { ask: "finish" } });
  await doctor.do("visit.finish", { id: go.id, ...OK, next: "2027-01-26" });
  // The next date became a plan. Reception books it and sends the details.
  const next = (await desk.get("desk", { appt: go.id })).plan;
  expect(next).toMatchObject({ what: "Hydrafacial", sessions: 3, doctor: 2, date: "2027-01-26", today: false });
  const booked = await desk.do("visit.book", { patient: made.id, service: 5, doctor: 2, date: "2027-01-26", start: 660, plan: next?.id });
  expect(booked.send).toEqual({ patient: made.id, appt: booked.id });
  expect((await calls(made.id)).filter((x) => x["kind"] !== "due").map((x) => [x["kind"], x["date"]])).toEqual([["care", TUE], ["care", "2027-01-28"]]);
  c.wait(7 * 24 * 60); await all();
  const f = (await desk.get("calls")).find((x) => x.patient === made.id && x.kind === "care");
  expect(f).toMatchObject({ kind: "care", todo: "none", mobile: "00000 00901" });
  // A problem reaches the doctor in words, and undo takes the request back too.
  expect((await desk.refused("do", "call.done", { id: f?.id, result: "problem" })).say).toBe("Write what the problem is.");
  const done = await desk.do("call.done", { id: f?.id, result: "problem", note: "A red patch that itches" });
  expect(await asks("problem")).toEqual([expect.objectContaining({ to_user: 2, by: 4, say: "A red patch that itches", patient: made.id, appt: go.id })]);
  await desk.do("undo", { id: done.undo });
  expect([await asks("problem"), (await desk.get("calls")).some((x) => x.id === f?.id)]).toEqual([[], true]);
  await desk.do("call.done", { id: f?.id, result: "fine", note: "All well" });
  expect(await rows("select result, note from follows where id = ?", f?.id ?? 0)).toEqual([{ result: "fine", note: "All well" }]);
});
test("a request is confirmed as a whole or not at all, and a known person needs no new form", async () => {
  const ira = (await desk.get("leads")).list.find((x) => x.name === "Ira Sawant"), n = async () => (await desk.get("patients")).n, was = await n();
  expect(ira).toMatchObject({ service: 5, day: TUE, part: "Afternoon", source: "Website" });
  const at = { id: ira?.id, age: 31, gender: "F", notice: true, service: 5, doctor: 2, date: TUE };
  // The doctor's break: nothing is booked, nobody is added, and the request stays open.
  expect((await desk.refused("do", "lead.confirm", { ...at, start: 840 })).say).toContain("away then");
  expect((await desk.refused("do", "lead.confirm", { ...at, start: 1080, notice: false })).say).toBe("Give the privacy notice first.");
  expect([await n(), (await desk.get("leads")).list.find((x) => x.id === ira?.id)?.status]).toEqual([was, "new"]);
  const free = (await desk.get("slots", { date: TUE, service: 5, doctor: 2 }))[0]?.times[0];
  const r = await desk.do("lead.confirm", { ...at, start: free });
  expect(await n()).toBe(was + 1);
  expect((await desk.refused("do", "lead.confirm", { ...at, start: free })).say).toBe("This enquiry is closed already.");
  // The same number and name again: no age, no second file.
  await web("request", { service: 1, name: "ira sawant", mobile: "0000000108" });
  const again = (await desk.get("leads")).list.find((x) => x.name === "ira sawant");
  expect(again?.known).toEqual({ id: r.id, name: "Ira Sawant" });
  const slot = (await desk.get("slots", { date: "2027-01-19", service: 1, doctor: 1 }))[0]?.times[0];
  expect((await desk.do("lead.confirm", { id: again?.id, service: 1, doctor: 1, date: "2027-01-19", start: slot })).id).toBe(r.id);
  expect(await n()).toBe(was + 1);
});
test("nobody answers: the enquiry comes back on the next open day, and from the third time the app asks", async () => {
  const id = (await desk.get("leads")).list.find((x) => x.name === "Kavya Rao")?.id, seen = [];
  for (let k = 0; k < 3; k++) { const r = await desk.do("lead.noanswer", { id }); seen.push([r.tries, r.ask]); if (k === 2) await desk.do("undo", { id: r.undo }); }
  expect(seen).toEqual([[1, false], [2, false], [3, true]]);
  expect((await desk.get("leads")).list.find((x) => x.id === id)).toMatchObject({ tries: 2, status: "contacted", next: "2026-12-30" });
  c.wait(4 * 24 * 60); await all(); // Saturday. Sunday is closed.
  expect((await desk.do("lead.noanswer", { id })).say).toBe("No answer from Kavya Rao. It comes back on Monday");
});
test("every new step and read is closed to each role without the right", async () => {
  const mine = ["desk", "desk.rx", "unfinished", "blocked"], steps = ["lead.confirm", "lead.noanswer", "patient.asked", "plan.set", "plan.drop", "visit.away", "visit.coming", "consent.refuse", "doctor.late", "referral.send", "call.done", "visit.close", "block.add"];
  const who = { owner, doctor, reception: desk, staff, tenant };
  for (const [kind, names, from] of [["get", mine, gets], ["do", steps, acts]] as const) for (const name of names) {
    const right = (from as Record<string, { right: string | null }>)[name]?.right;
    expect([name, right]).toEqual([name, expect.any(String)]);
    for (const r of ROLES) if (!rights(r).includes(right as never)) expect([name, r, (await who[r].refused(kind, name, { id: 1, appt: 1, patient: 1 })).code]).toEqual([name, r, 403]);
  }
  expect([rights("doctor").includes("desk"), rights("staff").includes("book"), rights("reception").includes("clinical")]).toEqual([false, false, false]);
});
test("the clinic and the tenant doctor stay apart in every new step", async () => {
  const farhan = await of(7), anjali = await of(19), prasad = await of(24);
  // The tenant doctor finds nothing of the clinic.
  for (const [n, i] of [["plan.set", { appt: farhan.id, service: 1, sessions: 1 }], ["consent.refuse", { appt: farhan.id, why: "No" }], ["patient.asked", { id: 7, allergies: [] }], ["referral.send", { patient: 7, agreed: true }], ["visit.coming", { id: farhan.id, say: "x" }]] as const) expect([n, (await tenant.refused("do", n, i)).code]).toEqual([n, 404]);
  // The clinic's doctor finds nothing of the tenant, and the owner cannot write there.
  for (const [n, i] of [["plan.set", { appt: anjali.id, service: 1, sessions: 1 }], ["patient.asked", { id: 19, allergies: [] }]] as const) expect([n, (await doctor.refused("do", n, i)).code]).toEqual([n, 404]);
  expect((await owner.refused("do", "plan.set", { appt: anjali.id, service: 1, sessions: 1 })).code).toBe(403);
  expect((await owner.refused("do", "patient.asked", { id: 19, allergies: [] })).code).toBe(404);
  expect((await tenant.refused("get", "blocked", { doctor: 1 })).code).toBe(400);
  expect((await tenant.get("unfinished")).length).toBe(0);
  for (const p of [desk, owner]) expect((await p.refused("get", "desk.rx", { id: 5 })).code).toBe(404);
  // One clinic doctor does not plan for another.
  expect((await doctor.refused("do", "plan.set", { appt: farhan.id, service: 1, sessions: 1 })).code).toBe(403);
  // A tenant patient stops at the desk for the next visit only. The clinic's doctor does not see that plan.
  await tenant.do("rx.make", { patient: 19, lines: [{ type: "product", item: 9, name: "Barrier moisturiser", dose: "Daily" }], checked: true, follow: "2027-01-12" });
  await tenant.do("visit.finish", { id: anjali.id, note: "SECRET" });
  const d = await desk.get("desk", { appt: anjali.id });
  expect(d).toMatchObject({ tenant: true, rx: [], sell: [], invoice: null, due: 0, plan: { what: "Consultation", date: "2027-01-12" } });
  await desk.do("visit.book", { patient: 19, service: 1, doctor: 3, date: "2027-01-12", start: 660, plan: d.plan?.id });
  await desk.do("visit.away", { id: anjali.id });
  expect((await calls(19)).length).toBe(0);
  // A problem of a tenant patient goes to the tenant doctor.
  await tenant.do("visit.start", { id: prasad.id }); await tenant.do("visit.finish", { id: prasad.id });
  await desk.do("call.add", { patient: 24, why: "How is it going", date: DAY });
  const call = (await desk.get("calls")).find((x) => x.patient === 24);
  expect((await doctor.get("calls")).some((x) => x.patient === 24)).toBe(false);
  await desk.do("call.done", { id: call?.id, result: "problem", note: "It hurts" });
  expect((await asks("problem"))[0]).toMatchObject({ to_user: 3, patient: 24 });
});
test("the tenant doctor sends a patient with a yes, and reception gets a name and a number", async () => {
  expect((await tenant.refused("do", "referral.send", { patient: 25, say: "Laser" })).say).toContain("Ask Isha Bapat first");
  expect((await owner.refused("do", "referral.send", { patient: 1, agreed: true })).code).toBe(403);
  await tenant.do("referral.send", { patient: 25, say: "Laser hair removal", agreed: true });
  expect((await tenant.refused("do", "referral.send", { patient: 25, agreed: true })).code).toBe(400);
  const l = (await desk.get("leads")).list.find((x) => x.name === "Isha Bapat");
  // The tenant's file is not the clinic's, so the person is new here.
  expect(l).toMatchObject({ source: "Tenant doctor", interest: "Laser hair removal", mobile: "00000 00025", known: null, note: "" });
  const times = (await desk.get("slots", { date: "2027-01-19", service: 3, doctor: 2 }))[0]?.times ?? [];
  const r = await desk.do("lead.confirm", { id: l?.id, age: 39, gender: "F", notice: true, service: 3, doctor: 2, date: "2027-01-19", start: times[0] });
  expect(r.id).toBeGreaterThan(25);
  expect((await desk.get("referrals")).find((x) => x.name === "Isha Bapat")).toMatchObject({ doctor: 3, patient: r.id, visits: 1 });
});
test("late: the patient, the doctor, and the time that each one can expect", async () => {
  const ritika = await of(20), farhan = await of(7);
  expect(ritika).toMatchObject({ lateMins: 55, coming: "", status: "booked" });
  // Dr. Ananya is with Sneha since 11:20. Farhan waits, then comes Ritika.
  const sneha = await of(6), end = (sneha.began ?? 0) + sneha.mins;
  expect([sneha.expected, ritika.expected, farhan.expected]).toEqual([null, end, end]);
  const u = await desk.do("visit.coming", { id: ritika.id, say: "Coming in 10 minutes" });
  expect((await of(20)).coming).toBe("Coming in 10 minutes");
  await desk.do("undo", { id: u.undo }); expect((await of(20)).coming).toBe("");
  await desk.do("visit.coming", { id: ritika.id, say: "x".repeat(90) }); expect((await of(20)).coming.length).toBe(60);
  expect((await desk.refused("do", "visit.coming", { id: farhan.id, say: "Here" })).code).toBe(400);
  await desk.do("visit.arrive", { id: ritika.id });
  expect(await of(20)).toMatchObject({ coming: "", lateMins: 0, expected: end });
  expect((await of(7)).expected).toBe(end + ritika.mins); // Ritika was booked earlier.
  // Dr. Ananya says that she is 60 minutes late.
  expect((await owner.refused("do", "doctor.late", { mins: 300 })).code).toBe(400);
  await owner.do("doctor.late", { mins: 60 });
  expect((await desk.get("day")).late).toEqual({ 1: 60 });
  expect((await of(7)).expected).toBe(Math.max(farhan.start + 60, end + ritika.mins)); expect((await of(10)).expected).toBeGreaterThanOrEqual(840);
  expect((await tenant.get("day")).late).toEqual({});
  await owner.do("doctor.late", { mins: 0 }); expect((await desk.get("day")).late).toEqual({});
  expect((await desk.get("day", { date: TUE })).visits.every((v) => v.expected === null && v.lateMins === 0)).toBe(true);
  // The people list knows whose visit has someone here now.
  const list = (await desk.get("patients")).list; expect([7, 1].map((id) => list.find((x) => x.id === id)?.tone)).toEqual(["coral", ""]);
});
test("a cancelled visit needs a reason, and a missed one gets a call that undo takes away", async () => {
  const deepa = await of(11), ritika = await of(20);
  expect((await desk.refused("do", "visit.close", { id: deepa.id, as: "cancelled" })).say).toBe("Write in a few words why the visit is cancelled.");
  await desk.do("visit.close", { id: deepa.id, as: "cancelled", why: "Has a cold" });
  expect(await of(11)).toMatchObject({ status: "cancelled", why: "Has a cold" });
  const u = await desk.do("visit.close", { id: ritika.id, as: "noshow" });
  expect(await calls(20, "missed")).toEqual([expect.objectContaining({ date: "2026-12-30", ref: String(ritika.id) })]);
  expect((await rows("select count(*) n from invoices where patient = 20 and date = ?", DAY))[0]?.["n"]).toBe(0); // No fee.
  await desk.do("undo", { id: u.undo }); expect([(await of(20)).status, (await calls(20, "missed")).length]).toEqual(["booked", 0]);
  await desk.do("visit.close", { id: ritika.id, as: "noshow" });
  // The next morning the call leads to a booking, and the booking ends the call.
  c.wait(24 * 60); await all();
  expect((await desk.get("calls")).find((x) => x.patient === 20)).toMatchObject({ kind: "missed", todo: "book", appt: ritika.id });
  await desk.do("visit.book", { patient: 20, service: ritika.service, doctor: 1, date: "2027-01-19", start: 600 });
  expect((await calls(20, "missed")).length).toBe(0);
});
test("a patient who does not agree: no bill, no session, and the reason stays with those who read the notes", async () => {
  const neha = await of(8), farhan = await of(7);
  expect((await doctor.refused("do", "consent.refuse", { appt: farhan.id, why: "Afraid" })).code).toBe(403);
  expect((await owner.refused("do", "consent.refuse", { appt: farhan.id, why: "Afraid" })).say).toBe("This visit needs no signed form.");
  expect((await doctor.refused("do", "consent.refuse", { appt: neha.id, why: "" })).code).toBe(400);
  const u = await doctor.do("consent.refuse", { appt: neha.id, why: "SECRET, may be pregnant" });
  expect(await of(8, doctor)).toMatchObject({ status: "cancelled", why: "SECRET, may be pregnant", invoice: null });
  expect(await asks("refused")).toEqual([expect.objectContaining({ to_role: "reception", say: "Did not agree to Laser hair removal", patient: 8, appt: neha.id })]);
  expect(await of(8)).toMatchObject({ why: "Did not agree to the treatment" }); expect((await of(8, staff)).why).toBe("Did not agree to the treatment");
  expect((await desk.get("patient", { id: 8 })).packs[0]?.used).toBe(0);
  const d = await desk.get("desk", { appt: neha.id });
  expect([d.refused, JSON.stringify([d, await desk.get("day"), await desk.get("patient", { id: 8 }), await owner.get("audit", { q: "Neha" })]).includes("SECRET")]).toEqual([true, false]);
  await doctor.do("undo", { id: u.undo }); expect([(await of(8)).status, await asks("refused")]).toEqual(["arrived", []]);
  await doctor.do("consent.refuse", { appt: neha.id, why: "Wants to think" }); await desk.do("visit.away", { id: neha.id });
});
test("another reaction is told once to the doctor and the owner, and reception calls the next day", async () => {
  const vikram = await of(5), odd = { area: "Jaw", skin: "Other reaction", adverse: "SECRET blister" };
  await staff.do("session.log", { id: vikram.id, ...odd }); await staff.do("session.log", { id: vikram.id, ...odd });
  await doctor.do("visit.finish", { id: vikram.id, ...odd });
  const a = await asks("reaction");
  expect(a.map((x) => [x["to_user"], x["to_role"], x["say"]])).toEqual([[2, "", "Other reaction after HIFU"], [null, "owner", "Other reaction after HIFU"]]);
  expect((await calls(5)).filter((x) => x["kind"] !== "due").map((x) => [x["kind"], x["date"]])).toEqual([["reaction", "2026-12-30"], ["care", TUE], ["care", "2027-01-28"]]);
  c.wait(24 * 60); await all(); expect(JSON.stringify(await desk.get("calls"))).not.toContain("SECRET");
});
test("a reaction that staff chose by mistake and the doctor corrects needs no call", async () => {
  const vikram = await of(5);
  await staff.do("session.log", { id: vikram.id, area: "Jaw", skin: "Other reaction", adverse: "Redness" }); await doctor.do("visit.finish", { id: vikram.id, ...OK });
  expect((await calls(5, "reaction")).length).toBe(0);
});
test("a follow-up date makes a plan and a call, a correction replaces both, and reception hears of the new version", async () => {
  const cream = { type: "product", item: 8, name: "Sunscreen SPF 50", dose: "Daily" }, sneha = await of(6), at = { patient: 6, lines: [cream], follow: "2027-01-12" };
  const one = await owner.do("rx.make", at), first = (await of(6)).plan;
  expect(first).toMatchObject({ what: "Consultation", date: "2027-01-12", sessions: 1 });
  expect((await calls(6, "book")).map((x) => [x["date"], x["ref"]])).toEqual([["2027-01-10", String(first?.id)]]);
  const two = await owner.do("rx.make", { ...at, fix: one.id, follow: "2027-01-19" }), second = (await of(6)).plan;
  expect(second).toMatchObject({ what: "Consultation", date: "2027-01-19" });
  expect((await calls(6)).filter((x) => x["kind"] !== "care").map((x) => [x["kind"], x["ref"]]).sort()).toEqual([["book", String(second?.id)], ["rx", String(two.id)]]);
  expect((await desk.refused("get", "desk.rx", { id: one.id })).say).toContain("newer version");
  expect((await desk.get("desk", { appt: sneha.id })).rx.map((x) => [x.id, x.version])).toEqual([[two.id, 2]]);
  expect((await desk.get("calls")).find((x) => x.kind === "rx")).toMatchObject({ why: "Has a corrected prescription", todo: "rx", rx: two.id, patient: 6 });
  // Booking the plan ends the call, and undo brings both back.
  const b = await desk.do("visit.book", { patient: 6, service: 1, doctor: 1, date: "2027-01-19", start: 660, plan: second?.id });
  expect((await calls(6, "book")).length).toBe(0);
  await desk.do("undo", { id: b.undo }); expect([(await calls(6, "book")).length, (await of(6)).plan?.id]).toEqual([1, second?.id]);
  await desk.do("visit.book", { patient: 6, service: 1, doctor: 1, date: "2027-01-19", start: 660, plan: second?.id });
  // Another correction with the same date asks for nothing twice.
  await owner.do("rx.make", { ...at, fix: two.id, follow: "2027-01-19" });
  expect([(await calls(6)).map((x) => x["kind"]).filter((k) => k !== "care"), (await of(6)).plan]).toEqual([["rx"], null]);
  // A plan of the doctor stays with its own call, and the follow-up is one more. Dropping needs that doctor.
  const pooja = await of(4), p = await doctor.do("plan.set", { appt: pooja.id, service: 2, sessions: 1 });
  await doctor.do("rx.make", { patient: 4, lines: [cream], follow: "2027-01-12" });
  expect([(await of(4)).plan?.id, (await calls(4, "book")).map((x) => x["why"])]).toEqual([p.id, ["Book Homeopathy follow-up", "Follow-up visit is due. Book it"]]);
  await owner.do("plan.drop", { id: p.id }); expect((await of(4)).plan).toBeNull();
  for (const [bad, say] of [[{ service: 99 }, "Choose a treatment."], [{ sessions: 0 }, "Choose between"], [{ date: "2026-12-01" }, "still to come"]] as const) expect((await doctor.refused("do", "plan.set", { appt: pooja.id, service: 5, sessions: 1, ...bad })).say).toContain(say);
});
test("blocked time names the visits that need a new time, until they have one", async () => {
  const r = await doctor.do("block.add", { doctor: 2, date: DAY, start: 975, mins: 105, why: "Leave" });
  expect(r.move.map((x) => x.patient)).toEqual([16, 12]); expect(r.say).toBe("Blocked. 2 booked visits need a new time");
  expect((await desk.get("blocked", { doctor: 2 })).map((x) => x.patient)).toEqual([16, 12]);
  const omkar = r.move[0], day = "2027-01-19", times = (await desk.get("slots", { date: day, service: omkar?.service, doctor: 2, patient: 16 }))[0]?.times ?? [];
  const m = await desk.do("visit.move", { id: omkar?.id, date: day, start: times[0] });
  expect(m.send).toEqual({ patient: 16, appt: omkar?.id ?? 0 }); expect((await desk.get("blocked", { doctor: 2 })).map((x) => x.patient)).toEqual([12]);
});
test("what nobody finished stands on a list: today after closing, and every earlier day", async () => {
  expect(await desk.get("unfinished")).toEqual([]);
  c.wait(8 * 60); await all();
  expect((await desk.get("unfinished")).length).toBeGreaterThan(10); expect((await tenant.get("unfinished")).every((v) => v.doctor === 3)).toBe(true);
  c.wait(12 * 60); await all();
  const left = await desk.get("unfinished"), by = (p: number) => left.find((v) => v.patient === p)?.id;
  expect(left.every((v) => v.date === DAY)).toBe(true);
  // Dr. Rohan finishes yesterday's treatment. The calls count from the day of the treatment.
  expect((await doctor.get("unfinished")).find((v) => v.patient === 5)?.next).toEqual({ word: "Finish", ask: "finish" });
  await doctor.do("visit.finish", { id: by(5), ...OK });
  expect((await calls(5)).filter((x) => x["kind"] !== "due").map((x) => x["date"])).toEqual([TUE, "2027-01-28"]);
  await desk.do("visit.close", { id: by(20), as: "noshow" }); expect((await calls(20, "missed"))[0]?.["date"]).toBe("2026-12-31");
  expect((await desk.refused("do", "visit.close", { id: by(7), as: "noshow" })).code).toBe(400);
  await desk.do("visit.close", { id: by(7), as: "cancelled", why: "Went home before the visit" });
  expect((await desk.get("unfinished")).some((v) => [7, 20].includes(v.patient))).toBe(false);
  // The finished one still waits at the desk, for those who have the desk, until somebody sends it home.
  const late = (await desk.get("unfinished")).find((v) => v.patient === 5);
  expect([late?.status, late?.away, (await doctor.get("unfinished")).some((v) => v.patient === 5)]).toEqual(["done", false, false]);
  await desk.do("visit.away", { id: late?.id }); expect((await desk.get("unfinished")).some((v) => v.patient === 5)).toBe(false);
});
test("private page: another time, clear when dealt with, and a cancelled visit is offered again", async () => {
  const me = { key: DEMO_LINKS.visit, code: DEMO_CODE }, omkar = await of(16);
  expect((await web("do", { ...me, step: "move", day: "2027-01-03" })).say).toContain("closed on Sundays"); expect((await web("do", { ...me, step: "move", day: "2026-12-01" })).code).toBe(400);
  await web("do", { ...me, step: "move", day: TUE, part: "Morning" });
  expect([(await of(16)).wants, (await web("open", me)).v]).toEqual(["Tue 05-01-2027, morning", expect.objectContaining({ asked: true, wants: "Tue 05-01-2027, morning" })]);
  expect((await desk.get("calls")).find((x) => x.kind === "move" && x.patient === 16)).toMatchObject({ why: "Asks for another time: Tue 05-01-2027, morning", todo: "book", appt: omkar.id });
  // Confirming ends the wish and the call. Undo brings both back.
  const u = await desk.do("visit.confirm", { id: omkar.id });
  expect([(await of(16)).wants, (await calls(16, "move")).length]).toEqual(["", 0]);
  await desk.do("undo", { id: u.undo }); expect([(await of(16)).wants, (await calls(16, "move")).length]).toEqual(["Tue 05-01-2027, morning", 1]);
  // Nobody answered: the wish stays. They talked: it is dealt with.
  const call = (await desk.get("calls")).find((x) => x.kind === "move" && x.patient === 16), n = await desk.do("call.done", { id: call?.id, result: "none" });
  expect((await of(16)).wants).not.toBe(""); await desk.do("undo", { id: n.undo });
  const f = await desk.do("call.done", { id: call?.id, result: "fine" }); expect((await of(16)).wants).toBe(""); await desk.do("undo", { id: f.undo }); expect((await of(16)).wants).not.toBe("");
  expect((await web("do", { ...me, step: "cancel" })).say).toBe("Your visit is cancelled. We will call you and offer a new time");
  expect(await of(16)).toMatchObject({ status: "cancelled", why: "The patient cancelled on the private page", wants: "" });
  expect((await calls(16)).map((x) => [x["kind"], x["date"], x["ref"]])).toEqual([["cancelled", DAY, String(omkar.id)]]);
  expect((await web("do", { ...me, step: "cancel" })).code).toBe(400);
  // The wish in the demo, and a visit that has begun by the clock.
  const mihir = await of(12); expect(mihir.wants).toBe("Fri 01-01-2027, morning");
  const link = await desk.do("link.visit", { id: (await of(20)).id }); expect((await web("do", { key: link.key, code: link.code, step: "cancel" })).say).toBe("Your visit has begun by our clock. Please call us.");
});
test("private page: a question goes to the doctor once, and a locked link to reception until there is a new one", async () => {
  const me = { key: DEMO_LINKS.consent, code: DEMO_CODE }, omkar = await of(16);
  await web("do", { ...me, step: "question" }); await web("do", { ...me, step: "question" });
  expect(await asks("question")).toEqual([expect.objectContaining({ by: null, to_user: 2, patient: 16, appt: omkar.id, say: "Has a question about the consent for ND YAG laser" })]);
  expect([(await web("open", me)).v["asked"], (await calls(16)).length]).toEqual([true, 0]);
  for (let k = 0; k < 5; k++) await web("open", { ...me, code: "111111" });
  expect((await calls(16, "locked")).map((x) => x["date"])).toEqual([DAY]);
  await desk.do("link.consent", { patient: 16, service: 4 }); expect((await calls(16, "locked")).length).toBe(0);
});
test("the demo starts with something to do at each step", async () => {
  const day = (await desk.get("day")).visits, here = day.filter((v) => v.status === "done" && !v.away).map((v) => v.patient);
  expect(here).toEqual([2, 3]);
  expect(await desk.get("desk", { appt: (await of(3)).id })).toMatchObject({ rx: [{ version: 1 }], sell: [{ name: "Graphites 200C", medicine: true }], due: 60_000, plan: { what: "Homeopathy follow-up", date: "2027-01-12" } });
  expect(await desk.get("desk", { appt: (await of(2)).id })).toMatchObject({ rx: [], due: 0, invoice: null, plan: null });
  expect((await desk.get("day", { date: "2026-12-28" })).visits.filter((v) => v.status === "done").every((v) => v.away)).toBe(true);
});
test("nobody is forgotten: no answer comes back tomorrow, a plan nobody booked becomes a call, and money calls stay with those who take money", async () => {
  await free();
  const due = (await desk.get("calls")).filter((x) => x.kind === "due"), one = due[0];
  expect(due.length).toBeGreaterThan(0); expect(new Set(due.map((x) => x.patient)).size).toBe(due.length);
  expect((await doctor.get("calls")).some((x) => ["due", "pack", "member"].includes(x.kind))).toBe(false);
  expect((await doctor.refused("do", "call.done", { id: one?.id })).code).toBe(400);
  const tried = await desk.do("call.done", { id: one?.id, result: "none" });
  expect((await desk.get("calls")).some((x) => x.id === one?.id)).toBe(false);
  await desk.do("undo", { id: tried.undo });
  expect((await desk.get("calls")).some((x) => x.id === one?.id)).toBe(true);
  // Sunita goes home without a date for what the doctor planned.
  const a = await of(3), before = await desk.get("desk", { appt: a.id });
  expect(before.plan).not.toBeNull();
  await c.app.db.run("delete from follows where kind = 'book' and ref = ?", String(before.plan?.id));
  await desk.do("visit.away", { id: a.id });
  expect((await calls(3)).some((x) => x["kind"] === "book" && x["ref"] === String(before.plan?.id))).toBe(true);
  // Booked and cancelled later: the plan is open again.
  const b = await desk.do("visit.book", { patient: 3, service: before.plan?.service, doctor: 1, date: "2027-01-08", start: 660, plan: before.plan?.id });
  await desk.do("visit.close", { id: b.id, as: "cancelled", why: "Travels" });
  expect((await desk.get("desk", { appt: a.id })).plan?.id).toBe(before.plan?.id);
  await desk.do("plan.drop", { id: before.plan?.id });
  expect((await desk.get("desk", { appt: a.id })).plan).toBeNull();
});
