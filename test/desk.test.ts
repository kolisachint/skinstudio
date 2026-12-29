import { expect, test } from "bun:test";
import type { Slip } from "../src/core/flow";
import { arriving, asksSay, asksShort, atDesk, clearsItself, deskLine, deskSteps, firstIn, offered, owes, passed, planPanel, planSay, seenAt, unfinishedFor, waitsFor, wished, wishOf } from "../src/web/steps";
import { clinic } from "./help";

// The rules behind reception's screens, without a screen.

const NOW = "2026-12-29", plan = (over: Partial<Slip> = {}): Slip => ({ id: 7, what: "Hydrafacial", service: 5, sessions: 4, date: "2027-01-05", today: false, doctor: 1, ...over });

test("a wish becomes the first free time in that part of the day", () => {
  const times = [615, 630, 645, 660, 690, 735, 750, 975, 990];
  expect(firstIn(times, "Morning")).toBe(630); expect(firstIn(times, "Afternoon")).toBe(735); expect(firstIn(times, "evening")).toBe(975); expect(firstIn(times, "")).toBe(630);
  expect(firstIn([870], "Morning")).toBeNull();
  expect(offered([600, 615, 630, 645, 660])).toEqual([600, 630, 660]); expect(offered([645, 870])).toEqual([645, 870]);
  expect(wishOf({ day: "2027-01-02", part: "Morning" })).toBe("Sat 02-01-2027, morning"); expect(wishOf({ day: null, part: "" })).toBe("Any day");
  expect(wished("Asks for another time: Sat 02-01-2027, morning")).toEqual({ day: "2027-01-02", part: "morning" });
  expect(wished("Asks for another time: Any day, evening")).toEqual({ day: null, part: "evening" }); expect(wished("Any other time")).toEqual({ day: null, part: "" });
});
test("the doctor's plan fills in the booking", () => {
  expect(planSay(plan())).toBe("Hydrafacial, 4 sessions, from 05-01-2027"); expect(planSay(plan({ sessions: 1 }))).toBe("Hydrafacial, on 05-01-2027"); expect(planSay(plan({ sessions: 1, date: NOW, today: true }))).toBe("Hydrafacial, today");
  expect(planPanel(3, plan(), NOW)).toEqual({ kind: "book", who: 3, plan: 7, service: 5, doctor: 1, date: "2027-01-05" });
  expect(planPanel(3, plan({ date: NOW, today: true }), NOW)).toEqual({ kind: "book", who: 3, plan: 7, service: 5, doctor: 1, walkin: true });
  expect(planPanel(3, plan({ date: "2026-12-20" }), NOW)).toEqual({ kind: "book", who: 3, plan: 7, service: 5, doctor: 1 });
  expect([clearsItself({ kind: "book", plan: plan() }), clearsItself({ kind: "missed", plan: null }), clearsItself({ kind: "care", plan: null })]).toEqual([true, true, false]);
});
test("the words under a name", () => {
  const a = { status: "booked", start: 645, coming: "" };
  expect(arriving(a, 650, 15)).toBe("10:45 AM"); expect(arriving(a, 660, 15)).toBe("15 minutes late"); expect(arriving(a, 790, 15)).toBe("2 hours late");
  expect(arriving({ ...a, status: "confirmed" }, 600, 15)).toBe("10:45 AM ✓"); expect(arriving({ ...a, coming: "Here about 11:10" }, 670, 15)).toBe("Here about 11:10");
  // "Here about 11:10" counts until 11:20. Words without a time stay.
  expect(arriving({ ...a, coming: "Here about 11:10" }, 679, 15)).toBe("Here about 11:10"); expect(arriving({ ...a, coming: "Here about 11:10" }, 680, 15)).toBe("35 minutes late");
  expect([passed({ start: 765, coming: "Here about 1:05" }, 790), passed({ start: 765, coming: "Here about 1:05" }, 795), passed({ start: 720, coming: "Here about 12:05" }, 735), passed({ start: 645, coming: "Stuck in traffic" }, 900)]).toEqual([false, true, true, false]);
  expect([asksShort(2, 1), asksShort(1, 0), asksShort(0, 1)]).toEqual(["3 requests for you", "1 question for you", "1 answer for you"]);
  expect(seenAt({ expected: 760 }, 700)).toBe("Seen about 12:40"); expect(seenAt({ expected: 700 }, 700)).toBe("Can be seen now");
  expect(asksSay(2, 1)).toBe("3 questions and answers for you"); expect(asksSay(1, 0)).toBe("1 question for you"); expect(asksSay(0, 2)).toBe("2 answers for you");
});
test("the desk shows what applies, in order", () => {
  expect(deskLine({ due: 60_000, refused: false, rx: 1, plan: true })).toBe("₹600 due"); expect(deskLine({ due: 0, refused: false, rx: 1, plan: true })).toBe("Prescription");
  expect(deskLine({ due: 0, refused: false, rx: 0, plan: true })).toBe("Next visit"); expect(deskLine({ due: 0, refused: false, rx: 0, plan: false })).toBe("Ready to go");
  expect(deskLine({ due: 0, refused: false, rx: 0, plan: false, waits: "Hydrafacial" })).toBe("Then Hydrafacial");
  const day = [{ id: 1, patient: 3, status: "done" }, { id: 2, patient: 3, status: "arrived" }, { id: 3, patient: 4, status: "inroom" }];
  expect([waitsFor(day, { id: 1, patient: 3 })?.id, waitsFor(day, { id: 3, patient: 4 })]).toEqual([2, undefined]);
  // Only the desk sends people home, so only the desk reads that nobody did.
  const left = [{ mine: true, status: "done" }, { mine: true, status: "inroom" }, { mine: false, status: "arrived" }];
  expect([unfinishedFor(left, true).length, unfinishedFor(left, false).length, unfinishedFor(left, true, false).length]).toEqual([3, 1, 2]);
  expect(deskSteps({ rx: 1, unprinted: 0, sell: 1, bills: 1, due: 1, plan: true })).toEqual([{ key: "print", done: true }, { key: "sell", done: false }, { key: "pay", done: false }, { key: "book", done: false }]);
  expect(deskSteps({ rx: 0, unprinted: 0, sell: 0, bills: 0, due: 0, plan: false })).toEqual([]);
  expect(owes([{ patient: 1, date: NOW, due: 100 }, { patient: 1, date: "2026-12-01", due: 900 }, { patient: 2, date: NOW, due: 5 }], 1, NOW)).toBe(100);
});
test("a patient who said no stops at the desk too, for reception and for the owner", async () => {
  const c = await clinic();
  try {
    const [desk, owner, doctor] = [await c.signIn("reception"), await c.signIn("owner"), await c.signIn("doctor")], v = (await desk.get("day")).visits.find((x) => x.patient === 8);
    await doctor.do("consent.refuse", { appt: v?.id, why: "Afraid of pain" });
    for (const p of [desk, owner]) expect((await p.get("day")).visits.filter(atDesk).map((x) => x.patient)).toContain(8);
    await desk.do("visit.away", { id: v?.id });
    expect((await desk.get("day")).visits.filter(atDesk).map((x) => x.patient)).not.toContain(8);
    expect(unfinishedFor((await doctor.get("day")).visits, false).every((x) => x.mine && x.status === "inroom")).toBe(true);
  } finally { await c.stop(); }
});
