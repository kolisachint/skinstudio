declare module "sql.js/dist/sql-asm.js" {
  type Val = string | number | null | Uint8Array;
  interface Statement { bind(p: Val[]): boolean; step(): boolean; getAsObject(): Record<string, Val>; free(): void }
  interface Database { run(sql: string, p?: Val[]): void; exec(sql: string): { values: Val[][] }[]; prepare(sql: string): Statement; export(): Uint8Array; close(): void }
  export default function init(): Promise<{ Database: new (data?: Uint8Array) => Database }>;
}
