import { type In, No } from "../core/kit";
import { answerWith, Refused } from "../web/client";
import { backupOf, call, listen } from "./engine";

// The app without a server, for trying it in a browser. An address that ends in #as-reception signs in as that person, and #as-reception~enquiry-latest goes on to a screen.

// Shown inside another page, a browser blocks printing and plain downloads. claude.ai offers its own way to save a file.
const framed = window.self !== window.top;
interface Saver { save(f: { filename: string; data: Blob }): Promise<unknown> }
const claude = (window as unknown as { claude?: { use(name: string): Promise<Saver | null> } }).claude, saver = framed && claude ? claude.use("downloads").catch(() => null) : null;
const NO_FILE = "This demo page cannot save files here. The real app can.";
answerWith({
  local: true,
  paper: framed ? "This demo page cannot print. The real app prints this sheet." : undefined,
  ...(framed ? { keep: async (filename: string, data: Blob) => {
    const s = await Promise.race([saver, new Promise<null>((r) => setTimeout(r, 4000, null))]);
    try { if (!s) return NO_FILE; await s.save({ filename, data }); return ""; } catch { return "The file was not saved."; }
  } } : {}),
  async send(path, body, o) { try { return await call(path, body as In, o?.headers ?? {}); } catch (e) { if (e instanceof No) throw new Refused(e.message, e.code); console.error(e); throw new Refused("Something went wrong and nothing was saved. Try again.", 500); } },
  listen,
  download: async (file) => new Blob([backupOf(file) as BlobPart]),
});
const as = /^#as-([a-z]+)(?:~([\w-]+))?$/.exec(location.hash);
if (as) { await call("/api/login", { login: as[1] }).catch(() => {}); try { history.replaceState(null, "", `#${as[2] ?? "floor"}`); } catch { location.hash = as[2] ?? "floor"; } }
await import("../web/main");
