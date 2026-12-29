import { afterEach, expect, test } from "bun:test";
import { acts, gets } from "../src/core/api";
import { rights } from "../src/core/access";
import { clinic, type Role } from "./help";

// The rules around the seven checks: who may call what, money, prescriptions, consent, sign-in and backups.

let c: Awaited<ReturnType<typeof clinic>>;
afterEach(() => c.stop());
const ROLES: Role[] = ["owner", "doctor", "reception", "staff", "tenant"];

test("every read and action is closed to each role without the right, and to anyone signed out", async () => {
  c = await clinic();
  const who = await Promise.all(ROLES.map(async (r) => [r, await c.signIn(r)] as const));
  for (const [kind, all] of [["get", gets], ["do", acts]] as const) for (const [name, d] of Object.entries(all)) {
    expect((await c.nobody.refused(kind, name)).code).toBe(401);
    for (const [r, p] of who) if (d.right && !rights(r).includes(d.right)) expect([name, r, (await p.refused(kind, name, { id: 1, patient: 1 })).code]).toEqual([name, r, 403]);
  }
  // No row is open to everyone by mistake.
  expect(Object.entries({ ...gets, ...acts }).filter(([, d]) => d.right === null).map(([n]) => n).sort()).toEqual(["ask.answer", "ask.close", "ask.coming", "ask.make", "ask.pass", "asks", "home", "me", "me.motion", "me.password", "undo"]);
});
test("treatment staff log a session, and only the doctor finishes it", async () => {
  c = await clinic();
  const staff = await c.signIn("staff"), doctor = await c.signIn("doctor"), v = (await staff.get("day")).visits.find((x) => x.status === "inroom"), id = v?.id;
  expect((await staff.refused("do", "session.log", { id, area: "Jaw", skin: "" })).say).toBe("Choose how the skin reacted.");
  await staff.do("session.log", { id, area: "Jaw", energy: "0.9 J", shots: "310", skin: "Mild redness", operator: 5 });
  expect((await staff.refused("do", "visit.finish", { id })).code).toBe(403);
  expect((await doctor.get("visit", { id })).record?.["area"]).toBe("Jaw");
  await doctor.do("visit.finish", { id, area: "Jaw", energy: "0.9 J", shots: "310", skin: "Other reaction", adverse: "Small blister. Cooled and dressed.", operator: 5 });
  expect((await doctor.get("patient", { id: 5 })).story.some((m) => m.detail.includes("Small blister"))).toBe(true);
  // Staff see today's treatments only, with the allergy and without a phone number.
  const day = JSON.stringify(await staff.get("day", { date: "2026-12-28" }));
  expect(JSON.parse(day).visits).toEqual([]);
  expect((await staff.get("visit", { id })).mobile).toBe("");
});
test("a treatment cannot start without consent, and a withdrawn consent stops the next one", async () => {
  c = await clinic();
  const doctor = await c.signIn("doctor"), reception = await c.signIn("reception"), day = (await reception.get("day")).visits, busy = day.find((v) => v.patient === 5), rutuja = day.find((v) => v.patient === 9);
  await doctor.do("visit.finish", { id: busy?.id, area: "Jaw", skin: "No reaction" });
  await reception.do("visit.arrive", { id: rutuja?.id });
  expect((await doctor.refused("do", "visit.start", { id: rutuja?.id })).say).toBe("Rutuja More has not signed the consent for Hydrafacial.");
  expect((await reception.refused("do", "consent.sign", { patient: 9, kind: "treatment", service: 5, signer: "Rutuja More", signature: "M8 60 L30 10 L40 90 L62 44" })).code).toBe(403);
  await doctor.do("consent.sign", { patient: 9, kind: "treatment", service: 5, signer: "Rutuja More", signature: "M8 60 L30 10 L40 90 L62 44" });
  const s = (await doctor.get("patient", { id: 9 })).consents[0];
  expect(s?.version).toBe(1);
  await doctor.do("consent.withdraw", { id: s?.id });
  expect((await doctor.refused("do", "visit.start", { id: rutuja?.id })).code).toBe(400);
  // Under 18 the guardian signs.
  expect((await doctor.refused("do", "consent.sign", { patient: 18, kind: "photo", signer: "Yash Mane", signature: "M8 60 L30 10 L40 90 L62 44" })).say).toBe("Under 18: the guardian signs.");
  expect((await doctor.refused("do", "photo.add", { patient: 9, area: "Face", angle: "Front", stage: "Before", data: "data:image/png;base64,aaaa" })).say).toContain("has not signed the consent for photos");
});
test("prescriptions: system of medicine, allergy, lock, versions and the registration number", async () => {
  c = await clinic();
  const owner = await c.signIn("owner"), doctor = await c.signIn("doctor"), graph = { type: "homeo", item: 1, name: "Graphites 200C", dose: "4 pills" };
  expect((await doctor.refused("do", "rx.make", { patient: 1, lines: [graph] })).say).toContain("Only a registered homeopath can prescribe it.");
  expect((await owner.refused("do", "rx.make", { patient: 7, lines: [graph] })).say).toBe("Graphites 200C contains lactose. Farhan Shaikh is allergic to it.");
  const first = await owner.do("rx.make", { patient: 7, lines: [graph], checked: true, follow: "2027-01-12" });
  const again = await owner.do("rx.make", { patient: 7, lines: [{ ...graph, dose: "2 pills" }], checked: true, fix: first.id });
  expect((await owner.get("rx", { id: again.id })).version).toBe(2);
  expect((await owner.get("rx", { id: first.id })).replaced).toBe(again.id);
  await expect(c.app.db.run("update rx set lines = '[]' where id = ?", again.id)).rejects.toThrow("locked");
  await c.app.db.run("update doctors set reg = '' where id = 2");
  expect((await doctor.refused("do", "rx.make", { patient: 1, lines: [{ type: "product", item: 8, name: "Sunscreen", dose: "Daily" }] })).say).toContain("registration number are missing");
});
test("money: discounts, part payments, advances, refunds and closing a package", async () => {
  c = await clinic();
  const desk = await c.signIn("reception"), owner = await c.signIn("owner"), L = (discount: number) => ({ patient: 1, lines: [{ kind: "service", ref: 1, qty: 1, discount }] });
  expect((await desk.refused("do", "bill.make", L(4_001))).say).toBe("Your login can give at most 5% off. Ask the owner.");
  const { id } = await desk.do("bill.make", L(4_000));
  expect((await desk.refused("do", "bill.pay", { id, paise: 76_001, mode: "UPI" })).say).toBe("Only ₹760 is due on this bill.");
  await desk.do("advance.take", { patient: 1, paise: 50_000, mode: "Cash" });
  const before = (await desk.get("money")).collected;
  await desk.do("bill.pay", { id, paise: 50_000, mode: "Advance" });
  expect((await desk.get("money")).collected).toBe(before); // the advance was counted when it came in
  await desk.do("bill.pay", { id, paise: 26_000, mode: "UPI" });
  expect((await desk.get("patient", { id: 1 })).advance).toBe(0);
  await owner.do("bill.refund", { id, paise: 6_000, mode: "UPI", why: "Waited too long" });
  const b = await owner.get("bill", { id });
  expect([b.due, b.paid, b.credit]).toEqual([0, 70_000, 6_000]);
  // Sagar paid ₹9,000 of ₹18,000 and used 1 of 6: ₹3,000 is used, ₹6,000 goes back.
  const k = (await owner.get("patient", { id: 21 })).packs[0], bill = (await owner.get("patient", { id: 21 })).bills.find((x) => x.what.includes("6 sessions"));
  expect((await owner.do("pack.refund", { id: k?.id, why: "Moves to another city", mode: "UPI" })).say).toBe("The package is closed. Return ₹6,000");
  expect((await owner.get("bill", { id: bill?.id })).due).toBe(0);
  // The ledger and the shelf agree for every batch.
  expect(await c.app.db.all("select b.id from batches b where b.qty <> (select coalesce(sum(qty), 0) from moves m where m.batch = b.id)")).toEqual([]);
});
test("a cancelled sale asks about the goods, and a restock goes to the same batch", async () => {
  c = await clinic();
  const owner = await c.signIn("owner"), { id } = await owner.do("bill.make", { patient: 1, lines: [{ kind: "product", ref: 8, qty: 8 }] });
  expect((await owner.refused("do", "bill.cancel", { id, why: "Wrong item" })).say).toBe("Say whether the goods came back to the shelf.");
  await owner.do("bill.cancel", { id, why: "Wrong item", restock: true });
  expect((await owner.get("item", { id: 8 })).batches.map((b) => b.qty)).toEqual([6, 15]);
});
test("a medicine sells only against a prescription, and the desk is told to ask, not what the allergy is", async () => {
  c = await clinic();
  const desk = await c.signIn("reception"), sell = (patient: number, ref: number) => desk.refused("do", "bill.make", { patient, lines: [{ kind: "product", ref, qty: 1 }], checked: true });
  expect((await sell(1, 3)).say).toContain("has no prescription for it from the last 90 days");
  expect((await sell(3, 9)).say).toBe("Ask the doctor before you sell this to Sunita Gaikwad.");
  expect((await sell(1, 4)).say).toBe("Treatments use this up. It is not for sale.");
});
test("an everyday step can be undone by the same person, until someone changes it", async () => {
  c = await clinic();
  const desk = await c.signIn("reception"), owner = await c.signIn("owner"), v = (await desk.get("day")).visits.find((x) => x.status === "booked");
  const u = await desk.do("visit.arrive", { id: v?.id });
  expect((await owner.refused("do", "undo", { id: u.undo })).code).toBe(400);
  await desk.do("undo", { id: u.undo });
  expect((await desk.get("visit", { id: v?.id })).status).toBe("booked");
  const b = await desk.do("visit.book", { patient: 1, service: 1, doctor: 1, date: "2027-01-19", start: 660 });
  await desk.do("visit.confirm", { id: b.id });
  expect((await desk.refused("do", "undo", { id: b.undo })).say).toBe("Someone has changed this since. It was not undone.");
});
test("enquiries become patients without retyping, and offers go only to those who agreed", async () => {
  c = await clinic();
  const desk = await c.signIn("reception"), kavya = (await desk.get("leads")).list.find((l) => l.name === "Kavya Rao");
  const r = await desk.do("lead.convert", { id: kavya?.id, age: 29, gender: "F", notice: true });
  expect((await desk.get("patient", { id: r.id })).mobile).toBe("00000 00101");
  const all = await desk.get("audience", { promo: false }), promo = await desk.get("audience", { promo: true });
  expect(promo.length).toBeLessThan(all.length);
  expect(promo.some((x) => x.name === "Aarti Pawar")).toBe(true);
  expect(promo.some((x) => x.name === "Kiran Shinde")).toBe(false);
});
test("sign-in: five wrong tries, the idle limit, and no other site may call", async () => {
  c = await clinic();
  for (let k = 0; k < 5; k++) await expect(c.signIn("reception", "wrong password")).rejects.toThrow("not right");
  await expect(c.signIn("reception")).rejects.toThrow("Too many wrong tries");
  c.wait(16);
  const desk = await c.signIn("reception");
  c.wait(14); await desk.get("home"); c.wait(14); await desk.get("home");
  c.wait(10); expect((await desk.raw("/api/get", { headers: { "x-quiet": "1" }, body: JSON.stringify({ name: "home" }) })).status).toBe(200);
  c.wait(6); expect((await desk.refused("get", "home")).code).toBe(401); // a quiet refresh did not count as use
  const d = await c.signIn("doctor");
  expect((await d.raw("/api/get", { headers: { "x-skin": "" }, body: "{}" })).status).toBe(403);
  expect((await d.raw("/api/get", { headers: { origin: "https://other.example" }, body: "{}" })).status).toBe(403);
});
test("a real clinic starts empty, asks for the setup code, and backs up every night", async () => {
  c = await clinic(false);
  const set = (o: object) => c.nobody.raw("/api/setup", { body: JSON.stringify({ name: "Asha Owner", login: "asha", password: "a long password", ...o }) });
  expect((await set({ code: "nope" })).status).toBe(403);
  expect((await set({ code: c.app.setupCode })).status).toBe(200);
  expect((await set({ code: c.app.setupCode })).status).toBe(403);
  const owner = await c.signIn("asha", "a long password");
  expect((await owner.get("patients")).n).toBe(0);
  expect((await owner.get("home")).setup.length).toBe(5);
  expect((await owner.raw("/api/backup-password", { body: JSON.stringify({ input: { password: "a backup password" } }) })).status).toBe(200);
  c.wait(24 * 60); await c.app.tick(); await c.app.tick();
  const again = await c.signIn("asha", "a long password"), b = (await again.get("setup")).backups;
  expect(b.map((x) => [x.how, Boolean(x.tested)])).toEqual([["nightly", true]]);
});
test("one person's data can be exported, and removed only after the record years", async () => {
  c = await clinic();
  const owner = await c.signIn("owner"), f = await owner.do("patient.file", { id: 6 });
  expect(f.html).toContain("Sneha Bhosale");
  expect((await owner.refused("do", "patient.erase", { id: 6, why: "Asked by letter" })).say).toContain("The clinic must keep this record until");
  const id = (await owner.do("patient.add", { name: "Never Came", mobile: "00000 99999", age: 50, gender: "F", source: "Google", notice: true })).id;
  await owner.do("patient.erase", { id, why: "Asked by letter" });
  expect((await owner.get("patients", { q: "Never", all: true })).list).toEqual([]);
  const csv = await owner.do("export", { what: "bills", from: "2026-12-01", to: "2026-12-29" });
  expect(csv.csv.split("\r\n")[0]).toContain("Bill,Date");
});
