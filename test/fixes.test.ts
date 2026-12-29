import { afterEach, beforeEach, expect, test } from "bun:test";
import { raise } from "../src/core/asks";
import { DEMO_CODE, DEMO_LINKS } from "../src/core/seed";
import { clinic, type Person, type Role } from "./help";

// What three people found when they walked through the finished app. Each test keeps one of these from coming back.

let c: Awaited<ReturnType<typeof clinic>>, desk: Person, doctor: Person, owner: Person, tenant: Person, staff: Person;
const ROLES: Role[] = ["owner", "doctor", "reception", "staff", "tenant"], DAY = "2026-12-29", NEXT = "2027-01-19", OK = { area: "Face", skin: "No reaction" }, SIGN = "M8 60 L30 10 L40 90 L62 44";
const LHR = 3, HYDRA = 5, PRP = 7, SPF = 8, MOIST = 9, cream = { type: "product", item: SPF, name: "Sunscreen SPF 50", dose: "Daily" };
const all = async () => { [owner, doctor, desk, staff, tenant] = await Promise.all(ROLES.map((r) => c.signIn(r))) as [Person, Person, Person, Person, Person]; };
beforeEach(async () => { c = await clinic(); await all(); await run("delete from asks"); });
afterEach(() => c.stop());
const rows = async (sql: string, ...p: (string | number)[]) => await c.app.db.all(sql, ...p);
const run = async (sql: string, ...p: (string | number)[]) => await c.app.db.run(sql, ...p);
const of = async (patient: number, who = desk, date = DAY) => { const v = (await who.get("day", { date })).visits.find((x) => x.patient === patient); if (!v) throw new Error(`No visit of ${patient}`); return v; };
const book = async (who: number, service: number, date = NEXT, over: object = {}) => { const d = service === 1 ? 1 : 2, t = (await desk.get("slots", { date, service, doctor: d, patient: who }))[0]?.times[0]; return (await desk.do("visit.book", { patient: who, service, doctor: d, date, start: t, ...over })).id; };
const calls = async (patient: number, kind = "book") => (await rows("select ref, why, date from follows where patient = ? and kind = ? and done is null order by id", patient, kind)).map((x) => [x["why"], x["date"]]);
const plans = async (patient: number) => (await rows("select service, sessions, date, status from nexts where patient = ? order by id", patient)).map((x) => [x["service"], x["sessions"], x["date"], x["status"]]);
const waits = async (p: Person) => (await p.get("asks")).waiting, say = async (p: Person, name: string, i: object) => (await p.refused("do", name, i)).say;
const free = async () => { for (const v of (await owner.get("day")).visits.filter((x) => x.status === "inroom" && x.doctor !== 3)) await owner.do("visit.finish", { id: v.id, ...OK }); };
/** A person with one treatment of today that is ready to be finished. */
const inRoom = async (patient: number, service: number, over: object = {}) => {
  await run("update doctors set off = '[]', stop = 1430 where id = 2"); await run("insert into settings (key, value) values ('close', '1435') on conflict (key) do update set value = '1435'");
  const v = await desk.do("visit.walkin", { patient, service, doctor: 2, ...over }); await doctor.do("visit.start", { id: v.id }); return v.id;
};

