import { Empty } from "./bits";

// Asking a colleague for help, from any screen, and answering.

export interface AskFrom { kind: "ask"; what?: "help" | "sale" | "refund" | "order"; to?: number | string; appt?: number; patient?: number; invoice?: string; item?: number; about?: string }
export function Ask({ from }: { from: AskFrom }) { return <Empty>{from.about ?? ""}</Empty>; }
/** Everything that waits for me, and the answers to what I asked. */
export function Asks() { return <Empty>Nothing waits for you.</Empty>; }
