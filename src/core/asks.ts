import type { Role } from "./access";
import type { Db, Id, Now } from "./kit";

// Questions and requests between the people of the clinic. docs/WORKFLOWS.md says which kinds there are and who sees each.

export type AskKind = "help" | "sale" | "refund" | "order" | "reaction" | "question" | "problem" | "refused" | "cash";
export interface NewAsk { kind: AskKind; by: Id | null; to?: Id | null; role?: Role | "any" | ""; urgent?: boolean; say?: string; patient?: Id | null; appt?: Id | null; invoice?: string | null; item?: Id | null; ref?: string }
/** Puts one request on the list of the person or the role it is for. Every other module uses this, too. */
export async function raise(db: Db, now: Now, a: NewAsk): Promise<Id> {
  return await db.run("insert into asks (kind, by, to_user, to_role, urgent, say, patient, appt, invoice, item, ref, made) values (?,?,?,?,?,?,?,?,?,?,?,?)", a.kind, a.by, a.to ?? null, a.role ?? "", a.urgent ? 1 : 0, a.say ?? "", a.patient ?? null, a.appt ?? null, a.invoice ?? null, a.item ?? null, a.ref ?? "", now.at);
}
export const askGets = {};
export const askActs = {};
