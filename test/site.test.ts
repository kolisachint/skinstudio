import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { build } from "../scripts/site";
import { clinic as facts, doctors } from "../src/content/clinic";
import { isSample, samples } from "../src/content/sample";
import { treatments } from "../src/content/treatments";
import { DEMO_CODE, DEMO_LINKS } from "../src/core/seed";
import { createApp } from "../src/server/app";
import { openSite } from "../src/server/site";
import { pages } from "../src/site/shell";
import { clinic } from "./help";

// The website, the request form and the private links.
let c: Awaited<ReturnType<typeof clinic>>;
beforeAll(async () => { await build("pages"); await build("site"); await build("one"); c = await clinic(); });
afterAll(async () => { await c.stop(); });
const web = async (what: string, body: object) => { const r = await c.nobody.raw(`/api/web/${what}`, { body: JSON.stringify(body) }); return { code: r.status, v: await r.json() as Record<string, unknown> & { error?: string; say?: string } }; };
const read = (kind: string, id: string) => readFileSync(`dist/${kind}/${id === "home" ? "" : `${id}/`}index.html`, "utf8");

test("every link and every file on every page exists", () => {
  for (const kind of ["site", "pages"]) for (const p of pages) {
    const at = join("dist", kind, p.id === "home" ? "" : p.id), h = read(kind, p.id);
    expect([p.id, /\{\{(media|go|app|font)/.exec(h)?.[0]]).toEqual([p.id, undefined]);
    for (const m of h.matchAll(/(?:href|src|data-src|poster)="([^"]+)"/g)) {
      const to = (m[1] ?? "").split("#")[0] ?? "", here = (m[1] ?? "").split("#")[1];
      if (/^(https?:|data:|tel:|mailto:)/.test(to)) continue;
      const file = join(at, to), one = to === "" || !file.startsWith("dist") ? join(at, "index.html") : existsSync(file) && statSync(file).isDirectory() ? join(file, "index.html") : file;
      if (kind === "site" && /app\/?$/.test(to)) continue; // The server puts the app there.
      expect([p.id, m[1], existsSync(one)]).toEqual([p.id, m[1], true]);
      if (here && !/app|my|book/.test(to)) expect([p.id, here, readFileSync(one, "utf8").includes(`id="${here}"`)]).toEqual([p.id, here, true]);
    }
    for (const m of h.matchAll(/srcset="([^"]+)"/g)) for (const s of (m[1] ?? "").split(",")) expect(existsSync(join(at, s.trim().split(" ")[0] ?? ""))).toBe(true);
  }
  const one = read("one", "home"), names = new Set(pages.map((p) => p.id));
  for (const m of one.matchAll(/href="#([^"]*)"/g)) if (m[1] !== "main" && m[1] !== "app") expect([m[1], names.has((m[1] ?? "").split("-at-")[0] ?? "")]).toEqual([m[1], true]);
});
test("each page is small, tells its name, and does not carry the app", () => {
  const titles = new Set<string>();
  for (const p of pages) {
    const h = read("site", p.id), js = [...h.matchAll(/(?:src|href)="[./]*(assets\/[^"]+\.js)"/g)].map((m) => readFileSync(`dist/site/${m[1]}`));
    titles.add(/<title>(.*?)<\/title>/.exec(h)?.[1] ?? "");
    expect([p.id, h.match(/<h1/g)?.length, h.includes('name="description"')]).toEqual([p.id, 1, true]);
    expect([p.id, Bun.gzipSync(h).length < 20_000]).toEqual([p.id, true]);
    expect([p.id, js.reduce((n, x) => n + Bun.gzipSync(x).length, 0) < 12_000]).toEqual([p.id, true]);
    expect(js.some((x) => x.includes("react"))).toBe(false);
    for (const m of h.matchAll(/<img [^>]*>/g)) { expect(m[0]).toMatch(/ alt="/); expect(m[0]).toMatch(/ width="\d+" height="\d+"/); }
  }
  expect(titles.size).toBe(pages.length);
});
test("the prototype says so, keeps search engines out, and marks what is made up", () => {
  for (const p of pages) { const h = read("pages", p.id); expect([p.id, h.includes("noindex"), h.includes("<b>Prototype.</b>"), h.includes('class="smp"')]).toEqual([p.id, true, true, true]); }
  for (const d of doctors) expect(isSample(d)).toBe(true);
  for (const t of treatments) expect([t.name, isSample(t.price)]).toEqual([t.name, true]);
  expect(isSample(facts.phone) && isSample(facts.address) && isSample(facts.licence)).toBe(true);
  for (const s of samples()) expect(s.need.length).toBeGreaterThan(8);
});
test("the website keeps the advertising rules: no reviews, no before-and-after, no offers, no promises", () => {
  for (const p of pages) {
    const words = read("pages", p.id).replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ");
    expect([p.id, words.match(/testimonial|\d ?% off|discount|\bguarantee|\bbest (clinic|doctor|results)|painless|permanent(ly)? remov|100 ?%|free (consult|session)|★/i)?.[0]]).toEqual([p.id, undefined]);
  }
});
test("a request from the website reaches reception, and nobody else can read it", async () => {
  const good = { service: 4, date: "2027-01-05", part: "Evening", name: "Demo Visitor", mobile: "+91 00000 00901" };
  for (const [bad, say] of [[{ name: "" }, "name"], [{ mobile: "12" }, "10 digits"], [{ service: 99 }, "visit is about"], [{ date: "2026-12-01" }, "three months"], [{ date: "2027-01-03" }, "closed"], [{ part: "Night" }, "time"]] as const) { const r = await web("request", { ...good, ...bad }); expect(r.code).toBe(400); expect(r.v.error).toContain(say); }
  const desk = await c.signIn("reception"), count = async () => (await desk.get("leads")).list.length, was = await count();
  expect((await web("request", { ...good, website: "http://spam.example" })).code).toBe(200); expect(await count()).toBe(was);
  expect((await web("request", good)).code).toBe(200); expect(await count()).toBe(was + 1);
  const l = (await desk.get("leads")).list.find((x) => x.name === "Demo Visitor");
  expect(l).toMatchObject({ mobile: "00000 00901", source: "Website", status: "new", note: "Would like Tuesday 05-01-2027, evening" });
  // The same person twice is one request.
  const d = await clinic(), again = await d.signIn("reception"), twice = async (x: object) => (await d.nobody.raw("/api/web/request", { body: JSON.stringify(x) })).json() as Promise<{ say: string }>;
  const first = await twice(good); expect(await twice({ ...good, service: 3 })).toEqual(first); expect(Object.keys(first)).toEqual(["say"]); expect((await again.get("leads")).list.filter((x) => x.name === "Demo Visitor").map((x) => x.interest)).toEqual(["Laser hair removal"]); await d.stop();
  expect((await c.nobody.refused("get", "leads")).code).toBe(401); expect((await (await c.signIn("tenant")).refused("get", "leads")).code).toBe(403);
});
test("requests from one place are limited", async () => {
  const d = await clinic(), ask = (n: number) => d.nobody.raw("/api/web/request", { body: JSON.stringify({ service: 1, name: "Demo Visitor", mobile: `00000009${10 + n}` }) }), codes: number[] = [];
  for (let n = 0; n < 10; n++) codes.push((await ask(n)).status);
  expect(codes.slice(0, 8)).toEqual(Array(8).fill(200)); expect(codes.at(-1)).not.toBe(200);
  d.wait(16); expect((await ask(30)).status).toBe(200); await d.stop();
});
test("a private link shows one thing, needs its code, and locks after five wrong codes", async () => {
  const key = DEMO_LINKS.bill;
  expect((await web("open", { key: "guess", code: "000000" })).code).toBe(403);
  const open = await web("open", { key, code: DEMO_CODE });
  expect(open.code).toBe(200); expect(open.v).toMatchObject({ kind: "bill", first: "Pooja" });
  // Notes, diagnosis, the mobile number and other visits never leave.
  expect(JSON.stringify(open.v)).not.toMatch(/diagnos|complaint|allerg|mobile|notes/i);
  expect((await web("do", { key, code: DEMO_CODE, step: "confirm" })).code).toBe(403);
  for (let n = 0; n < 5; n++) expect((await web("open", { key, code: "111111" })).code).toBe(403);
  expect((await web("open", { key, code: DEMO_CODE })).code).toBe(403);
  // A closed door says the same as a door that never was.
  expect((await web("open", { key, code: DEMO_CODE })).v.error).toBe((await web("open", { key: "guess", code: "000000" })).v.error);
});
test("a patient confirms a visit or asks for another time, and the team sees it", async () => {
  const d = await clinic(), desk = await d.signIn("reception"), send = async (what: string, body: object) => { const r = await d.nobody.raw(`/api/web/${what}`, { body: JSON.stringify(body) }); return { code: r.status, v: await r.json() as Record<string, unknown> }; }, me = { key: DEMO_LINKS.visit, code: DEMO_CODE };
  expect((await send("open", me)).v).toMatchObject({ kind: "visit", status: "booked", first: "Omkar" });
  expect((await send("do", { ...me, step: "confirm" })).code).toBe(200);
  expect((await send("open", me)).v).toMatchObject({ status: "confirmed" });
  expect((await send("do", { ...me, step: "move" })).code).toBe(200);
  expect(JSON.stringify(await desk.get("calls"))).toContain("Asks for another time");
  expect((await send("do", { key: DEMO_LINKS.consent, code: DEMO_CODE, step: "question" })).code).toBe(200);
  expect((await send("do", { key: DEMO_LINKS.rx, code: DEMO_CODE, step: "move" })).code).toBe(403);
  // Sixty days later the links are old.
  d.wait(60 * 24 * 60); expect((await send("open", me)).code).toBe(403); await d.stop();
});
test("links are made by the right people, only for their own patients, and an older link closes", async () => {
  const d = await clinic(), desk = await d.signIn("reception"), staff = await d.signIn("staff"), tenant = await d.signIn("tenant"), doctor = await d.signIn("doctor");
  const p = (await desk.get("patients")).list.find((x) => x.name.startsWith("Omkar")); if (!p) throw new Error("Omkar is missing");
  const l = await desk.get("links", { patient: p.id }), v = l.visits[0]; if (!v) throw new Error("Omkar has no visit");
  const a = await desk.do("link.visit", { id: v.id }), b = await desk.do("link.visit", { id: v.id }), open = async (x: { key: string; code: string }) => (await d.nobody.raw("/api/web/open", { body: JSON.stringify({ key: x.key, code: x.code }) })).status;
  expect(a.key.length).toBeGreaterThan(40); expect(a.code).toMatch(/^\d{6}$/);
  expect(await open(a)).toBe(403); expect(await open(b)).toBe(200);
  const mine = (await desk.get("links", { patient: p.id })).open.find((x) => x.kind === "visit"); await desk.do("link.close", { id: mine?.id }); expect(await open(b)).toBe(403);
  // Reception cannot send a prescription, staff cannot send a bill, and a tenant doctor finds no patient of the clinic.
  expect((await desk.refused("do", "link.rx", { id: 1 })).code).toBe(403); expect((await staff.refused("do", "link.bill", { id: "INV-0201" })).code).toBe(403);
  for (const [n, i] of [["link.visit", { id: v.id }], ["link.consent", { patient: p.id, service: 4 }]] as const) expect((await tenant.refused("do", n, i)).code).toBeGreaterThanOrEqual(403);
  expect((await tenant.refused("get", "links", { patient: p.id })).code).toBeGreaterThanOrEqual(403); expect((await doctor.do("link.consent", { patient: p.id, service: 4 })).what).toBe("Consent text");
  await d.stop();
});
test("the server hands out the website, the app beside it, films in parts, and nothing else", async () => {
  const site = openSite("dist/site"), app = await createApp({ dir: join(process.env["TMPDIR"] ?? "/tmp", `skin-site-${process.pid}`), demo: true, site, page: "<title>The app</title>" }), get = (p: string, h: Record<string, string> = {}) => app.answer(new Request(`http://clinic.test${p}`, { headers: h }), "127.0.0.1");
  const home = await get("/"), h = await home.text();
  expect(home.status).toBe(200); expect([h.includes("See what happens in your skin"), h.includes("demo-visit-omkar")]).toEqual([true, false]); expect(home.headers.get("content-security-policy")).toContain("sha256-");
  for (const p of pages) expect([p.id, (await get(p.id === "home" ? "/" : `/${p.id}/`)).status]).toEqual([p.id, 200]);
  expect((await get("/doctors")).status).toBe(308); expect(await (await get("/app")).text()).toContain("The app");
  const film = `/assets/${readdirSync("dist/site/assets").find((f) => f.endsWith(".mp4"))}`, part = await get(film, { range: "bytes=0-99" });
  expect(part.status).toBe(206); expect((await part.arrayBuffer()).byteLength).toBe(100); expect(part.headers.get("cache-control")).toContain("immutable");
  expect((await get("/", { "if-none-match": home.headers.get("etag") ?? "" })).status).toBe(304);
  for (const p of ["/../package.json", "/assets/../../../package.json", "/data/demo.db", "/index.html/x"]) expect((await get(p)).status).toBe(404);
  app.close();
});
test("a phone that asks for the desktop website gets it, and nobody else is changed", async () => {
  const code = await (await Bun.build({ entrypoints: ["src/site/client/first.ts"], format: "iife" })).outputs[0]?.text() ?? "";
  const run = (agent: string, touch: number, wide: number, view: string | null = null, name = "", framed = false) => {
    const tag = { content: "width=device-width" }, root = { dataset: {} as Record<string, string> }, self = {}, w = { name };
    new Function("document", "navigator", "screen", "sessionStorage", "window", "self", "top", "innerWidth", code)({ documentElement: root, querySelector: () => tag }, { userAgent: agent, maxTouchPoints: touch }, { width: wide, height: wide * 2 }, { getItem: (k: string) => (k === "view" ? view : null) }, w, self, framed ? {} : self, wide);
    return [tag.content, root.dataset["wide"] ?? "", root.dataset["theme"] ?? ""];
  };
  const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/26.1 Safari/605.1.15", phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
  expect(run(mac, 5, 390)).toEqual(["width=1280", "1", ""]); // An iPhone that says it is a Mac.
  expect(run(phone, 5, 390)).toEqual(["width=device-width", "", ""]);
  expect(run(mac, 0, 1440)).toEqual(["width=device-width", "", ""]); // A real Mac.
  expect(run(mac, 5, 820)).toEqual(["width=device-width", "", ""]); // An iPad.
  expect(run(mac, 5, 390, "phone")).toEqual(["width=device-width", "", ""]); // The person chose the phone page.
  expect(run(phone, 5, 390, "desktop")).toEqual(["width=1280", "1", ""]);
  expect(run(mac, 5, 390, null, "", true)).toEqual(["width=device-width", "1", ""]); // Inside another page, the frame does it.
  expect(run(phone, 5, 390, null, "skin-view:dark")).toEqual(["width=device-width", "", "dark"]);
});