// ---------- packages and plans ----------
test("a package that is sold after the booking pays for the visits that are booked, and lets go of them when it is closed", async () => {
  const far = await book(15, HYDRA, "2027-07-27"), one = await book(15, HYDRA), plan = (await desk.get("catalogue")).plans.find((p) => p.service === HYDRA)?.id, pack = async (id: number) => (await rows("select pack from appts where id = ?", id))[0]?.["pack"] ?? null;
  expect([await pack(one), await pack(far)]).toEqual([null, null]);
  const sold = await desk.do("pack.sell", { patient: 15, plan }), k = (await desk.get("patient", { id: 15 })).packs[0]?.id ?? 0; // 180 days
  expect([await pack(one), await pack(far)]).toEqual([k, null]);
  // More time reaches the later visit, too.
  await owner.do("pack.extend", { id: k, to: "2027-12-31", why: "Was ill" }); expect(await pack(far)).toBe(k);
  await owner.do("bill.cancel", { id: sold.id, why: "Changed plans" }); expect([await pack(one), await pack(far)]).toEqual([null, null]);
  await desk.do("pack.sell", { patient: 15, plan }); expect(await pack(one)).toBeGreaterThan(k);
  await owner.do("pack.refund", { id: await pack(one), why: "Moves away", mode: "UPI" }); expect(await pack(one)).toBeNull();
  // Sold while the person sits in the room: the session is taken off, and there is no second bill.
  await free(); const now = await inRoom(15, HYDRA); await desk.do("pack.sell", { patient: 15, plan });
  expect((await doctor.do("visit.finish", { id: now, ...OK })).say).toContain("3 sessions left in the package");
  expect((await rows("select invoice from appts where id = ?", now))[0]?.["invoice"]).toBeNull();
});
test("a plan has its call from the moment it is written, and nobody has to tap anything for it", async () => {
  const pooja = await of(4), set = (over: object) => doctor.do("plan.set", { appt: pooja.id, service: HYDRA, sessions: 1, ...over });
  await set({}); expect(await calls(4)).toEqual([["Book Hydrafacial", "2026-12-30"]]);
  await set({ date: NEXT }); expect(await calls(4)).toEqual([["Book Hydrafacial", "2027-01-17"]]);
  const p = await set({ today: true }); expect(await calls(4)).toEqual([["Book Hydrafacial", "2026-12-30"]]);
  await doctor.do("plan.drop", { id: p.id }); expect(await calls(4)).toEqual([]);
  await set({ date: NEXT }); await book(4, HYDRA); expect(await calls(4)).toEqual([]);
});
test("a treatment that is planned after the prescription leaves the follow-up on the call list", async () => {
  const sneha = await of(6);
  await owner.do("rx.make", { patient: 6, lines: [cream], follow: "2027-01-12" });
  await owner.do("plan.set", { appt: sneha.id, service: HYDRA, sessions: 2 });
  expect((await calls(6)).sort()).toEqual([["Book Hydrafacial", "2026-12-30"], ["Follow-up visit is due. Book it", "2027-01-10"]]);
  // Another treatment instead changes nothing about the follow-up. A new date for the check itself replaces it.
  await owner.do("plan.set", { appt: sneha.id, service: LHR, sessions: 2 }); expect((await calls(6)).map((x) => x[0]).sort()).toEqual(["Book Laser hair removal", "Follow-up visit is due. Book it"]);
  await owner.do("plan.set", { appt: sneha.id, service: 1, sessions: 1, date: NEXT }); expect(await calls(6)).toEqual([["Book Consultation", "2027-01-17"]]);
});
test("a planned visit that is cancelled or missed and booked again uses the same plan, and one call is enough", async () => {
  const pooja = await of(4); await doctor.do("plan.set", { appt: pooja.id, service: HYDRA, sessions: 4, date: NEXT });
  const a = await book(4, HYDRA); expect(await plans(4)).toEqual([[HYDRA, 4, NEXT, "booked"]]);
  // Cancelled on the private page: one call for today, and it leads to the plan.
  const l = await desk.do("link.visit", { id: a });
  await c.nobody.raw("/api/web/do", { body: JSON.stringify({ key: l.key, code: l.code, step: "cancel" }) });
  expect([await calls(4, "cancelled"), (await calls(4)).length]).toEqual([[], 1]);
  expect((await desk.get("calls")).find((x) => x.patient === 4 && x.kind === "book")).toMatchObject({ why: expect.stringContaining("Offer a new time"), plan: { service: HYDRA, doctor: 2, sessions: 4 } });
  const b = await book(4, HYDRA); expect([await plans(4), await calls(4)]).toEqual([[[HYDRA, 4, NEXT, "booked"]], []]);
  c.wait(22 * 24 * 60); await all();
  await desk.do("visit.close", { id: b, as: "noshow" });
  await book(4, HYDRA, "2027-01-26"); expect([await plans(4), await calls(4, "missed")]).toEqual([[[HYDRA, 4, NEXT, "booked"]], []]);
});
test("a plan of four sessions goes on after the first, and a date at the end of a session moves the open plan", async () => {
  await free(); const pooja = await of(4), p = await doctor.do("plan.set", { appt: pooja.id, service: HYDRA, sessions: 4, today: true }), one = await inRoom(4, HYDRA, { plan: p.id });
  await doctor.do("visit.finish", { id: one, ...OK });
  expect([await plans(4), await calls(4)]).toEqual([[[HYDRA, 4, DAY, "booked"], [HYDRA, 3, null, "open"]], [["Book the next Hydrafacial, 3 sessions left", "2026-12-30"]]]);
  // Without a word about the plan, the next session still counts, and its date is the plan's date.
  const two = await inRoom(4, HYDRA); await doctor.do("visit.finish", { id: two, ...OK, next: NEXT });
  expect((await plans(4)).at(-1)).toEqual([HYDRA, 2, NEXT, "open"]);
  // The doctor planned already in the room. The date that is typed at the end is the newer word.
  const v = await inRoom(13, HYDRA); await doctor.do("plan.set", { appt: v, service: HYDRA, sessions: 3, date: "2027-02-02" }); await doctor.do("visit.finish", { id: v, ...OK, next: NEXT });
  expect([await plans(13), (await calls(13)).filter((x) => String(x[0]).includes("Hydra"))]).toEqual([[[HYDRA, 3, NEXT, "open"]], [["Book the next Hydrafacial", "2027-01-17"]]]);
});
test("a plan names a doctor who does the treatment", async () => {
  const sneha = await of(6); await owner.do("plan.set", { appt: sneha.id, service: LHR, sessions: 1 }); expect((await of(6)).plan?.doctor).toBe(2);
  await owner.do("plan.set", { appt: sneha.id, service: 1, sessions: 1 }); expect((await of(6)).plan?.doctor).toBe(1);
});

