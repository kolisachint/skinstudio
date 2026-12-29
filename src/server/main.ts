import page from "./web.gen.html" with { type: "text" };
import { createApp } from "./app";
import { openSite } from "./site";

// Starts the clinic. DEMO=1 opens the demo with made-up people. Data goes to DATA_DIR. The website comes from SITE_DIR.
const demo = process.env["DEMO"] === "1", trustProxy = process.env["TRUST_PROXY"] === "1";
const app = await createApp({ dir: process.env["DATA_DIR"] ?? "data", demo, page: String(page), site: openSite(process.env["SITE_DIR"] ?? "dist/site"), trustProxy });
const server = Bun.serve({
  port: Number(process.env["PORT"] ?? 4180), hostname: process.env["HOST"] ?? "0.0.0.0", maxRequestBodySize: 4 * 1024 ** 3, idleTimeout: 60,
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
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { clearInterval(every); void server.stop(true).then(() => { app.close(); process.exit(0); }); });
