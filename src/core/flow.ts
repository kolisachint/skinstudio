import type { Db, Id } from "./kit";

// What carries a visit from one person to the next: calls, the doctor's plan, the desk, lateness and the evening list.

export type CallKind = "care" | "book" | "missed" | "move" | "cancelled" | "locked" | "due" | "pack" | "member" | "reaction" | "rx" | "own";
/** Puts one call on reception's list. The same kind for the same thing is there only once. */
export async function call(db: Db, patient: Id, kind: CallKind, why: string, date: string, ref = ""): Promise<Id> {
  await db.run("delete from follows where patient = ? and kind = ? and ref = ? and done is null and kind <> 'care' and kind <> 'own'", patient, kind, ref);
  return await db.run("insert into follows (patient, why, date, kind, ref) values (?,?,?,?,?)", patient, why, date, kind, ref);
}
/** Takes a call off the list when its reason is gone, for example a bill that was paid. */
export const uncall = async (db: Db, kind: CallKind, ref: string): Promise<void> => { await db.run("delete from follows where kind = ? and ref = ? and done is null", kind, ref); };
export const flowGets = {};
export const flowActs = {};
