import { randomBytes } from "node:crypto";
import { chmodSync, chownSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join, resolve } from "node:path";
import { SQL } from "bun";

// A PostgreSQL of its own for this computer, for the demo, for trying things and for the tests. Not for a real clinic: docs/HOSTING.md is for that.
// "bun scripts/pg.ts COMMAND" starts it, runs the command with DATABASE_URL set, and stops it afterwards. With DATABASE_URL set already, it only runs the command.

export interface LocalPg { /** Address without a database name. Add "/name". */ admin: string; port: number; pass: string; stop(): Promise<void> }
function tools(): string {
  const newest = (d: string) => (existsSync(d) ? readdirSync(d).sort((a, b) => Number(/\d+$/.exec(b)?.[0] ?? 0) - Number(/\d+$/.exec(a)?.[0] ?? 0)).map((v) => join(d, v)) : []);
  const found = [process.env["PG_BIN"] ?? "", ...newest("/usr/lib/postgresql").map((d) => join(d, "bin")), ...["/opt/homebrew/opt", "/usr/local/opt"].flatMap((d) => newest(d).filter((x) => /postgresql@\d+$/.test(x)).map((x) => join(x, "bin"))), "/Applications/Postgres.app/Contents/Versions/latest/bin", ...(process.env["PATH"] ?? "").split(":")];
  return found.find((d) => d && existsSync(join(d, "initdb")) && existsSync(join(d, "postgres"))) ?? stop("PostgreSQL is not installed here. Install version 16 or newer: \"sudo apt install postgresql\" on Ubuntu, \"brew install postgresql@16\" on a Mac. Or set DATABASE_URL to one that runs already.");
}
function stop(say: string): never { throw new Error(say); }
const freePort = () => new Promise<number>((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const a = s.address(); s.close(() => ok(typeof a === "object" && a ? a.port : 5433)); }); });
/** PostgreSQL refuses to run as root, so root hands it to the system's postgres user. It stops when this program stops, however that happens. */
function as(cmd: string[], dir: string): string[] {
  const linux = process.platform === "linux" && Bun.which("setpriv");
  if (process.getuid?.() !== 0) return linux ? ["setpriv", "--pdeathsig", "INT", ...cmd] : cmd;
  if (!linux) stop("Start this as an ordinary user. PostgreSQL does not run as root.");
  const [uid, gid] = (/^postgres:[^:]*:(\d+):(\d+)/m.exec(readFileSync("/etc/passwd", "utf8")) ?? stop("There is no system user called postgres. Start this as an ordinary user.")).slice(1).map(Number) as [number, number];
  if (!existsSync(join(dir, "PG_VERSION"))) { chownSync(dir, uid, gid); chmodSync(join(dir, ".."), 0o711); }
  return ["setpriv", "--reuid", String(uid), "--regid", String(gid), "--clear-groups", "--pdeathsig", "INT", ...cmd];
}
/** `quick` is for tests: nothing has to survive, so nothing waits for the disk. */
export async function startPg(dir: string, quick = false): Promise<LocalPg> {
  const bin = tools(), data = resolve(dir, "db"), note = resolve(dir, "password"), port = await freePort();
  mkdirSync(data, { recursive: true }); chmodSync(data, 0o700);
  const fresh = !existsSync(join(data, "PG_VERSION"));
  if (fresh) {
    const pass = randomBytes(18).toString("base64url"), p = Bun.spawnSync(as([join(bin, "initdb"), "-D", data, "-U", "postgres", "-E", "UTF8", "--locale=C", "-A", "trust", "--no-sync"], data), { cwd: "/", stderr: "pipe", stdout: "ignore" });
    if (p.exitCode !== 0) stop(`PostgreSQL could not make its folder: ${p.stderr.toString().trim()}`);
    writeFileSync(note, pass, { mode: 0o600 });
  }
  const pass = readFileSync(note, "utf8"), admin = `postgres://postgres:${pass}@127.0.0.1:${port}`;
  const p = Bun.spawn(as([join(bin, "postgres"), "-D", data, "-p", String(port), "-c", "listen_addresses=127.0.0.1", "-c", "unix_socket_directories=", "-c", "log_min_messages=fatal", ...(quick ? ["-c", "fsync=off", "-c", "synchronous_commit=off", "-c", "full_page_writes=off", "-c", "max_connections=200"] : [])], data), { cwd: "/", stdout: "ignore", stderr: "pipe" });
  let gone = false;
  void p.exited.then(() => { gone = true; });
  for (let k = 0; ; k++) {
    const s = new SQL(`${admin}/postgres`, { max: 1 });
    try {
      await s.unsafe("select 1");
      // From the first minute on, other people on this computer need the password.
      if (fresh && !quick) { await s.unsafe(`alter role postgres password '${pass}'`); writeFileSync(join(data, "pg_hba.conf"), "host all all 127.0.0.1/32 scram-sha-256\n"); await s.unsafe("select pg_reload_conf()"); }
      break;
    } catch { if (gone) stop(`PostgreSQL did not start: ${(await new Response(p.stderr).text()).trim()}`); if (k > 300) stop("PostgreSQL does not answer."); await Bun.sleep(30); } finally { await s.close(); }
  }
  return { admin, port, pass, stop: async () => { p.kill("SIGINT"); await p.exited; } };
}
/** The two logins of one clinic: the owner makes the tables, the app works with them. */
export async function logins(admin: string, name: string, pass: string): Promise<{ owner: string; app: string; url: (login: string, db: string) => string }> {
  const s = new SQL(`${admin}/postgres`, { max: 1 }), owner = `${name}_owner`, app = `${name}_app`, at = new URL(admin);
  try { for (const l of [owner, app]) await s.unsafe(`${(await s.unsafe("select 1 from pg_roles where rolname = $1", [l])).length ? "alter" : "create"} role ${l} login password '${pass}'`); } finally { await s.close(); }
  return { owner, app, url: (login, db) => `postgres://${login}:${pass}@${at.host}/${db}` };
}

if (import.meta.main) {
  const cmd = process.argv.slice(2), run = async (env: Record<string, string | undefined>) => {
    const p = Bun.spawn(cmd, { env: { ...process.env, ...env }, stdio: ["inherit", "inherit", "inherit"] });
    for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => p.kill(sig));
    return await p.exited;
  };
  if (process.env["DATABASE_URL"]) process.exit(await run({}));
  // Root's PostgreSQL works as another user, who may not look into this folder.
  const root = process.getuid?.() === 0, base = process.env["DEMO"] === "1" ? "demo" : "clinic", dir = root ? `/var/tmp/skinstudio-${Bun.hash(process.cwd()).toString(36)}` : join(process.env["DATA_DIR"] ?? "data", "postgres");
  try {
    const pg = await startPg(dir), l = await logins(pg.admin, "skin", pg.pass), s = new SQL(`${pg.admin}/postgres`, { max: 1 });
    if (!(await s.unsafe("select 1 from pg_database where datname = $1", [base])).length) await s.unsafe(`create database ${base} owner ${l.owner} template template0 encoding 'UTF8'`);
    await s.close();
    console.log(`PostgreSQL of this folder: ${dir}, port ${pg.port}`);
    const code = await run({ DATABASE_URL: l.url(l.app, base), DATABASE_OWNER_URL: l.url(l.owner, base) });
    await pg.stop();
    process.exit(code);
  } catch (e) { console.error(e instanceof Error ? e.message : e); process.exit(1); }
}
