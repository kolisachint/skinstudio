import { afterEach, expect, test } from "bun:test";
import { type AskCard, type NewAsk, raise } from "../src/core/asks";
import { packUsed } from "../src/core/bills";
import { clinic, type Person, type Role } from "./help";

// Requests between people, the yes to one sale, refunds, orders, the cash count, and the calls that bills, packages and memberships bring.

let c: Awaited<ReturnType<typeof clinic>>;
const who = {} as Record<Role, Person>, ROLES: Role[] = ["owner", "doctor", "reception", "staff", "tenant"];
const ID: Record<Role, number> = { owner: 1, doctor: 2, tenant: 3, reception: 4, staff: 5 }, TODAY = "2026-12-29";
/** The demo clinic without its own open requests, so each test counts only what it made. */
async function start(empty = true) { c = await clinic(); for (const r of ROLES) who[r] = await c.signIn(r); if (empty) await c.app.db.run("delete from asks"); }
afterEach(() => c.stop());
const waits = async (r: Role): Promise<AskCard[]> => (await who[r].get("asks")).waiting, mine = async (r: Role): Promise<AskCard[]> => (await who[r].get("asks")).mine;
const app = async (a: NewAsk) => await raise(c.app.db, c.app.now(), a);
const calls = async (kind: string, ref: string | number) => (await c.app.db.all<{ date: string }>("select date from follows where kind = ? and ref = ? and done is null", kind, String(ref))).map((x) => x.date);
const say = async (r: Role, name: string, i: object) => (await who[r].refused("do", name, i)).say, code = async (r: Role, name: string, i: object) => (await who[r].refused("do", name, i)).code;
const SUNITA = 3, NEHA = 8, SHRUTI = 13, PRASAD = 24, MOIST = 9, GEL = 4, SPF = 8, GRAPH = 1;
const sell = (r: Role, patient: number, ref: number, over: object = {}) => who[r].refused("do", "bill.make", { patient, lines: [{ kind: "product", ref, qty: 1 }], ...over });

