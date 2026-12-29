import { afterAll, beforeAll, expect, test } from "bun:test";
import { clinic, type Person, type Role } from "./help";

// The seven acceptance checks from the spec, through the real server.

let c: Awaited<ReturnType<typeof clinic>>;
const who = {} as Record<Role, Person>;
beforeAll(async () => { c = await clinic(); for (const r of ["owner", "doctor", "reception", "staff", "tenant"] as const) who[r] = await c.signIn(r); });
afterAll(() => c.stop());
const FINISH = { area: "Legs", skin: "No reaction" };
const NEHA = 8, LHR = 3;

test("1. A 6-session package at ₹18,000 with ₹10,000 paid shows ₹8,000 due, and 5 sessions stay after one", async () => {
  const { reception, doctor } = who, plan = (await reception.get("catalogue")).plans.find((p) => p.name === "Laser hair removal, 6 sessions");
  const p = (await reception.do("patient.add", { name: "Test Person", mobile: "00000 77777", age: 30, gender: "F", source: "Walk-in", notice: true })).id;
  const sold = await reception.do("pack.sell", { patient: p, plan: plan?.id });
  await reception.do("bill.pay", { id: sold.id, paise: 1_000_000, mode: "UPI" });
  const bill = await reception.get("bill", { id: sold.id });
  expect([bill.total, bill.paid, bill.due]).toEqual([1_800_000, 1_000_000, 800_000]);
  // Rohan is busy with Vikram until he finishes, then the session starts.
  const today = (await doctor.get("day")).visits, busy = today.find((v) => v.short === "Dr. Rohan" && v.status === "inroom");
  await doctor.do("visit.finish", { id: busy?.id, ...FINISH });
  await doctor.do("consent.sign", { patient: p, kind: "treatment", service: LHR, signer: "Test Person", signature: "M8 60 L30 10 L40 90 L62 44" });
  const v = await reception.do("visit.walkin", { patient: p, service: LHR });
  await doctor.do("visit.start", { id: v.id });
  const done = await doctor.do("visit.finish", { id: v.id, ...FINISH });
  expect(done.say).toContain("5 sessions left");
  const k = (await reception.get("patient", { id: p })).packs[0];
  expect(k && k.total - k.used).toBe(5);
});
test("2. Finishing the same session twice deducts only once", async () => {
  const { doctor, reception } = who, v = (await reception.get("day")).visits.find((x) => x.patient === NEHA);
  await doctor.do("visit.start", { id: v?.id });
  const both = await Promise.all([1, 2].map(() => doctor.refused("do", "visit.finish", { id: v?.id, ...FINISH })));
  expect(both.map((x) => x.code).sort()).toEqual([200, 400]);
  expect((await doctor.refused("do", "visit.finish", { id: v?.id, ...FINISH })).say).toBe("This session is already finished. Nothing was deducted again.");
  expect((await reception.get("patient", { id: NEHA })).packs[0]?.used).toBe(1);
});
test("3. Stock leaves the earlier batch first, and expired stock cannot be sold", async () => {
  const { reception, owner } = who, SPF = 8, THUJA = 3;
  await reception.do("bill.make", { patient: 1, lines: [{ kind: "product", ref: SPF, qty: 7 }] });
  const b = (await owner.get("item", { id: SPF })).batches;
  expect(b.map((x) => [x.no, x.qty])).toEqual([["SF-219", 14]]); // 6 from SF-201, then 1
  const thuja = await owner.get("item", { id: THUJA });
  expect(thuja.batches[0]?.dead).toBe(true);
  expect(thuja.usable).toBe(8);
  const r = await reception.refused("do", "bill.make", { patient: 7, lines: [{ kind: "product", ref: THUJA, qty: 9 }] });
  expect(r.say).toBe("Only 8 bottles of Thuja 30C drops can be used. Expired stock is blocked.");
  await reception.do("bill.make", { patient: 7, lines: [{ kind: "product", ref: THUJA, qty: 1 }] });
  const after = (await owner.get("item", { id: THUJA })).batches;
  expect(after.map((x) => x.qty)).toEqual([3, 7]);
});
test("4. Two bookings cannot overlap for the same doctor, room or machine", async () => {
  const { reception, owner } = who, date = "2027-01-19"; // a Tuesday
  await reception.do("visit.book", { patient: 1, service: LHR, doctor: 2, date, start: 660 });
  const at = (over: object) => reception.refused("do", "visit.book", { patient: 4, service: 5, doctor: 2, date, start: 675, ...over });
  expect((await at({})).say).toBe("Dr. Rohan is with Aarti Pawar until 11:45 AM.");
  // A second doctor who may do lasers, to reach the room and the machine.
  const me = (await owner.get("team")).find((x) => x.id === 1);
  await owner.do("user.save", { id: 1, name: me?.name, login: "owner", role: "owner", short: "Dr. Ananya", qual: "BHMS", reg: "SAMPLE-0001", system: "homeopathy", does: [1, 2, 3, 4], off: ["Sunday"], start: 600, stop: 1140, tone: "coral" });
  expect((await at({ doctor: 1, service: LHR })).say).toBe("The Diode laser is in use for Aarti Pawar until 11:45 AM.");
  expect((await at({ doctor: 1, service: 4 })).say).toBe("The laser room has Aarti Pawar until 11:45 AM.");
  expect((await at({ doctor: 1, service: 1, patient: 1 })).say).toContain("already has a visit");
  expect((await at({ start: 705 })).code).toBe(200);
  // Two people who book the same time at the same moment: one gets it.
  const race = await Promise.all([10, 14, 17].map((patient) => reception.refused("do", "visit.book", { patient, service: 1, doctor: 1, date, start: 900 })));
  expect(race.filter((x) => x.code === 200).length).toBe(1);
});
test("5. Reception reads no clinical notes, and a tenant doctor no other doctor's patients, even by calling the server", async () => {
  const { reception, tenant, doctor, owner } = who;
  const p = await reception.get("patient", { id: 3 }), text = JSON.stringify([p, await reception.get("day"), await reception.get("patients", { q: "Sunita" })]);
  for (const secret of ["Itching", "Eczema", "Fragrance", "Graphites", "Cotton clothes"]) expect(text).not.toContain(secret);
  expect(JSON.stringify(await owner.get("patient", { id: 3 }))).toContain("Itching");
  for (const [n, i] of [["rx", { id: 2 }], ["rxStart", { patient: 3 }], ["photo", { id: 1 }], ["report", {}], ["audit", {}], ["team", {}]] as const) expect((await reception.refused("get", n, i)).code).toBe(403);
  expect((await tenant.refused("get", "patient", { id: 3 })).code).toBe(404);
  expect((await tenant.refused("get", "rx", { id: 2 })).code).toBe(404);
  expect((await tenant.refused("get", "rxStart", { patient: 3 })).code).toBe(404);
  expect((await tenant.refused("get", "visit", { id: (await owner.get("day")).visits.find((v) => v.patient === 3)?.id })).code).toBe(404);
  expect((await tenant.refused("get", "photo", { id: 1 })).code).toBe(404);
  expect((await tenant.refused("get", "money")).code).toBe(403);
  expect((await tenant.get("patients", { q: "" })).list.map((x) => x.id).sort()).toEqual([19, 24, 25]);
  expect((await tenant.get("day")).visits.every((v) => v.doctor === 3)).toBe(true);
  // And the clinic does not read the tenant's notes.
  expect((await doctor.refused("get", "patient", { id: 24 })).code).toBe(404);
  expect(JSON.stringify(await owner.get("patient", { id: 24 }))).not.toContain("Warts");
  expect((await c.nobody.refused("get", "patients")).code).toBe(401);
});
test("6. A cancelled bill keeps its number and stands in the record", async () => {
  const { reception, owner } = who, made = await reception.do("bill.make", { patient: 5, lines: [{ kind: "service", ref: 1, qty: 1 }] });
  await reception.do("bill.pay", { id: made.id, paise: 30_000, mode: "Cash" });
  expect((await reception.refused("do", "bill.cancel", { id: made.id, why: "Entered twice" })).code).toBe(403);
  expect((await owner.refused("do", "bill.cancel", { id: made.id, why: "" })).say).toBe("Give a reason first.");
  await owner.do("bill.cancel", { id: made.id, why: "Entered twice", mode: "Cash" });
  const b = await owner.get("bill", { id: made.id });
  expect([b.id, Boolean(b.cancelled), b.due, b.paid]).toEqual([made.id, true, 0, 0]);
  expect((await owner.get("audit", { q: made.id })).some((l) => l.what.startsWith(`Cancelled ${made.id}: Entered twice`) && l.who === "Dr. Ananya Deshmukh")).toBe(true);
  const next = await reception.do("bill.make", { patient: 5, lines: [{ kind: "service", ref: 1, qty: 1 }] });
  expect(Number(next.id.slice(4))).toBe(Number(made.id.slice(4)) + 1);
  await expect(c.app.db.run("delete from invoices where id = ?", made.id)).rejects.toThrow("not deleted");
  await expect(c.app.db.run("update audit set what = 'x'")).rejects.toThrow("cannot be changed");
});
test("7. A backup restores, with photos", async () => {
  const { owner } = who, before = await owner.get("photo", { id: 1 }), file = ((await (await owner.raw("/api/backup", { body: "{}" })).json()) as { file: string }).file;
  const extra = await owner.do("patient.add", { name: "After Backup", mobile: "00000 88888", age: 40, gender: "M", source: "Google", notice: true });
  expect((await owner.get("patient", { id: extra.id })).name).toBe("After Backup");
  const wrong = await owner.raw("/api/restore", { headers: { "x-backup-file": file, "x-backup-password": "not the password" } });
  expect(((await wrong.json()) as { error: string }).error).toBe("The backup password is wrong, or the file is damaged.");
  expect((await owner.get("patient", { id: extra.id })).name).toBe("After Backup"); // a failed restore changes nothing
  const r = await owner.raw("/api/restore", { headers: { "x-backup-file": file } });
  expect(r.status).toBe(200);
  expect((await owner.refused("get", "patient", { id: extra.id })).code).toBe(404);
  expect(await owner.get("photo", { id: 1 })).toEqual(before);
  expect((await owner.get("setup")).backups[0]?.tested).toBeTruthy();
  // The file on the disk shows nothing to someone who finds it.
  const bytes = Buffer.from(await (await owner.raw(`/api/backup/${file}`, { method: "GET" })).arrayBuffer());
  expect(bytes.includes("SQLite format")).toBe(false);
  expect(bytes.includes("Sunita")).toBe(false);
  expect((await c.signIn("doctor").then((d) => d.raw(`/api/backup/${file}`, { method: "GET" }))).status).toBe(403);
});
