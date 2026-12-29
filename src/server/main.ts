import page from "./web.gen.html" with { type: "text" };
import { plural } from "../core/kit";
import { createApp } from "./app";
import { BadBackup } from "./backup";
import { copy } from "./copy";
import { openSite } from "./site";
import { makeTables, Trouble } from "./store";

// Starts the clinic. DEMO=1 opens the demo with made-up people. Data goes to DATABASE_URL, backups to DATA_DIR. The website comes from SITE_DIR.
// Two commands do one job and stop: "tables" makes or completes the tables, "copy FILE" brings over a clinic from the older app.
const env = process.env, demo = env["DEMO"] === "1", trustProxy = env["TRUST_PROXY"] === "1", url = env["DATABASE_URL"], owner = env["DATABASE_OWNER_URL"];
const args = process.argv.slice(2), sorry = (e: unknown): never => { if (!(e instanceof Trouble || e instanceof BadBackup)) throw e; console.error(e.message); process.exit(1); };
if (args[0] === "tables") { const r = await makeTables({ owner, url, demo }).catch(sorry); console.log(r.steps ? "The tables are ready." : "The tables were ready already."); process.exit(0); }
if (args[0] === "copy") {
  if (owner) await makeTables({ owner, url }).catch(sorry);
  const r = await copy(args[1] ?? "data/clinic.db", url).catch(sorry);
  console.log(`Copied ${plural(r.patients, "patient")} and ${plural(r.invoices, "bill")}. The old file is unchanged. Everyone signs in again.`); process.exit(0);
}
if (args[0]) { console.error(`There is no command "${args[0]}". There are "tables" and "copy FILE".`); process.exit(1); }
const app = await createApp({ dir: env["DATA_DIR"] ?? "data", demo, page: String(page), site: openSite(env["SITE_DIR"] ?? "dist/site"), trustProxy }).catch(sorry);
delete env["DATABASE_OWNER_URL"]; // From here on, only the app's own login is used.
const server = Bun.serve({
  port: Number(env["PORT"] ?? 4180), hostname: env["HOST"] ?? "0.0.0.0", maxRequestBodySize: 4 * 1024 ** 3, idleTimeout: 60,
  fetch(r, s) {
    if (r.url.endsWith("/api/events")) s.timeout(r, 0);
    return app.answer(r, (trustProxy ? r.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : undefined) ?? s.requestIP(r)?.address ?? "unknown");
  },
});
const night = () => app.tick().catch((e: unknown) => console.error("The nightly work failed:", e instanceof Error ? e.message : e));
const every = setInterval(() => void night(), 5 * 60_000);
await night();
console.log(`The Skin Studio${demo ? ", demo" : ""}: http://localhost:${server.port}`);
if (await app.needsSetup()) console.log(`First start. Setup code: ${app.setupCode}`);
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { clearInterval(every); void server.stop(true).then(() => app.close()).finally(() => process.exit(0)); });
