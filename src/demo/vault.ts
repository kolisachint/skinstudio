// Where the demo keeps its data between pages and reloads: in this browser, and nowhere else.
// Some pages may not store anything, for example inside a strict frame. Then the page around this one keeps it in memory.

export interface Kept { stamp: string; day: string; bytes: Uint8Array; made?: string }
const NAME = "skin-studio-demo", ASKS = "skin-requests";
interface Vault { load(): Promise<Kept | null>; save(k: Kept): Promise<void> }

function open(): Promise<IDBDatabase> {
  return new Promise((yes, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore("kept"); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); setTimeout(() => no(new Error("slow")), 3000); });
}
const own = async (): Promise<Vault> => {
  const db = await open(), go = <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => new Promise<T>((yes, no) => { const r = f(db.transaction("kept", mode).objectStore("kept")); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
  return { load: async () => (await go("readonly", (s) => s.get("all")) as Kept | undefined) ?? null, save: async (k) => { await go("readwrite", (s) => s.put(k, "all")); } };
};
/** Asks the page around this one. It answers only to its own frames. */
const parent = (): Vault => {
  let n = 0;
  const ask = (what: object): Promise<unknown> => new Promise((yes) => { const id = ++n, hear = (e: MessageEvent) => { if (e.source === window.parent && e.data?.skin === "answer" && e.data.id === id) { removeEventListener("message", hear); yes(e.data.value); } }; addEventListener("message", hear); window.parent.postMessage({ skin: "ask", id, ...what }, "*"); setTimeout(() => { removeEventListener("message", hear); yes(null); }, 1500); });
  return { load: async () => { const v = await ask({ what: "load" }) as { kept: Kept | null; asks: unknown[] } | null; if (v?.asks.length) more.push(...v.asks); return v?.kept ?? null; }, save: async (k) => { await ask({ what: "save", kept: k }); } };
};
const more: unknown[] = [];
let v: Promise<Vault> | null = null;
export const vault = (): Promise<Vault> => (v ??= own().catch(() => (window.parent === window ? { load: async () => null, save: async () => {} } : parent())));

/** Requests that the website's form left for reception. */
export function takeAsks(): Record<string, unknown>[] {
  const out = more.splice(0) as Record<string, unknown>[];
  try { const s = localStorage.getItem(ASKS); if (s) { localStorage.removeItem(ASKS); out.push(...JSON.parse(s) as Record<string, unknown>[]); } } catch { /* nothing is stored here */ }
  return out;
}
/** Tells when another page of this demo changed something. */
export function hearOthers(f: () => void): (() => void) {
  let tell = () => {};
  try { const c = new BroadcastChannel(NAME); c.onmessage = f; tell = () => c.postMessage(1); } catch { /* one page only */ }
  window.addEventListener("storage", (e) => { if (e.key === ASKS && e.newValue) f(); });
  return tell;
}