// ---------- requests ----------
test("the owner gets what only the owner can do. A doctor's own question stays with the doctor, unless that login is off", async () => {
  const problem = await raise(c.app.db, c.app.now(), { kind: "problem", by: 4, to: 2, say: "It itches", patient: 5 });
  expect([(await waits(owner)).length, (await waits(doctor)).length, (await owner.refused("do", "ask.close", { id: problem })).code]).toEqual([0, 1, 404]);
  await run("update users set active = 0 where id = 2"); expect((await waits(owner)).map((a) => a.id)).toEqual([problem]);
  await run("update users set active = 1 where id = 2");
  // A reaction: one card for each, and one does not close the other.
  await staff.do("session.log", { id: (await of(5)).id, area: "Jaw", skin: "Other reaction", adverse: "Blister" });
  const mine = (await waits(owner)).filter((a) => a.kind === "reaction"); expect([mine.length, mine[0]?.urgent]).toEqual([1, true]);
  await owner.do("ask.close", { id: mine[0]?.id }); expect([(await waits(owner)).length, (await waits(doctor)).filter((a) => a.kind === "reaction").length]).toEqual([0, 1]);
});
test("a reaction by mistake leaves nothing open, and a real one later warns again, once", async () => {
  const id = (await of(5)).id, log = (skin: string) => staff.do("session.log", { id, area: "Jaw", skin, adverse: "Blister" }), n = async () => [(await waits(doctor)).length, (await waits(owner)).length, (await calls(5, "reaction")).length];
  await log("Other reaction"); await log("Other reaction"); expect(await n()).toEqual([1, 1, 1]);
  await log("No reaction"); expect(await n()).toEqual([0, 0, 0]);
  await log("Other reaction"); expect(await n()).toEqual([1, 1, 1]);
  await doctor.do("ask.close", { id: (await waits(doctor))[0]?.id }); await doctor.do("visit.finish", { id, area: "Jaw", skin: "Other reaction", adverse: "Blister" }); expect((await n())[0]).toBe(0);
});
test("nobody can take back a warning before it was seen, and every closing is in the record", async () => {
  await staff.do("session.log", { id: (await of(5)).id, area: "Jaw", skin: "Other reaction", adverse: "Blister" });
  for (const a of (await staff.get("asks")).mine) expect(await say(staff, "ask.close", { id: a.id })).toBe("This stays until the person it is for has seen it.");
  await desk.do("till.close", { date: DAY, counted: 1 }); expect((await desk.refused("do", "ask.close", { id: (await desk.get("asks")).mine[0]?.id })).code).toBe(400);
  const h = await desk.do("ask.make", { to: 2, say: "Do you have a minute?" }); await desk.do("ask.close", { id: h.id });
  expect((await owner.get("audit", { q: "took back" }))[0]).toMatchObject({ who: "Kavita Sawant", what: "Took back a request to Dr. Rohan Kulkarni" });
});
test("a request that is taken back stays with the one who is on the way until they have seen it", async () => {
  const a = await staff.do("ask.make", { to: 2, say: "Please come" }); await doctor.do("ask.coming", { id: a.id }); await staff.do("ask.close", { id: a.id });
  expect([(await waits(doctor))[0], await doctor.get("home")]).toMatchObject([{ id: a.id, status: "closed", title: "No longer needed: Suresh asks for help", canAnswer: false }, { asks: 1, waiting: [{ id: a.id, urgent: false }] }]);
  expect((await staff.refused("do", "ask.close", { id: a.id })).code).toBe(400);
  await doctor.do("ask.close", { id: a.id }); expect([await waits(doctor), (await doctor.get("home")).asks]).toEqual([[], 0]);
});
test("whoever passes a question to reception cannot carry a diagnosis along, and does not learn which word it was", async () => {
  await owner.do("rx.make", { patient: 8, lines: [cream], diagnosis: "Folliculitis" });
  const a = await doctor.do("ask.make", { to: 5, say: "Folliculitis on the left leg, go gently", patient: 8 }), r = await say(staff, "ask.pass", { id: a.id, to: "reception" });
  expect(r).toBe("Something in this question is not for reception. Answer it yourself, or give it to a doctor."); expect((await staff.refused("do", "ask.pass", { id: a.id, to: 1 })).code).toBe(200);
  // Staff learn nothing about somebody whom they do not treat today.
  const q = await desk.do("ask.make", { to: 5, say: "Do you know this person?", patient: 3 });
  expect((await staff.refused("do", "ask.answer", { id: q.id, say: "Is it fragrance?" })).code).toBe(200);
  // Nobody but the asker has this job.
  const b = await desk.do("ask.make", { to: 2, say: "Who has the key?" }); expect(await say(doctor, "ask.pass", { id: b.id, to: "reception" })).toBe("Nobody else with this job is here. Choose someone else.");
});
test("the words that reception reads elsewhere are checked, too", async () => {
  const why = "Reception reads this too. Write it without the allergy or the diagnosis.", sneha = await book(6, 1);
  expect(await say(owner, "call.add", { patient: 3, date: NEXT, why: "Ask about the eczema" })).toBe(why);
  expect(await say(owner, "visit.close", { id: sneha, as: "cancelled", why: "Acne is worse" })).toBe(why);
  expect(await say(tenant, "referral.send", { patient: 24, agreed: true, say: "Laser for warts" })).toBe(why);
  await desk.do("visit.close", { id: sneha, as: "cancelled", why: "Acne is worse" }); await owner.do("call.add", { patient: 3, date: NEXT, why: "Ask how it goes" });
  expect((await owner.get("audit", { q: "Added a call" })).length).toBe(1);
});
test("when somebody leaves, what waits for them goes to the others or to the owner", async () => {
  const p = await raise(c.app.db, c.app.now(), { kind: "problem", by: 4, to: 2, say: "It itches", patient: 5 }), h = await desk.do("ask.make", { to: "staff", say: "Please bring gel" }), me = { id: 5, name: "Suresh Patil", login: "staff", role: "staff" };
  await staff.do("ask.coming", { id: h.id }); await owner.do("user.save", { ...me, active: false });
  expect((await waits(owner)).map((a) => [a.id, a.status])).toEqual([[h.id, "open"]]);
  await run("update appts set status = 'cancelled' where doctor = 2 and date >= ? and status in ('booked','confirmed','arrived','inroom')", DAY);
  const d = (await owner.get("team")).find((x) => x.id === 2)?.doctor; await owner.do("user.save", { ...d, id: 2, name: "Dr. Rohan Kulkarni", login: "doctor", role: "doctor", active: false });
  expect((await waits(owner)).map((a) => a.id).sort()).toEqual([p, h.id].sort());
});
test("one yes is for the quantity that was asked, closes with the sale, and ends when the allergies change", async () => {
  const sell = (qty: number, more: object[] = []) => desk.refused("do", "bill.make", { patient: 3, lines: [{ kind: "product", ref: MOIST, qty }, ...more] }), ask = async (qty?: number) => { const a = await desk.do("ask.sale", { patient: 3, item: MOIST, ...(qty ? { qty } : {}) }); await doctor.do("ask.answer", { id: a.id, yes: true }); return a.id; };
  const a = await ask(); expect([(await sell(2)).say, (await sell(1, [{ kind: "product", ref: MOIST, qty: 1 }])).code]).toEqual(["Dr. Rohan allowed 1 × Barrier moisturiser. Ask again for more.", 400]);
  expect((await sell(1)).code).toBe(200); expect([(await desk.get("asks")).mine, (await rows("select status from asks where id = ?", a))[0]]).toEqual([[], { status: "closed" }]);
  const b = await desk.do("ask.sale", { patient: 3, item: MOIST, qty: 3 }); expect((await waits(doctor))[0]?.title).toBe("May Sunita have 3 × Barrier moisturiser?"); await doctor.do("ask.answer", { id: b.id, yes: true }); expect((await sell(3)).code).toBe(200);
  await ask(); await doctor.do("patient.asked", { id: 3, allergies: ["Fragrance", "Latex"] }); expect((await sell(1)).code).toBe(400);
  expect((await owner.get("audit", { q: "allergies changed" })).length).toBe(1);
});
test("a bill that nobody paid is cancelled, not refunded", async () => {
  const { id } = await desk.do("bill.make", { patient: 1, lines: [{ kind: "service", ref: 1, qty: 1 }] }); await desk.do("ask.refund", { invoice: id, say: "Made twice" });
  expect((await waits(owner))[0]?.title).toBe(`Cancel bill ${id}`); await desk.do("bill.pay", { id, paise: 100, mode: "UPI" }); expect((await waits(owner))[0]?.title).toBe(`Refund for bill ${id}`);
});