test("the demo shows each person something real, and at most two requests wait for one role", async () => {
  await start(false);
  const all = Object.fromEntries(await Promise.all(ROLES.map(async (r) => [r, (await waits(r)).map((a) => a.title)] as const)));
  expect(all).toEqual({ owner: ["Order Disposable razor", "Refund for bill INV-0236"], doctor: ["Suresh asks for help"], reception: ["Dr. Rohan asks for help"], staff: [], tenant: [] });
  expect((await waits("doctor"))[0]).toMatchObject({ patientName: "Neha Jadhav", by: "Suresh Patil", byJob: "Treatment staff", to: "Dr. Rohan Kulkarni", canAnswer: true, mine: false, status: "open" });
  expect(await who.owner.get("home")).toMatchObject({ asks: 2, urgent: 0, answered: 0 });
  expect((await mine("staff")).length).toBe(2);
});
test("help: ask, come, answer, close, with the right words on the way", async () => {
  await start();
  const visit = (await who.staff.get("day")).visits.find((v) => v.patient === NEHA)?.id;
  expect(await say("staff", "ask.make", { to: 2, say: "" })).toBe("Write what you need.");
  expect(await say("staff", "ask.make", { say: "Please come" })).toBe("Choose who should help.");
  const a = await who.staff.do("ask.make", { to: 2, say: "Is this redness normal?", urgent: true, appt: visit });
  expect(a.say).toBe("Dr. Rohan has your question");
  expect(await who.doctor.get("home")).toMatchObject({ asks: 1, urgent: 1 });
  expect((await waits("doctor"))[0]).toMatchObject({ id: a.id, title: "Suresh asks for help", patient: NEHA, patientName: "Neha Jadhav", appt: visit, urgent: true });
  // Nobody else sees a question between two people, not even the owner, and nobody else can touch it.
  for (const r of ["owner", "reception", "tenant"] as Role[]) { expect(await waits(r)).toEqual([]); for (const n of ["ask.coming", "ask.answer", "ask.pass", "ask.close"]) expect(await code(r, n, { id: a.id, say: "Something", to: 1 })).toBe(404); }
  expect(await code("staff", "ask.answer", { id: a.id, say: "My own answer" })).toBe(404);
  await who.doctor.do("ask.coming", { id: a.id });
  expect((await mine("staff"))[0]).toMatchObject({ status: "coming", taken: "Dr. Rohan Kulkarni" });
  expect(await say("doctor", "ask.answer", { id: a.id })).toBe("Write your answer.");
  expect((await who.doctor.do("ask.answer", { id: a.id, say: "Yes. Cool it for ten minutes." })).say).toBe("Suresh has your answer");
  expect(await say("doctor", "ask.answer", { id: a.id, say: "Again" })).toBe("Dr. Rohan has answered this already.");
  expect(await who.staff.get("home")).toMatchObject({ asks: 0, answered: 1 });
  expect((await mine("staff"))[0]).toMatchObject({ status: "answered", answer: "Yes. Cool it for ten minutes.", canAnswer: false });
  await who.staff.do("ask.close", { id: a.id });
  expect(await mine("staff")).toEqual([]);
  // The one who asked can take a question back.
  const b = await who.staff.do("ask.make", { to: "owner", say: "May I leave early?" });
  await who.staff.do("ask.close", { id: b.id });
  expect(await waits("owner")).toEqual([]);
});
test("help to a role or to anyone: the first who comes is named, and urgent ones stand first", async () => {
  await start();
  const a = await who.reception.do("ask.make", { to: "any", say: "Please carry a chair to the desk" });
  c.wait(1);
  const b = await who.reception.do("ask.make", { to: "any", say: "Someone feels faint at the desk", urgent: true });
  expect(a.say).toBe("Everyone has your question");
  for (const r of ["owner", "doctor", "staff"] as Role[]) expect((await waits(r)).map((x) => [x.id, x.to])).toEqual([[b.id, "Anyone free"], [a.id, "Anyone free"]]);
  expect([await waits("tenant"), await waits("reception")]).toEqual([[], []]);
  await who.staff.do("ask.coming", { id: b.id });
  expect(await say("doctor", "ask.coming", { id: b.id })).toBe("Suresh is on the way already.");
  // It still shows who is coming, below the others, and no longer counts for anyone else.
  expect((await waits("doctor")).map((x) => [x.id, x.taken])).toEqual([[a.id, ""], [b.id, "Suresh Patil"]]);
  expect([await who.doctor.get("home"), await who.staff.get("home")]).toMatchObject([{ asks: 1, urgent: 0, waiting: [{ id: a.id }] }, { asks: 2, urgent: 1 }]);
  // Passing it on: the new person has it, the old one no longer, and the record knows who did it.
  const d = await who.reception.do("ask.make", { to: "doctor", say: "Can this patient swim tomorrow?" });
  expect(await say("doctor", "ask.pass", { id: d.id, to: 4 })).toBe("Kavita asked this. Answer it instead.");
  await who.doctor.do("ask.pass", { id: d.id, to: 1 });
  expect((await waits("doctor")).some((x) => x.id === d.id)).toBe(false);
  expect((await waits("owner")).some((x) => x.id === d.id)).toBe(true);
  expect((await who.owner.get("audit", { q: "Passed" }))[0]).toMatchObject({ who: "Dr. Rohan Kulkarni", what: "Passed the request of Kavita to Dr. Ananya" });
});
test("what is attached must be open to the one who asks, and stays shut for a receiver without the right", async () => {
  await start();
  const day = (await who.owner.get("day")).visits, sunita = day.find((v) => v.patient === SUNITA)?.id, prasad = day.find((v) => v.patient === PRASAD)?.id;
  expect(await code("staff", "ask.make", { to: 2, say: "Look at this", patient: SUNITA })).toBe(404); // no treatment today
  expect(await code("staff", "ask.make", { to: 2, say: "Look at this", appt: sunita })).toBe(404);
  expect(await code("doctor", "ask.make", { to: 1, say: "Look at this", patient: PRASAD })).toBe(404);
  expect(await code("tenant", "ask.make", { to: 1, say: "Look at this", patient: SUNITA })).toBe(404);
  for (const r of ["doctor", "staff", "tenant"] as Role[]) expect(await code(r, "ask.make", { to: 1, say: "Look at this", invoice: "INV-0236" })).toBe(403);
  expect(await code("doctor", "ask.make", { to: 1, say: "Look at this", item: GEL })).toBe(403);
  expect(await code("reception", "ask.make", { to: 1, say: "Look at this", item: GEL })).toBe(404);
  expect(await say("reception", "ask.make", { to: 1, say: "Look at this", patient: 1, appt: sunita })).toBe("This visit or bill is of another patient.");
  // Reception shows a bill to the doctor, staff and the owner. Only the owner may open it, and staff see no name of someone without a treatment today.
  for (const to of ["doctor", "staff", "owner"]) await who.reception.do("ask.make", { to, say: "Can you look at this?", patient: SUNITA, appt: sunita, invoice: day.find((v) => v.id === sunita)?.invoice, item: SPF });
  expect((await waits("doctor"))[0]).toMatchObject({ patientName: "Sunita Gaikwad", appt: sunita, invoice: null, item: null, itemName: "" });
  expect((await waits("staff"))[0]).toMatchObject({ patient: null, patientName: "", appt: null, invoice: null, item: SPF });
  expect((await waits("owner"))[0]).toMatchObject({ patientName: "Sunita Gaikwad", invoice: day.find((v) => v.id === sunita)?.invoice });
  expect((await waits("doctor"))[0]?.cannot).toBe("About a bill that you cannot open"); expect((await waits("owner"))[0]?.cannot).toBe("");
  // A tenant doctor's patient is no question for the clinic's doctors, and the clinic's patient none for the tenant doctor.
  for (const to of ["doctor", "staff", 2]) expect(await say("reception", "ask.make", { to, say: "Can you look at this one?", appt: prasad })).toBe("This is about a patient of the tenant doctor. Only Dr. Meera can take it.");
  expect(await say("reception", "ask.make", { to: 3, say: "Can you look at this one?", appt: sunita })).toBe("This is about a patient of the clinic. The tenant doctor cannot take it.");
  const q = await who.doctor.do("ask.make", { to: "reception", say: "Can you look at this one?", appt: sunita });
  expect(await say("reception", "ask.pass", { id: q.id, to: 3 })).toContain("a patient of the clinic");
  expect(JSON.stringify(await who.doctor.get("asks"))).not.toContain("Prasad");
});
test("the tenant doctor asks only reception and the owner, only they ask back, and their patients stay with them", async () => {
  await start();
  const prasad = (await who.tenant.get("day")).visits.find((v) => v.patient === PRASAD)?.id, names = async (r: Role) => (await who[r].get("asks")).team.map((t) => t.role).sort();
  expect(await names("tenant")).toEqual(["owner", "reception"]);
  expect(await names("doctor")).toEqual(["owner", "reception", "staff"]);
  expect(await names("staff")).toEqual(["doctor", "owner", "reception"]);
  expect(await names("reception")).toEqual(["doctor", "owner", "staff", "tenant"]);
  for (const to of [2, 5, "doctor", "staff"]) expect(await code("tenant", "ask.make", { to, say: "Can you help me?" })).toBe(400);
  for (const r of ["doctor", "staff"] as Role[]) for (const to of [3, "tenant"]) expect(await code(r, "ask.make", { to, say: "Can you help me?" })).toBe(400);
  expect((await who.tenant.do("ask.make", { to: "any", say: "Please send the next person in", appt: prasad })).say).toBe("Reception has your question");
  expect((await who.tenant.do("ask.make", { to: "any", say: "The lamp is broken" })).say).toBe("Reception and the owner have your question");
  expect((await waits("reception")).map((a) => a.patientName)).toEqual(["Prasad Lele", ""]);
  expect((await waits("owner")).map((a) => a.say)).toEqual(["The lamp is broken"]);
  expect([await waits("doctor"), await waits("staff")]).toEqual([[], []]);
  expect(await say("reception", "ask.pass", { id: (await waits("reception"))[0]?.id, to: 2 })).toContain("a patient of the tenant doctor");
  const b = await who.reception.do("ask.make", { to: 3, say: "Your next person is here", appt: prasad });
  expect(b.say).toBe("Dr. Meera has your question");
  expect((await waits("tenant"))[0]).toMatchObject({ patientName: "Prasad Lele", appt: prasad });
  // What the app raises about a tenant's patient goes to that doctor, not to the owner.
  await app({ kind: "reaction", by: null, to: 3, say: "Blister", patient: PRASAD, urgent: true });
  await app({ kind: "question", by: null, to: 3, say: "How long does it take?", patient: PRASAD });
  await app({ kind: "problem", by: 4, to: 3, say: "It still hurts", patient: PRASAD });
  expect((await waits("tenant")).length).toBe(4);
  expect((await waits("owner")).length).toBe(1);
});
test("no allergy, note, diagnosis, reaction or reason for a refusal reaches reception or a wrong role", async () => {
  await start();
  const sunita = (await who.owner.get("day")).visits.find((v) => v.patient === SUNITA)?.id;
  // Typed by hand: whoever may read the record is stopped, and the refusal tells no secret to those who may not.
  for (const to of [4, "reception", "any"]) expect(await say("doctor", "ask.make", { to, say: "Careful, fragrance is a problem", patient: SUNITA })).toBe("Reception reads this too. Write it without the allergy or the diagnosis.");
  expect(await code("doctor", "ask.make", { to: "reception", say: "Her eczema is better, please book", patient: SUNITA })).toBe(400);
  await who.doctor.do("ask.make", { to: 1, say: "The eczema and the fragrance, what do you think?", patient: SUNITA });
  expect(await code("reception", "ask.make", { to: 5, say: "Has this a fragrance?", patient: SUNITA })).toBe(200);
  const passed = await who.doctor.do("ask.make", { to: 1, say: "She reacts to Fragrance", patient: SUNITA });
  expect(await code("owner", "ask.pass", { id: passed.id, to: "reception" })).toBe(400);
  const q = await who.reception.do("ask.make", { to: 2, say: "Which cream is right?", patient: SUNITA });
  expect(await code("doctor", "ask.answer", { id: q.id, say: "Not that one, fragrance" })).toBe(400);
  await who.doctor.do("ask.answer", { id: q.id, say: "I will tell the patient myself" });
  // Made by the app.
  const re = await app({ kind: "reaction", by: 5, to: 2, urgent: true, say: "SECRET blister on the jaw", patient: 5 }), qu = await app({ kind: "question", by: null, to: 2, say: "SECRET question", patient: SUNITA });
  const pr = await app({ kind: "problem", by: 4, to: 2, say: "Says it burns", patient: 5 }), rf = await app({ kind: "refused", by: 1, role: "reception", say: "SECRET reason", patient: SUNITA, appt: sunita ?? null });
  expect((await waits("reception")).map((a) => a.kind)).toEqual(["refused"]);
  expect((await waits("reception"))[0]).toMatchObject({ title: "Sunita Gaikwad did not agree to Homeopathy follow-up", say: "", canAnswer: true });
  expect((await waits("doctor")).map((a) => a.kind).sort()).toEqual(["problem", "question", "reaction"]);
  expect((await waits("owner")).filter((a) => a.kind !== "help").map((a) => a.title)).toEqual([]); // the doctor can answer all three
  expect([await waits("staff").then((w) => w.map((a) => a.kind)), await waits("tenant")]).toEqual([["help"], []]);
  for (const id of [re, qu, pr]) for (const n of ["ask.answer", "ask.coming", "ask.close"]) if (!(id === pr && n === "ask.close")) expect(await code("reception", n, { id, say: "Some words" })).toBe(404);
  await who.doctor.do("ask.answer", { id: pr, say: "SECRET answer about the skin" });
  await who.doctor.do("ask.answer", { id: re, say: "SECRET advice" });
  await who.doctor.do("ask.answer", { id: qu, say: "SECRET words" });
  expect((await mine("reception")).find((a) => a.id === pr)).toMatchObject({ status: "answered", answer: "Dr. Rohan has seen it", say: "Says it burns" });
  expect((await mine("staff")).find((a) => a.id === re)?.answer).toBe("SECRET advice"); // who reported it learns the answer
  expect(await say("reception", "ask.answer", { id: rf, say: "Fine" })).toBe("There is nothing to answer here. Mark it as seen.");
  await who.reception.do("ask.close", { id: rf });
  expect(await waits("reception")).toEqual([]);
  // A problem that is only marked as seen says the same.
  const pr2 = await app({ kind: "problem", by: 4, to: 2, say: "Still red", patient: 5 });
  await who.doctor.do("ask.close", { id: pr2 });
  expect((await mine("reception")).find((a) => a.id === pr2)?.answer).toBe("Dr. Rohan has seen it");
  const desk = JSON.stringify([await who.reception.get("asks"), await who.reception.get("home"), await who.reception.get("patient", { id: SUNITA }), await who.reception.get("patient", { id: 5 })]);
  for (const secret of ["SECRET", "Eczema", "eczema", "She reacts", "allergies\":[\""]) expect(desk).not.toContain(secret);
  for (const r of ["tenant", "staff"] as Role[]) for (const secret of ["SECRET question", "SECRET reason", "SECRET answer", "eczema"]) expect(JSON.stringify(await who[r].get("asks"))).not.toContain(secret);
});
test("a doctor's yes opens one product for one patient once, today", async () => {
  await start();
  expect(await say("reception", "ask.sale", { patient: 1, item: MOIST })).toBe("Nothing stops this sale. Make the bill.");
  expect(await say("reception", "ask.sale", { patient: SUNITA, item: 2 })).toContain("needs a prescription first");
  expect(await code("reception", "ask.sale", { patient: SUNITA, item: GEL })).toBe(404);
  expect(await say("reception", "ask.sale", { patient: PRASAD, item: MOIST })).toBe("The tenant doctor bills this patient.");
  for (const r of ["doctor", "staff", "tenant"] as Role[]) expect(await code(r, "ask.sale", { patient: SUNITA, item: MOIST })).toBe(403);
  expect(await say("owner", "ask.sale", { patient: SUNITA, item: MOIST })).toBe("Nothing stops this sale. Make the bill."); // the owner decides alone
  const a = await who.reception.do("ask.sale", { patient: SUNITA, item: MOIST, say: "The patient knows it from home." });
  expect(await say("reception", "ask.sale", { patient: SUNITA, item: MOIST })).toBe("The doctors have this question already.");
  expect(await waits("staff")).toEqual([]); expect(await waits("tenant")).toEqual([]);
  for (const r of ["doctor", "owner"] as Role[]) expect((await waits(r))[0]).toMatchObject({ kind: "sale", title: "May Sunita have Barrier moisturiser?", yesNo: true, itemName: "Barrier moisturiser", say: "The patient knows it from home. Barrier moisturiser contains fragrance. Sunita Gaikwad is allergic to it" });
  expect((await mine("reception"))[0]?.say).toBe("The patient knows it from home.");
  expect((await sell("reception", SUNITA, MOIST)).code).toBe(400);
  expect(await say("doctor", "ask.answer", { id: a.id, say: "Fine" })).toBe("Choose yes or no.");
  expect(await code("doctor", "ask.answer", { id: a.id, yes: true, say: "Fragrance is very low" })).toBe(400); // reception reads it
  await who.doctor.do("ask.answer", { id: a.id, yes: true, say: "Try it on the arm first" });
  const desk = JSON.stringify([await who.reception.get("asks"), await who.reception.get("buyers", { id: MOIST })]);
  for (const x of ["ragrance", "allergic"]) expect(desk).not.toContain(x);
  expect((await who.reception.get("buyers", { id: MOIST })).find((p) => p.id === SUNITA)?.warn).toMatchObject({ stop: false, say: "Dr. Rohan has allowed this sale once, today." });
  // Another item and another patient with the same allergy stay stopped.
  expect((await sell("reception", SHRUTI, MOIST)).say).toBe("Ask the doctor before you sell this to Shruti Phadke.");
  expect((await sell("reception", 6, 10)).say).toBe("Ask the doctor before you sell this to Sneha Bhosale.");
  await who.reception.do("ask.close", { id: a.id }); // closing the card does not lose the yes
  const two = await Promise.all([1, 2].map(() => sell("reception", SUNITA, MOIST)));
  expect(two.map((x) => x.code).sort()).toEqual([200, 400]);
  const row = await c.app.db.get<{ used: string }>("select used from asks where id = ?", a.id);
  expect((await who.reception.get("bill", { id: row?.used })).what).toBe("Barrier moisturiser");
  expect((await who.owner.get("audit", { q: "allowed" })).map((l) => l.what).sort()).toEqual([`Allowed Barrier moisturiser for Sunita Gaikwad, once, today`, `Made ${row?.used} for Sunita Gaikwad: 1 × Barrier moisturiser. Dr. Rohan allowed Barrier moisturiser`]);
  // A no opens nothing, and a yes ends with the day.
  const n = await who.reception.do("ask.sale", { patient: SHRUTI, item: MOIST });
  await who.owner.do("ask.answer", { id: n.id, yes: false });
  expect((await sell("reception", SHRUTI, MOIST)).code).toBe(400);
  const y = await who.reception.do("ask.sale", { patient: SHRUTI, item: MOIST });
  await who.owner.do("ask.answer", { id: y.id, yes: true });
  c.wait(13 * 60); who.reception = await c.signIn("reception");
  expect((await sell("reception", SHRUTI, MOIST)).code).toBe(400);
  // A yes never replaces a prescription.
  await app({ kind: "sale", by: 4, role: "doctor", patient: SHRUTI, item: GRAPH });
  await c.app.db.run("update asks set status = 'answered', yes = 1, taken = 2, answered = ? where item = ?", c.app.now().at, GRAPH);
  expect((await sell("reception", SHRUTI, GRAPH)).say).toContain("has no prescription for it");
});
test("a refund: reception asks, the owner does it on the bill, or says no with words", async () => {
  await start();
  const id = "INV-0236";
  expect(await say("owner", "ask.refund", { invoice: id, say: "Paid twice" })).toBe("You can do this on the bill yourself.");
  for (const r of ["doctor", "staff", "tenant"] as Role[]) expect(await code(r, "ask.refund", { invoice: id, say: "Paid twice" })).toBe(403);
  expect(await say("reception", "ask.refund", { invoice: id })).toBe("Write why the money goes back.");
  const a = await who.reception.do("ask.refund", { invoice: id, say: "Paid twice" });
  expect(await say("reception", "ask.refund", { invoice: id, say: "Paid twice" })).toBe("The owner has this request already.");
  expect((await waits("owner"))[0]).toMatchObject({ title: `Refund for bill ${id}`, invoice: id, yesNo: false, patientName: "Aarti Pawar" });
  expect(await waits("doctor")).toEqual([]);
  expect(await say("owner", "ask.answer", { id: a.id, yes: true, say: "Yes" })).toContain("on the bill");
  await who.owner.do("bill.refund", { id, paise: 50_000, mode: "UPI", why: "Paid twice" });
  expect((await mine("reception"))[0]).toMatchObject({ status: "answered", answer: "Returned ₹500", yes: true, taken: "Dr. Ananya Deshmukh" });
  const b = await who.reception.do("ask.refund", { invoice: id, say: "And the rest" });
  expect(await say("owner", "ask.answer", { id: b.id })).toBe("Write why not.");
  await who.owner.do("ask.answer", { id: b.id, say: "The visit took place" });
  expect((await mine("reception"))[0]).toMatchObject({ id: b.id, yes: false, answer: "The visit took place" });
  const d = await who.reception.do("ask.refund", { invoice: id, say: "Made by mistake" });
  await who.owner.do("bill.cancel", { id, why: "Made by mistake", mode: "UPI" });
  expect((await mine("reception")).find((x) => x.id === d.id)).toMatchObject({ status: "answered", answer: "The bill is cancelled. Returned ₹300" });
  expect(await say("reception", "ask.refund", { invoice: id, say: "Once more" })).toBe("That bill is cancelled.");
});
test("an order: one for each item, visible to all with the stock, and new stock closes it", async () => {
  await start();
  const order = async (r: Role, id: number) => [(await who[r].get("stock")).find((i) => i.id === id)?.order, (await who[r].get("item", { id })).order];
  for (const r of ["doctor", "tenant"] as Role[]) expect(await code(r, "ask.order", { item: GEL })).toBe(403);
  expect(await code("reception", "ask.order", { item: GEL })).toBe(404);
  expect(await order("staff", GEL)).toEqual([null, null]);
  const a = await who.staff.do("ask.order", { item: GEL, qty: 40, say: "For the new year" });
  expect(await say("staff", "ask.order", { item: GEL })).toBe("This is on the owner's list already.");
  expect((await waits("owner"))[0]).toMatchObject({ title: "Order Cooling gel", say: "40 sachets. For the new year", item: GEL, yesNo: true });
  for (const r of ["staff", "owner"] as Role[]) expect(await order(r, GEL)).toEqual(Array(2).fill({ by: "Suresh Patil", at: `${TODAY}T11:40`, ordered: false }));
  await who.owner.do("ask.answer", { id: a.id, yes: true });
  await who.staff.do("ask.close", { id: a.id });
  expect((await order("staff", GEL))[0]?.ordered).toBe(true);
  expect(await say("staff", "ask.order", { item: GEL })).toBe("Cooling gel is ordered already.");
  await who.staff.do("stock.in", { item: GEL, no: "CG-99", expiry: "2028-01-01", qty: 40, supplier: "Demo Medical Traders" });
  expect(await order("owner", GEL)).toEqual([null, null]);
  // Reception orders what it can see, a no leaves the way open, and the owner needs nobody's yes.
  const b = await who.reception.do("ask.order", { item: SPF });
  await who.owner.do("ask.answer", { id: b.id, yes: false, say: "We have enough" });
  expect((await mine("reception"))[0]).toMatchObject({ yes: false, answer: "We have enough" });
  expect(await order("reception", SPF)).toEqual([null, null]);
  await who.owner.do("ask.order", { item: SPF });
  expect((await order("reception", SPF))[1]).toMatchObject({ by: "Dr. Ananya Deshmukh", ordered: true });
  expect(await waits("owner")).toEqual([]);
});
test("the cash count: the owner hears of a difference, and a second count replaces the first", async () => {
  await start();
  for (const r of ["doctor", "staff", "tenant"] as Role[]) expect(await code(r, "till.close", { date: TODAY, counted: 0 })).toBe(403);
  const { id } = await who.reception.do("bill.make", { patient: 1, lines: [{ kind: "service", ref: 1, qty: 1 }] });
  await who.reception.do("bill.pay", { id, paise: 80_000, mode: "Cash" });
  const m = await who.reception.get("money"), cash = m.modes["Cash"] ?? 0;
  expect(m.closed).toBe(null);
  expect(await say("reception", "till.close", { date: "2026-12-30", counted: 0 })).toBe("Choose today or an earlier day.");
  expect((await who.reception.do("till.close", { date: TODAY, counted: cash - 10_000, note: "Tea" })).say).toBe(`The day is closed. Counted ₹${(cash - 10_000) / 100}, the app has ₹${cash / 100}. ₹100 too little. The owner knows`);
  expect((await waits("owner"))[0]).toMatchObject({ kind: "cash", title: "Counted cash differs on 29-12-2026", say: `Counted ₹${(cash - 10_000) / 100}, the app has ₹${cash / 100}. ₹100 too little. Tea` });
  expect((await who.owner.get("money")).closed).toEqual({ counted: cash - 10_000, expected: cash, by: "Kavita Sawant", at: `${TODAY}T11:40`, note: "Tea" });
  await who.reception.do("till.close", { date: TODAY, counted: cash });
  expect(await waits("owner")).toEqual([]);
  expect((await who.owner.get("money")).closed?.counted).toBe(cash);
  expect((await who.owner.get("audit", { q: "Counted the cash" })).length).toBe(2);
  c.wait(24 * 60); who.reception = await c.signIn("reception");
  expect(await code("reception", "till.close", { date: TODAY, counted: 0 })).toBe(403); // yesterday stays as it was
});
test("a bill that is not paid gets a call after a week, and loses it when nothing is due", async () => {
  await start();
  const make = async () => (await who.reception.do("bill.make", { patient: 1, lines: [{ kind: "service", ref: 1, qty: 1 }] })).id, a = await make(), b = await make(), d = await make();
  for (const id of [a, b, d]) expect(await calls("due", id)).toEqual(["2027-01-05"]);
  await who.reception.do("bill.pay", { id: a, paise: 30_000, mode: "UPI" });
  expect((await calls("due", a)).length).toBe(1);
  await who.reception.do("bill.pay", { id: a, paise: 50_000, mode: "UPI" });
  await who.owner.do("bill.cancel", { id: b, why: "Made by mistake" });
  expect([await calls("due", a), await calls("due", b)]).toEqual([[], []]);
  // A finished visit makes the bill by the same way.
  const v = (await who.doctor.get("day")).visits.find((x) => x.patient === 5)?.id;
  await who.doctor.do("visit.finish", { id: v, area: "Jaw", skin: "No reaction" });
  expect(await calls("due", (await who.reception.get("visit", { id: v })).invoice ?? "")).toEqual(["2027-01-05"]);
  // Doctors see no money, so these calls are not counted for them.
  const before = (await who.doctor.get("home")).calls;
  await c.app.db.run("update follows set date = ? where kind = 'due'", TODAY);
  expect((await who.doctor.get("home")).calls).toBe(before);
  expect((await c.app.db.all("select 1 from follows f join patients p on p.id = f.patient where p.tenant is not null and f.kind in ('due','pack','member')")).length).toBe(0);
});
test("packages and memberships: the call before the end comes, moves and goes", async () => {
  await start();
  const plan = (await who.reception.get("catalogue")).plans.find((p) => p.name === "PRP, 3 sessions")?.id, sold = await who.reception.do("pack.sell", { patient: 1, plan });
  const k = (await who.reception.get("patient", { id: 1 })).packs[0]?.id ?? 0; // 240 days from today is 26-08-2027
  expect(await calls("pack", k)).toEqual(["2027-07-27"]);
  await who.owner.do("pack.extend", { id: k, to: "2027-09-26", why: "Was ill" });
  expect(await calls("pack", k)).toEqual(["2027-08-27"]);
  const visits = (await c.app.db.all<{ id: number }>("select id from appts order by id limit 3")).map((x) => x.id), use = async (n: number) => { await c.app.db.run("insert into pack_uses (pack, appt, at) values (?, ?, ?)", k, visits[n] ?? 0, c.app.now().at); await packUsed(c.app.db, k); };
  await use(0); await use(1);
  expect((await calls("pack", k)).length).toBe(1);
  await use(2);
  expect(await calls("pack", k)).toEqual([]);
  await c.app.db.run("update pack_uses set reversed = 'x' where pack = ?", k); await packUsed(c.app.db, k);
  expect(await calls("pack", k)).toEqual(["2027-08-27"]);
  await who.owner.do("bill.cancel", { id: sold.id, why: "Changed plans" });
  expect([await calls("pack", k), await calls("due", sold.id)]).toEqual([[], []]);
  // A short package is called 7 days before.
  await who.owner.do("plan.save", { name: "Short one", service: 5, sessions: 2, paise: 100_000, days: 30 });
  const short = (await who.reception.get("catalogue")).plans.find((p) => p.name === "Short one")?.id;
  await who.reception.do("pack.sell", { patient: 4, plan: short });
  const s = (await who.reception.get("patient", { id: 4 })).packs[0]?.id ?? 0;
  expect(await calls("pack", s)).toEqual(["2027-01-21"]);
  await who.owner.do("pack.refund", { id: s, why: "Moves away", mode: "UPI" });
  expect(await calls("pack", s)).toEqual([]);
  // Memberships.
  const j = await who.reception.do("member.join", { patient: 4, plan: 1 }), m = (await who.reception.get("members")).find((x) => x.patient === 4)?.id ?? 0;
  expect(await calls("member", m)).toEqual(["2027-01-21"]); // paid until 28-01-2027
  await who.reception.do("member.pause", { id: m });
  expect(await calls("member", m)).toEqual([]);
  await who.reception.do("member.pause", { id: m });
  expect(await calls("member", m)).toEqual(["2027-01-21"]);
  c.wait(20 * 24 * 60); for (const r of ["owner", "reception"] as Role[]) who[r] = await c.signIn(r);
  await who.reception.do("member.renew", { id: m });
  expect(await calls("member", m)).toEqual(["2027-02-20"]);
  await who.owner.do("bill.cancel", { id: j.id, why: "Made by mistake" });
  expect(await calls("member", m)).toEqual([]);
  await who.reception.do("member.cancel", { id: m, why: "Moves away" });
  expect(await calls("member", m)).toEqual([]);
});
test("Today names the newest request from the website, and the owner sets when someone is late", async () => {
  await start(); await c.app.db.run("delete from leads where source = 'Website'");
  expect(await who.reception.get("home")).toMatchObject({ request: null, requests: 0 });
  const add = (name: string, day: string | null, part: string) => c.app.db.run("insert into leads (name, mobile, interest, source, status, made, service, day, part) values (?,'00000 00000','','Website','new',?,3,?,?)", name, c.app.now().at, day, part);
  const a = await add("Asha Web", null, "");
  expect((await who.reception.get("home")).request).toEqual({ id: a, name: "Asha Web", what: "Laser hair removal", wish: "Any day" });
  await add("Binod Web", "2027-01-05", "Morning");
  expect(await who.owner.get("home")).toMatchObject({ requests: 2, request: { name: "Binod Web", wish: "Tue 05-01-2027, morning" } });
  expect(await who.doctor.get("home")).toMatchObject({ requests: 0, request: null });
  expect((await who.reception.get("me")).settings).toMatchObject({ lateCall: 15, lateMove: 30 });
  for (const x of [{ lateCall: 4 }, { lateMove: 121 }, { lateCall: 31 }]) expect(await code("owner", "settings.save", x)).toBe(400);
  await who.owner.do("settings.save", { lateCall: 10, lateMove: 20 });
  expect((await who.staff.get("me")).settings).toMatchObject({ lateCall: 10, lateMove: 20 });
});
test("one person's file holds the requests, calls and plans, and removing the person empties them", async () => {
  await start();
  const id = (await who.owner.do("patient.add", { name: "Never Came", mobile: "00000 99999", age: 50, gender: "F", source: "Google", notice: true })).id;
  await who.reception.do("ask.make", { to: 2, say: "WORDS one", patient: id });
  await c.app.db.run("insert into follows (patient, why, date, result, note) values (?, 'WORDS two', ?, 'later', 'WORDS three')", id, TODAY);
  await c.app.db.run("insert into nexts (patient, service, by, made) values (?, 5, 1, ?)", id, c.app.now().at);
  const f = (await who.owner.do("patient.file", { id })).html;
  for (const x of ["WORDS one", "WORDS two", "WORDS three", "What the doctor planned next"]) expect(f).toContain(x);
  await who.owner.do("patient.erase", { id, why: "Asked by letter" });
  expect(await waits("doctor")).toEqual([]);
  for (const t of ["asks", "follows", "nexts"]) expect(JSON.stringify(await c.app.db.all(`select * from ${t} where patient = ?`, id))).not.toContain("WORDS");
  expect(await c.app.db.all("select 1 from nexts where patient = ?", id)).toEqual([]);
});
test("a booking with a question about it can still be undone", async () => {
  await start();
  const b = await who.reception.do("visit.book", { patient: 1, service: 1, doctor: 1, date: "2027-01-19", start: 660 });
  await who.reception.do("ask.make", { to: 1, say: "Is this time right?", appt: b.id });
  await who.reception.do("undo", { id: b.undo });
  expect((await waits("owner"))[0]).toMatchObject({ appt: null, patientName: "Aarti Pawar" });
});
