import type { Sql } from "sql.js/dist/sql-asm.js";
/** Where the small, fast build of SQLite lies. Empty in a page that must hold everything inside itself. */
declare const WASM: string;
export const sql = async (): Promise<Sql> => WASM
  ? await (await import("sql.js/dist/sql-wasm-browser.js")).default({ locateFile: () => new URL(WASM, document.baseURI).href })
  : await (await import("sql.js/dist/sql-asm.js")).default();