// ---------- safety and privacy ----------
test("supplies that the patient does not tolerate are named, and nobody finishes without having checked", async () => {
  await free(); const id = await inRoom(11, PRP), rec = { id, area: "Scalp", skin: "No reaction" }, no = "PRP kit contains latex. Lata Kamble is allergic to it. Check this with the patient first.";
  for (const p of [staff, doctor]) expect((await p.get("visit", { id })).prep).toEqual([{ name: "PRP kit", qty: 1, warn: "Contains latex" }]);
  expect((await desk.get("visit", { id })).prep).toEqual([]);
  expect(await say(staff, "session.log", rec)).toBe(no); await staff.do("session.log", { ...rec, checked: true });
  expect(await say(doctor, "visit.finish", rec)).toBe(no); await doctor.do("visit.finish", { ...rec, checked: true });
  expect((await owner.get("audit", { q: "allergy checked" })).map((l) => l.what)).toEqual(["Finished Lata Kamble, PRP, allergy checked for PRP kit", "Logged the session of Lata Kamble, allergy checked for PRP kit"]);
  expect((await staff.get("visit", { id: (await of(5)).id })).prep.every((x) => x.warn === "")).toBe(true);
});
test("treatment staff see that a first visit was never asked about allergies, and reception does not", async () => {
  await run("update patients set asked = null where id = 9"); const id = (await of(9)).id; await run("update appts set status = 'cancelled' where patient = 9 and status = 'done'");
  expect([await staff.get("visit", { id }), await desk.get("visit", { id })].map((v) => [v.firstVisit, v.asked])).toEqual([[true, null], [false, null]]);
  expect((await doctor.get("rxStart", { patient: 9 })).asked).toBeNull(); await doctor.do("patient.asked", { id: 9, allergies: [] });
  expect([(await staff.get("visit", { id })).asked, (await doctor.get("rxStart", { patient: 9 })).asked]).toEqual(Array(2).fill({ at: `${DAY}T11:40`, by: "Dr. Rohan" }));
});
test("reception cannot work out an allergy from the stock, and prices stay with those who handle money", async () => {
  const s = async (p: Person) => [(await p.get("stock")).find((x) => x.id === MOIST)?.contains, (await p.get("item", { id: MOIST })).contains];
  expect([await s(desk), await s(owner)]).toEqual([[[], []], [["Fragrance"], ["Fragrance"]]]);
  await owner.do("settings.save", { receptionAllergies: true }); expect(await s(desk)).toEqual([["Fragrance"], ["Fragrance"]]);
  expect([(await staff.get("stock")).every((x) => x.buy === 0), (await owner.get("stock")).some((x) => x.buy > 0)]).toEqual([true, true]);
  const id = (await of(8)).id, packs = async (p: Person) => [(await p.get("visit", { id })).pack, ...(p === staff ? [] : (await p.get("patient", { id: 8 })).packs)].map((k) => Object.keys(k ?? {}).filter((x) => x === "paise" || x === "invoice").length);
  expect([await packs(doctor), await packs(staff), await packs(desk)]).toEqual([[0, 0], [0], [2, 2]]);
});
test("who reads a file and who prints a prescription stands in the record, once a day and without the screen's help", async () => {
  const n = async (q: string) => (await owner.get("audit", { q })).length;
  await desk.get("patient", { id: 3 }); await desk.get("patient", { id: 3 }); await desk.do("patient.opened", { id: 3 }); await doctor.get("patient", { id: 3 }); expect(await n("Opened the file of Sunita")).toBe(2);
  const rx = (await rows("select id from rx where patient = 3"))[0]?.["id"]; await desk.do("desk.printed", { id: rx }); expect(await n("Printed a prescription of Sunita")).toBe(1);
  expect([(await doctor.refused("do", "desk.printed", { id: rx })).code, (await desk.refused("do", "desk.printed", { id: (await rows("select id from rx where patient = 24"))[0]?.["id"] })).code]).toEqual([403, 404]);
});
test("the words about a tenant doctor's patient stay out of the owner's record, also when searched for", async () => {
  const v = await tenant.do("visit.book", { patient: 25, service: 1, doctor: 3, date: NEXT, start: 660 }); await tenant.do("visit.close", { id: v.id, as: "cancelled", why: "SECRET pregnancy" });
  const seen = async () => JSON.stringify([await owner.get("audit"), await owner.get("patient", { id: 25 }), (await owner.do("patient.file", { id: 25 })).html]);
  expect(await seen()).not.toContain("SECRET"); expect(await owner.get("audit", { q: "secret" })).toEqual([]); expect((await owner.get("audit", { q: "Cancelled: Isha" })).length).toBe(1);
  await owner.do("settings.save", { ownerTenantNotes: true }); expect(await seen()).toContain("SECRET");
});
test("removing a person takes the name out of the stock list, the lists of a sent patient, and the last steps", async () => {
  const id = (await tenant.do("patient.add", { name: "Never Came", mobile: "00000 99999", age: 50, gender: "F", source: "Google", notice: true })).id, own = (await owner.do("patient.add", { name: "Only Stock", mobile: "00000 99998", age: 50, gender: "F", source: "Google", notice: true })).id;
  await tenant.do("referral.send", { patient: id, agreed: true, say: "Laser" });
  await desk.do("bill.make", { patient: own, lines: [{ kind: "product", ref: SPF, qty: 1 }] }); const a = await desk.do("visit.book", { patient: own, service: 1, doctor: 1, date: NEXT, start: 660 }); await desk.do("visit.close", { id: a.id, as: "cancelled", why: "Never Mind" });
  await owner.do("patient.erase", { id, why: "Asked by letter" }); c.wait(4 * 365 * 24 * 60); await all(); await run("update undos set at = ?", c.app.now().ms); await owner.do("patient.erase", { id: own, why: "Asked by letter" });
  for (const t of ["patients", "leads", "referrals", "moves", "undos", "appts", "asks"]) expect([t, /Never Came|Only Stock|Never Mind/.test(JSON.stringify(await rows(`select * from ${t}`)))]).toEqual([t, false]);
  expect((await rows("select count(*) n from moves where why like 'Sold to %'"))[0]?.["n"]).toBe(0);
});
test("only one's own kind of link can be closed, and the exported consent names its treatment", async () => {
  const bill = await desk.do("link.bill", { id: (await desk.get("money")).made[0]?.id }), id = (await rows("select max(id) as id from links"))[0]?.["id"]; expect(bill.key.length).toBe(43);
  expect((await doctor.refused("do", "link.close", { id })).code).toBe(404); await desk.do("link.close", { id });
  expect((await owner.do("patient.file", { id: 8 })).html).toContain("Treatment: Laser hair removal");
});

