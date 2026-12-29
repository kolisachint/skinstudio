import { type Ctx, type Door, open } from "./access";
import { type In, no } from "./kit";
import { diaryActs, diaryGets } from "./diary";
import { consentActs, consentGets, visitActs, visitGets } from "./visits";
import { stockActs, stockGets } from "./stock";
import { billActs, billGets } from "./bills";
import { peopleActs, peopleGets } from "./people";
import { officeActs, officeGets } from "./office";
import { askActs, askGets } from "./asks";
import { flowActs, flowGets } from "./flow";
import { linkActs, linkGets } from "./links";

// Every read and every action of the app, by name. The server and the try-out page call the same list.

export const gets = { ...diaryGets, ...visitGets, ...consentGets, ...stockGets, ...billGets, ...peopleGets, ...officeGets, ...linkGets, ...askGets, ...flowGets };
export const acts = { ...diaryActs, ...visitActs, ...consentActs, ...stockActs, ...billActs, ...peopleActs, ...officeActs, ...linkActs, ...askActs, ...flowActs };
export type Gets = typeof gets;
export type Acts = typeof acts;
export type Out<D> = D extends Door<infer T> ? Awaited<T> : never;

export async function get(name: string, c: Ctx, i: In): Promise<unknown> {
  const d = Object.hasOwn(gets, name) ? (gets as Record<string, Door<unknown>>)[name] : undefined;
  return d ? await open(d, c, i) : no("That page was not found.", 404);
}
/** All or nothing: a refusal halfway through saves nothing. */
export async function act(name: string, c: Ctx, i: In): Promise<unknown> {
  const d = Object.hasOwn(acts, name) ? (acts as Record<string, Door<unknown>>)[name] : undefined;
  return d ? c.db.tx(async (db) => await open(d, { ...c, db }, i)) : no("That step was not found.", 404);
}
