import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";
import { type Ctx, log, put, type Role, settings, type User } from "../core/access";
import { act, get } from "../core/api";
import { type Db, type In, No, no, type Now, nowAt, str } from "../core/kit";
import { openLink, useLink, webRequest } from "../core/links";
import { crypt } from "../core/office";
import { base, demo, demoLogins, DEMO_PASSWORD, demoShift } from "../core/seed";
import { type Site } from "./site";
import { backup, BadBackup, check, replace, rows } from "./backup";
import { demoIn, makeTables, MIXED, numbers, openStore } from "./store";

// Logins, sessions, live updates and backups. Every request for data passes `signed` first.

crypt.hash = (p) => Bun.password.hashSync(p, { algorithm: "argon2id", memoryCost: 19_456, timeCost: 2 });
crypt.same = (p, h) => { try { return Bun.password.verifySync(p, h); } catch { return false; } };

/** `url` is the app's own login, `owner` the one that makes the tables. Without them, DATABASE_URL and DATABASE_OWNER_URL count. */
export interface Options { dir: string; demo: boolean; url?: string; owner?: string; page?: string; site?: Site | null; clock?: () => number; trustProxy?: boolean }
const DAY = 86_400_000, WINDOW = 15 * 60_000, LONGEST = 12 * 3_600_000, KEEP = 14;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function createApp(o: Options) {
  const clock = o.clock ?? Date.now, vault = join(o.dir, o.demo ? "demo-backups" : "backups"), url = o.url ?? process.env["DATABASE_URL"], maker = o.url ? o.owner : process.env["DATABASE_OWNER_URL"];
  if (maker) await makeTables({ owner: maker, url, demo: o.demo });
  const db = await openStore(url);
  let shift = 0;
  const now = (): Now => nowAt(clock() + shift);
  const live = new Set<{ hash: string; send: (s: string) => unknown; end: () => void }>();
  const changed = () => { for (const l of live) void l.send("changed"); };
  const setupCode = process.env["SETUP_CODE"] ?? randomBytes(4).toString("hex");

  const fill = async (t: Db): Promise<void> => {
    if (!o.demo) return await base(t, false);
    shift = demoShift(clock());
    await demo(t, now(), crypt.hash); await put(t, "shift", shift); await put(t, "backupPass", "demo-backup-password");
  };
  try {
    await db.change(async (q, t) => { const was = await demoIn(q); if (was === !o.demo) throw MIXED(o.demo); if (was === null) { await numbers(q, true); await fill(t); } });
    shift = o.demo ? (await settings(db)).shift : 0;
  } catch (e) { await db.close(); throw e; }
  let demoDay = now().date;
  /** While the data is replaced, requests are asked to wait. */
  let busy = false;
  const alone = async (f: () => Promise<void>): Promise<void> => { busy = true; try { await f(); } finally { busy = false; } };
  async function restart(): Promise<void> { await alone(() => db.change(async (q, t) => { await q.unsafe("select demo_wipe()"); await numbers(q, true); await fill(t); })); demoDay = now().date; for (const l of [...live]) l.end(); }

  // ---------- sessions ----------
  const cookie = (r: Request) => new Bun.CookieMap(r.headers.get("cookie") ?? "").get("ss") ?? "";
  async function signed(r: Request): Promise<{ c: Ctx; hash: string }> {
    const hash = sha(cookie(r)), t = clock(), s = await db.get<{ user: number; created: number; seen: number; name: string; role: Role; active: number }>("select s.user, s.created, s.seen, u.name, u.role, u.active from sessions s join users u on u.id = s.user where s.hash = ?", hash);
    if (!s) return no("Sign in first.", 401);
    if (!s.active || t - s.seen > (await settings(db)).idle * 60_000 || t - s.created > LONGEST) { await db.run("delete from sessions where hash = ?", hash); return no("You were signed out because nobody used the app. Sign in again.", 401); }
    // Refreshes the app does by itself do not count as somebody using it.
    if (r.headers.get("x-quiet") !== "1" && t - s.seen > 5_000) await db.run("update sessions set seen = ? where hash = ?", t, hash);
    const me: User = { id: s.user, name: s.name, role: s.role };
    return { hash, c: { db, me, now: now() } };
  }
  const setCookie = (r: Request, value: string, age: number) => `ss=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${new URL(r.url).protocol === "https:" || (o.trustProxy && r.headers.get("x-forwarded-proto") === "https") ? "; Secure" : ""}`;
  async function enter(r: Request, user: number): Promise<Response> {
    const token = randomBytes(32).toString("base64url"), t = clock();
    await db.run("insert into sessions (hash, user, created, seen) values (?,?,?,?)", sha(token), user, t, t);
    return json({ ok: true }, 200, { "set-cookie": setCookie(r, token, LONGEST / 1000) });
  }
  /** Counts one more try under each name, unless one of them has reached its limit. Says how many the first name has now, or 0 when it is too late. */
  const limited = async (t: number, names: [name: string, most: number][]): Promise<number> => await db.tx(async (q) => {
    await q.run("delete from tries where at < ?", t - WINDOW);
    const had = await Promise.all(names.map(async ([k]) => (await q.get<{ n: number }>("select count(*) n from tries where login = ?", k))?.n ?? 0));
    if (names.some(([, most], k) => (had[k] ?? 0) >= most)) return 0;
    for (const [k] of names) await q.run("insert into tries (login, at) values (?, ?)", k, t);
    return (had[0] ?? 0) + 1;
  });
  const DUMMY = crypt.hash("nobody has this password");
  async function login(r: Request, i: In, ip: string): Promise<Response> {
    const name = str(i, "login", 80).toLowerCase(), here = `ip ${ip}`, pass = typeof i["password"] === "string" ? i["password"].slice(0, 200) : "", t = clock();
    // Counted and written in one step, before the password is checked. Otherwise many tries at the same moment would all pass.
    const tried = await limited(t, [[name, 5], [here, 30]]);
    if (!tried) return no("Too many wrong tries. Wait 15 minutes, or ask the owner for a new password.", 403);
    const u = await db.get<{ id: number; name: string; role: Role; pass: string; active: number }>("select * from users where login = ?", name), ok = crypt.same(pass, u?.pass ?? DUMMY);
    if (!u || !ok || !u.active) {
      if (u && tried === 5) await log({ db, me: { id: u.id, name: u.name, role: u.role }, now: now() }, "locked", `The login of ${u.name} is locked for 15 minutes after 5 wrong tries`);
      return no("The login name or the password is not right.", 401);
    }
    await db.run("delete from tries where login = ? or (login = ? and at = ?)", name, here, t);
    await log({ db, me: { id: u.id, name: u.name, role: u.role }, now: now() }, "login", "Signed in");
    return await enter(r, u.id);
  }

  // ---------- backups ----------
  const SHORT = { nightly: "night", "by hand": "hand", "before a restore": "before" };
  const nameNow = (how: string) => `${o.demo ? "demo" : "clinic"}-${now().at.replace(/[:T]/g, "-")}-${how}-${randomBytes(2).toString("hex")}.skbak`;
  async function makeBackup(how: "by hand" | "nightly" | "before a restore", who: Ctx | null, spare = ""): Promise<{ file: string; bytes: number }> {
    const pass = (await settings(db)).backupPass || spare || no("Set a backup password first."), name = nameNow(SHORT[how]);
    if (who) await log(who, "backup", "Made a backup");
    const bytes = await backup(db, join(vault, name), pass, o.demo);
    await db.run("insert into backups (at, file, bytes, how) values (?,?,?,?)", now().at, name, bytes, how);
    await testBackup(name, pass);
    // Old nightly copies go. Copies made by hand stay.
    const night = (await db.all<{ id: number; file: string }>("select id, file from backups where how = 'nightly' order by id desc")).slice(KEEP);
    for (const b of night) { rmSync(join(vault, b.file), { force: true }); await db.run("delete from backups where id = ?", b.id); }
    return { file: name, bytes };
  }
  /** Opens the copy, checks it and counts what is inside. A backup nobody has opened is only a hope. */
  async function testBackup(name: string, pass = ""): Promise<{ patients: number; invoices: number }> {
    const r = await check(join(vault, name), pass || (await settings(db)).backupPass);
    await db.run("update backups set tested = ? where file = ?", now().at, name);
    return r;
  }
  async function restore(from: string, pass: string, who: Ctx): Promise<{ say: string }> {
    const got = await check(from, pass), me = who.me, known = got.users.get(me.id);
    if (got.demo !== o.demo) throw new BadBackup(got.demo ? "This is a backup of the demo. It does not belong in a real clinic." : "The demo takes only its own backups.");
    // Today's data stays on the server, encrypted, in case the wrong backup was chosen.
    if (await db.get("select 1 from patients")) await makeBackup("before a restore", null, pass);
    const mine = await db.all<{ hash: string; user: number; created: number; seen: number }>("select * from sessions where user = ?", me.id), what = `Restored a backup with ${got.patients} patients and ${got.invoices} bills`;
    await alone(() => replace(db, rows(from, pass), { at: now().at, who: known ? me.id : 1, act: "restore", what }, async (t) => {
      for (const b of await t.all<{ id: number; file: string }>("select id, file from backups")) if (!existsSync(join(vault, b.file))) await t.run("delete from backups where id = ?", b.id);
      // The person who restored stays signed in, when the restored data knows them.
      if (known?.active && known.role === "owner") for (const h of mine) await t.run("insert into sessions (hash, user, created, seen) values (?,?,?,?)", h.hash, h.user, h.created, h.seen);
    }));
    shift = o.demo ? (await settings(db)).shift : 0;
    demoDay = now().date;
    return { say: `Restored: ${got.patients} patients and ${got.invoices} bills` };
  }
  let lastNight = "";
  /** Runs every few minutes: nightly backup, old sessions, and a fresh demo each day. */
  async function tick(): Promise<void> {
    const t = clock();
    await db.run("delete from sessions where seen < ?", t - DAY); await db.run("delete from tries where at < ?", t - WINDOW); await db.run("delete from undos where at < ?", now().ms - DAY);
    if (o.demo) { if (now().date !== demoDay) await restart(); return; }
    const n = now();
    if (n.min < 120 || lastNight === n.date || !(await settings(db)).backupPass) return;
    lastNight = n.date;
    if (!await db.get("select 1 from backups where how = 'nightly' and at >= ?", n.date)) await makeBackup("nightly", null);
  }

  // ---------- requests ----------
  const HEAD = { "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "SAMEORIGIN" };
  const json = (v: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(v), { status, headers: { "content-type": "application/json; charset=utf-8", ...HEAD, ...more } });
  const page = o.page ?? "<!DOCTYPE html><title>The Skin Studio</title>", zipped = Bun.gzipSync(page), small = brotliCompressSync(page, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), tag = `"${sha(page).slice(0, 24)}"`;
  const scripts = [...page.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1] ?? "").digest("base64")}'`).join(" ");
  // Only the app itself may show the app in a frame, for the desktop size on a phone.
  const CSP = `default-src 'none'; script-src ${scripts}; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-src 'self'; frame-ancestors 'self'`;
  function home(r: Request): Response {
    const h: Record<string, string> = { ...HEAD, "cache-control": "no-cache", etag: tag, "content-type": "text/html; charset=utf-8", "content-security-policy": CSP, "permissions-policy": "camera=(self), microphone=(), geolocation=()", "strict-transport-security": "max-age=31536000", vary: "accept-encoding" };
    if (r.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers: h });
    if (/\bbr\b/.test(r.headers.get("accept-encoding") ?? "")) return new Response(small as Uint8Array<ArrayBuffer>, { headers: { ...h, "content-encoding": "br" } });
    return /\bgzip\b/.test(r.headers.get("accept-encoding") ?? "") ? new Response(zipped, { headers: { ...h, "content-encoding": "gzip" } }) : new Response(page, { headers: h });
  }
  async function events(r: Request): Promise<Response> {
    const { hash } = await signed(r);
    let mine: { hash: string; send: (s: string) => unknown; end: () => void } | undefined, beat: Timer | undefined;
    const stop = () => { if (mine) live.delete(mine); clearInterval(beat); };
    const enc = new TextEncoder();
    return new Response(new ReadableStream<Uint8Array>({
      start(ctl) {
        const put = (s: string) => { try { ctl.enqueue(enc.encode(s)); } catch { stop(); } };
        mine = { hash, send: async (s) => { if (await db.get("select 1 from sessions where hash = ?", hash)) put(`data: ${s}\n\n`); else mine?.end(); }, end: () => { stop(); try { ctl.close(); } catch { /* it is closed already */ } } };
        live.add(mine);
        put("retry: 3000\n\n");
        beat = setInterval(() => put(": still here\n\n"), 20_000);
      },
      cancel: stop,
    }), { headers: { "content-type": "text/event-stream", ...HEAD, "x-accel-buffering": "no" } });
  }
  async function body(r: Request, max = 9_000_000): Promise<In> {
    if (Number(r.headers.get("content-length") ?? 0) > max) no("That is too large.");
    // The length that the sender names can be wrong, so this counts what comes and stops in time.
    const parts: Uint8Array[] = [], from = r.body?.getReader();
    for (let n = 0, x = await from?.read(); x && !x.done; x = await from?.read()) { n += x.value.length; if (n > max) { await from?.cancel(); no("That is too large."); } parts.push(x.value); }
    const text = Buffer.concat(parts).toString("utf8");
    try { const v: unknown = JSON.parse(text || "{}"); return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as In) : {}; } catch { return no("That request was not clear."); }
  }
  const inner = (i: In): In => (typeof i["input"] === "object" && i["input"] !== null ? (i["input"] as In) : {});
  const owner = (c: Ctx): Ctx => (c.me.role === "owner" ? c : no("Your login cannot do this.", 403));

  async function route(r: Request, ip: string): Promise<Response> {
    const { pathname, origin } = new URL(r.url);
    if (r.method === "GET") {
      // With a website, it stands at the front and the app moves to /app. Without one, the app answers at both.
      if (pathname === "/app" || pathname === "/app/" || (pathname === "/" && !o.site)) return home(r);
      if (pathname === "/healthz") return await db.get("select 1").then(() => new Response("ok"), () => new Response("no", { status: 503 }));
      if (pathname === "/api/events") return await events(r);
      if (pathname.startsWith("/api/backup/")) {
        const c = owner((await signed(r)).c), b = await db.get<{ file: string }>("select file from backups where file = ?", decodeURIComponent(pathname.slice(12))) ?? no("That backup was not found.", 404);
        await log(c, "backup", "Downloaded a backup");
        return new Response(Bun.file(join(vault, b.file)), { headers: { ...HEAD, "content-type": "application/octet-stream", "content-disposition": `attachment; filename="${b.file}"` } });
      }
      return o.site?.(r, pathname) ?? no("That page was not found.", 404);
    }
    if (r.method !== "POST" || !pathname.startsWith("/api/")) return no("That page was not found.", 404);
    // Only our own page may call. Another site cannot set this header or fake where it comes from.
    const from = r.headers.get("origin");
    if (r.headers.get("x-skin") !== "1" || (from && from !== origin && !(o.trustProxy && new URL(from).host === r.headers.get("host")))) no("This request did not come from the app.", 403);
    if (pathname === "/api/state") {
      const users = await db.get("select 1 from users") !== undefined;
      let me = false;
      try { await signed(r); me = true; } catch { /* nobody is signed in */ }
      return json({ me, setup: !users, clinic: (await settings(db)).clinic, demo: o.demo ? { logins: await demoLogins(db), password: DEMO_PASSWORD } : null });
    }
    if (pathname === "/api/login") return await login(r, await body(r, 2000), ip);
    if (pathname.startsWith("/api/web/")) {
      // Open to everyone, so each address gets only so many calls in 15 minutes.
      const what = pathname.slice(9), k = `web ${what === "request" ? "ask" : "link"} ${ip}`, most = what === "request" ? 8 : 30, t = clock();
      if (!await limited(t, [[k, most]])) no("Too many tries from here. Please wait 15 minutes, or call us.", 403);
      const i = await body(r, 4000), out = what === "request" ? { say: (await webRequest(db, now(), i)).say } : what === "open" ? await openLink(db, now(), i) : what === "do" ? await useLink(db, now(), i) : no("That page was not found.", 404);
      changed();
      return json(what === "request" ? { say: (out as { say: string }).say } : out);
    }
    if (pathname === "/api/logout") { const h = sha(cookie(r)); await db.run("delete from sessions where hash = ?", h); for (const l of live) if (l.hash === h) l.end(); return json({ ok: true }, 200, { "set-cookie": setCookie(r, "", 0) }); }
    if (pathname === "/api/setup") {
      const i = await body(r, 4000);
      if (await db.get("select 1 from users")) no("This clinic is set up already.", 403);
      if (!same(sha(str(i, "code", 40).toLowerCase()), sha(setupCode))) no("The setup code is not right. The server printed it when it started.", 403);
      const c: Ctx = { db, now: now(), me: { id: 1, name: str(i, "name", 120), role: "owner" } };
      await act("user.first", c, i);
      return await enter(r, 1);
    }
    if (pathname === "/api/restore") {
      const c = owner((await signed(r)).c), pass = decodeURIComponent(r.headers.get("x-backup-password") ?? ""), saved = r.headers.get("x-backup-file");
      if (saved) { const b = await db.get<{ file: string }>("select file from backups where file = ?", saved) ?? no("That backup was not found.", 404); const s = await restore(join(vault, b.file), pass || (await settings(db)).backupPass, c); changed(); return json(s); }
      if (o.demo) no("The demo restores only from its own list.");
      mkdirSync(vault, { recursive: true });
      const tmp = join(vault, `upload-${randomBytes(4).toString("hex")}`);
      try { const w = Bun.file(tmp).writer(); for await (const part of r.body ?? []) w.write(part as Uint8Array); await w.end(); const s = await restore(tmp, pass, c); changed(); return json(s); } finally { rmSync(tmp, { force: true }); }
    }
    const { c } = await signed(r), i = await body(r);
    if (pathname === "/api/get") return json(await get(str(i, "name", 60), c, inner(i)));
    if (pathname === "/api/do") { const name = str(i, "name", 60), out = await act(name, c, inner(i)); if (name !== "patient.opened") changed(); return json(out ?? {}); }
    if (pathname === "/api/backup") { const b = await makeBackup("by hand", owner(c)); changed(); return json({ say: "The backup is made and tested", ...b }); }
    if (pathname === "/api/backup-test") { owner(c); const t = await testBackup(str(inner(i), "file", 200)); changed(); return json({ say: `The backup opens: ${t.patients} patients and ${t.invoices} bills` }); }
    if (pathname === "/api/backup-password") {
      owner(c);
      const p = inner(i)["password"];
      if (o.demo) no("The demo keeps its backup password.");
      if (typeof p !== "string" || p.length < 12 || p.length > 200) return no("A backup password needs at least 12 characters.");
      await put(db, "backupPass", p); await log(c, "backup", "Set a new backup password"); changed();
      return json({ say: "Saved. Keep this password outside the clinic too" });
    }
    if (pathname === "/api/demo") { if (!o.demo) no("That page was not found.", 404); await restart(); return json({ say: "The demo starts again" }); }
    return no("That page was not found.", 404);
  }
  async function answer(r: Request, ip = "local"): Promise<Response> {
    if (busy) return json({ error: "One moment, the data is being replaced. Try again." }, 503);
    try { return await route(r, ip); } catch (e) {
      if (e instanceof No) return json({ error: e.message }, e.code);
      if (e instanceof BadBackup) return json({ error: e.message }, 400);
      console.error(new Date().toISOString(), new URL(r.url).pathname, e instanceof Error ? e.message : e);
      return json({ error: "Something went wrong and nothing was saved. Try again." }, 500);
    }
  }
  return { answer, tick, setupCode, needsSetup: async () => !await db.get("select 1 from users"), db, now, close: async () => { for (const l of [...live]) l.end(); await db.close(); }, sizes: () => (existsSync(vault) ? readdirSync(vault).map((f) => [f, statSync(join(vault, f)).size] as const) : []) };
}