// ---------- the desk and the day ----------
test("a walk-in hears the time that the card shows, after breaks and people who are booked before", async () => {
  // Dr. Ananya: Sneha until 12:00 or later, Farhan waits, Imran is booked at 1 PM, lunch is at 2 PM.
  const r = await desk.do("visit.walkin", { patient: 15, service: 1, doctor: 1 }), v = await of(15), clock = (t: number) => `${((Math.floor(t / 60) + 11) % 12) + 1}:${String(t % 60).padStart(2, "0")} ${t < 720 ? "AM" : "PM"}`, at = v.expected ?? 0;
  expect(r.say).toEndWith(`Free at about ${clock(at)}`); const farhan = await of(7); expect(at).toBeGreaterThanOrEqual((farhan.expected ?? 0) + farhan.mins);
  await owner.do("doctor.late", { mins: 0 }); await run("insert into blocks (doctor, date, start, mins, why) values (1, ?, 700, 200, 'Out')", DAY); expect((await of(15)).expected).toBeGreaterThanOrEqual(900);
});
test("home counts what needs a new time and what is ready, and a hidden person's room is not free", async () => {
  expect(await desk.get("home")).toMatchObject({ blocked: null, ready: 0, waiting: [] });
  await doctor.do("block.add", { doctor: 2, date: DAY, start: 975, mins: 105, why: "Leave" }); expect([(await desk.get("home")).blocked, (await doctor.get("home")).blocked]).toEqual([{ doctor: 2, n: 2 }, null]);
  await staff.do("session.log", { id: (await of(5)).id, ...OK }); expect([(await doctor.get("home")).ready, (await owner.get("home")).ready, (await desk.get("home")).ready]).toEqual([1, 0, 0]);
  const room = (await of(6)).room; expect([(await staff.get("day")).busy, (await desk.get("day")).busy, (await tenant.get("day")).busy]).toEqual([[room], [], []]);
});
test("a patient can still say no in the room, until the session is written down", async () => {
  const v = await of(5); await doctor.do("consent.refuse", { appt: v.id, why: "Too much pain" }); expect(await of(5)).toMatchObject({ status: "cancelled", refused: true });
  await run("update appts set status = 'inroom' where id = ?", v.id); await staff.do("session.log", { id: v.id, ...OK }); expect(await say(doctor, "consent.refuse", { appt: v.id, why: "Too much pain" })).toBe("The session is written down already. Finish the visit.");
});
test("cash that the owner paid out is not expected in the drawer", async () => {
  const { id } = await desk.do("bill.make", { patient: 1, lines: [{ kind: "service", ref: 1, qty: 1 }] }); await desk.do("bill.pay", { id, paise: 80_000, mode: "Cash" });
  const before = (await desk.get("money")).cash; await owner.do("expense.add", { kind: "expense", category: "Supplies", paise: 30_000, mode: "Cash", date: DAY }); await owner.do("expense.add", { kind: "expense", category: "Supplies", paise: 5_000, mode: "UPI", date: DAY });
  expect(await desk.get("money")).toMatchObject({ cash: before - 30_000, out: 30_000 }); expect((await desk.do("till.close", { date: DAY, counted: before - 30_000 })).off).toBe(0);
});
test("a membership of the demo that ends soon is a call", async () => { expect((await desk.get("calls")).find((x) => x.kind === "member")).toMatchObject({ patient: 22 }); });
test("a new person in the demo signs in with the demo password and stands on the first page", async () => {
  await owner.do("user.save", { name: "Test Helper", login: "helper", role: "staff" }); expect((await (await c.signIn("helper")).get("me")).mustChange).toBe(false);
  const s = await (await c.nobody.raw("/api/state", { body: "{}" })).json() as { demo: { logins: { login: string }[] } }; expect(s.demo.logins.map((l) => l.login)).toEqual(["owner", "doctor", "reception", "staff", "tenant", "helper"]);
});

