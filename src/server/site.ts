import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { brotliCompressSync, constants } from "node:zlib";

// Hands out the built website from a folder. The list of files is made at the start, so an address can never reach another file.

export type Site = (r: Request, path: string) => Response | null;
const TYPE: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".mp4": "video/mp4", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".wasm": "application/wasm" };
/** Each page may run its own files and the small script inside it, whose print is named here. Nothing comes from another place. */
const csp = (page: string) => `default-src 'none'; script-src 'self' ${[...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1] ?? "").digest("base64")}'`).join(" ")} 'wasm-unsafe-eval'; frame-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self'; font-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`;
export function openSite(dir: string): Site | null {
  if (!existsSync(join(dir, "index.html"))) return null;
  interface One { file: string; size: number; tag: string; type: string; small: Uint8Array | null; gz: Uint8Array | null; forever: boolean; csp: string }
  const files = new Map<string, One>();
  for (const x of readdirSync(dir, { recursive: true }) as string[]) {
    const file = join(dir, x), type = TYPE[extname(file)];
    if (!type || !statSync(file).isFile()) continue;
    const data = readFileSync(file), text = /^text|svg|wasm/.test(type), name = `/${relative(dir, file).split(sep).join("/")}`;
    const one: One = { file, size: data.length, type, tag: `"${createHash("sha256").update(data).digest("hex").slice(0, 20)}"`, small: text ? brotliCompressSync(data, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }) : null, gz: text ? Bun.gzipSync(data) : null, forever: /-[0-9a-z]{8}\.\w+$/.test(name), csp: type.startsWith("text/html") ? csp(data.toString()) : "" };
    files.set(name, one);
    if (name.endsWith("/index.html")) files.set(name.slice(0, -10), one);
  }
  return (r, path) => {
    const f = files.get(path);
    if (!f) return files.has(`${path}/`) ? new Response(null, { status: 308, headers: { location: `${path}/` } }) : null;
    const h: Record<string, string> = { "content-type": f.type, etag: f.tag, "cache-control": f.forever ? "public, max-age=31536000, immutable" : "no-cache", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "strict-transport-security": "max-age=31536000", vary: "accept-encoding" };
    if (f.csp) h["content-security-policy"] = f.csp;
    if (r.headers.get("if-none-match") === f.tag) return new Response(null, { status: 304, headers: h });
    const takes = r.headers.get("accept-encoding") ?? "";
    if (f.small && /\bbr\b/.test(takes)) return new Response(f.small as Uint8Array<ArrayBuffer>, { headers: { ...h, "content-encoding": "br" } });
    if (f.gz && /\bgzip\b/.test(takes)) return new Response(f.gz as Uint8Array<ArrayBuffer>, { headers: { ...h, "content-encoding": "gzip" } });
    // Safari plays a film only when the server can send a part of it.
    const m = /^bytes=(\d*)-(\d*)$/.exec(r.headers.get("range") ?? "");
    if (m && (m[1] || m[2])) {
      const from = m[1] ? Number(m[1]) : Math.max(0, f.size - Number(m[2])), to = m[1] && m[2] ? Math.min(Number(m[2]), f.size - 1) : f.size - 1;
      if (from > to) return new Response(null, { status: 416, headers: { ...h, "content-range": `bytes */${f.size}` } });
      return new Response(Bun.file(f.file).slice(from, to + 1), { status: 206, headers: { ...h, "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${f.size}` } });
    }
    return new Response(Bun.file(f.file), { headers: { ...h, "accept-ranges": "bytes" } });
  };
}
