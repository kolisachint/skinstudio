import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { logins, startPg } from "../scripts/pg";

// One PostgreSQL for the whole test run: a throwaway one, or the server in TEST_DATABASE_URL, whose login may make databases and logins.
// Each clinic gets a database of its own. It is a copy of one that was filled once, so a new clinic takes a moment and no test sees another's data.

const given = process.env["TEST_DATABASE_URL"], dir = given ? "" : mkdtempSync(join(tmpdir(), "skin-pg-")), run = `skin_t${process.pid}`;
const pg = given ? null : await startPg(dir, true), admin = given ? given.replace(/\/[^/]*$/, "") : pg?.admin ?? "";
export const who = await logins(admin, run, "test-password");
const root = new SQL(`${admin}/postgres`, { max: 1 }), made = new Set<string>();
let n = 0;
/** An address for each of the two logins, and the way to throw the database away. */
export interface Place { url: string; owner: string; name: string; drop(): Promise<void> }
export async function database(like = ""): Promise<Place> {
  const name = `${run}_${++n}`;
  await root.unsafe(`create database ${name} owner ${who.owner} ${like ? `template ${like}` : "template template0 encoding 'UTF8'"}`);
  made.add(name);
  return { name, url: who.url(who.app, name), owner: who.url(who.owner, name), drop: async () => { made.delete(name); await root.unsafe(`drop database if exists ${name} with (force)`); } };
}
/** Runs a statement as the server's administrator. */
export const asRoot = (sql: string) => root.unsafe(sql);

// Tests that open the app without an address get this one.
const spare = await database();
process.env["DATABASE_URL"] = spare.url; process.env["DATABASE_OWNER_URL"] = spare.owner;
afterAll(async () => {
  if (given) { for (const d of made) await root.unsafe(`drop database if exists ${d} with (force)`); await root.unsafe(`drop role if exists ${who.app}, ${who.owner}`); }
  await root.close(); await pg?.stop();
  if (dir) rmSync(dir, { recursive: true, force: true });
});