// ---------- the server's door ----------
test("a hundred wrong passwords at the same moment are still only five tries", async () => {
  const tries = await Promise.all(Array.from({ length: 100 }, () => c.nobody.raw("/api/login", { body: JSON.stringify({ login: "reception", password: "wrong password" }) }).then((r) => r.status)));
  expect(tries.filter((x) => x === 401).length).toBe(5); expect((await owner.get("audit", { q: "is locked for 15 minutes" })).length).toBe(1);
  // Signing in the right way leaves nothing behind that counts.
  for (let k = 0; k < 40; k++) await c.signIn("doctor");
  const web = await Promise.all(Array.from({ length: 60 }, () => c.nobody.raw("/api/web/open", { body: JSON.stringify({ key: DEMO_LINKS.visit, code: DEMO_CODE }) }).then((r) => r.status))); expect(web.filter((x) => x === 200).length).toBe(30);
});
test("a body that is longer than it says is stopped on the way", async () => {
  let sent = 0;
  const more = new ReadableStream<Uint8Array>({ pull: async (q) => { if (sent > 40_000_000) q.close(); else { sent += 1_000_000; q.enqueue(new Uint8Array(1_000_000).fill(32)); } } });
  const r = await c.app.answer(new Request("http://localhost/api/login", { method: "POST", headers: { "x-skin": "1" }, body: more, duplex: "half" } as RequestInit)); expect([r.status, sent < 5_000_000]).toEqual([400, true]);
});

// The second round.
test("nobody learns a name of the other practice by asking whether a time is free", async () => {
  const ask = (patient: number, doctor: number) => ({ patient, service: 1, doctor, date: DAY, start: 735 });
  expect((await tenant.refused("get", "clash", ask(8, 3))).code).toBe(404); expect((await doctor.refused("get", "clash", ask(24, 1))).code).toBe(404);
  expect((await desk.get("clash", ask(8, 1))).why).toContain("Neha Jadhav");
});
test("the stock list tells treatment staff what happened, and names only today's treatment patients", async () => {
  await desk.do("bill.make", { patient: 17, lines: [{ kind: "product", ref: SPF, qty: 1 }] });
  const said = (await Promise.all([4, 6, 7, SPF].map((id) => staff.get("item", { id })))).flatMap((x) => x.moves.map((m) => m.why)).join(" ");
  expect(said).not.toContain("Sunita Gaikwad"); expect(said).not.toContain("Deepa Iyer"); expect(said).toContain("Used in a visit");
  expect((await owner.get("item", { id: SPF })).moves.map((m) => m.why).join(" ")).toContain("Sold to Deepa Iyer");
});
test("only the owner reads what a treatment uses up, and reception not from a visit either", async () => {
  expect((await owner.get("me")).services.some((s) => s.uses.length)).toBe(true);
  for (const p of [doctor, desk, staff, tenant]) expect((await p.get("me")).services.every((s) => s.uses.length === 0)).toBe(true);
  const id = (await desk.get("day")).visits.find((v) => v.service === HYDRA)?.id; expect((await desk.get("visit", { id })).uses).toEqual([]);
});
test("removing a person also clears an enquiry that was never joined to them", async () => {
  await desk.do("lead.save", { name: "zed erase", mobile: "00000 00991", interest: "Hydrafacial", source: "WhatsApp", next: NEXT });
  const id = (await owner.do("patient.add", { name: "Zed Erase", mobile: "0000000991", age: 40, gender: "F", source: "Google", notice: true })).id;
  await owner.do("patient.erase", { id, why: "Asked by letter" });
  expect(JSON.stringify(await rows("select * from leads"))).not.toMatch(/zed erase/i);
});
