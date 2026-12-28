export type Id = string;
export type Role = "owner" | "doctor" | "tenant" | "reception";
/** A person who signs in. A doctor's login has the same id as the doctor in the diary. */
export interface User { id: Id; name: string; role: Role; job: string }
export type Status = "booked" | "arrived" | "inroom" | "done" | "noshow" | "cancelled";
export type Mode = "UPI" | "Cash" | "Card" | "Bank transfer";

/** `does` lists the treatments this doctor may do. The owner sets it from the doctor's registration. */
export interface Doctor { id: Id; name: string; short: string; title: string; qual: string; reg: string; does: Id[]; off: string[]; from: number; to: number }
export interface Room { id: Id; name: string }
export interface Machine { id: Id; name: string }
export interface Service {
  id: Id; name: string; mins: number; paise: number; rooms: Id[]; machine?: Id;
  uses: { item: Id; qty: number }[];
}
export interface Patient {
  id: Id; no: string; name: string; age: number; gender: "F" | "M" | "X"; mobile: string;
  allergies: string[]; concern: string; source: string; since: string; guardian?: string;
  /** Treatments with a signed consent on file. */
  consents: Id[];
  /** Agreed to offers. Kept apart from consent to treatment. */
  offers: boolean;
}
export interface Appt {
  id: Id; patient: Id; doctor: Id; room: Id; machine?: Id; service: Id;
  date: string; start: number; mins: number; status: Status;
  pack?: Id; invoice?: Id; note?: string; by?: Id;
}
export interface Block { doctor: Id; date: string; start: number; mins: number; why: string }
export interface Pack {
  id: Id; patient: Id; name: string; service: Id; total: number; used: Id[]; expiry: string; invoice: Id;
}
export interface Payment { paise: number; mode: Mode; date: string; time: number }
export interface Invoice {
  id: Id; patient: Id; date: string; lines: { label: string; qty: number; paise: number }[];
  payments: Payment[]; cancelled?: string;
}
export interface Batch { no: string; expiry: string; qty: number }
export interface Item {
  id: Id; name: string; kind: "Medicine" | "Consumable" | "Retail"; unit: string;
  reorder: number; paise: number; full: number; contains: string[]; dose: string; batches: Batch[];
}
export interface Rx {
  id: Id; patient: Id; doctor: Id; date: string; version: number;
  lines: { item: Id; name: string; dose: string }[]; advice: string; follow: string;
}
export interface Log { date: string; time: number; who: Id; what: string; patient?: Id }
export interface Follow { id: Id; patient: Id; why: string; date: string; done: boolean }

export interface Clinic {
  patients: Patient[]; appts: Appt[]; blocks: Block[]; packs: Pack[]; invoices: Invoice[];
  items: Item[]; rx: Rx[]; follows: Follow[]; log: Log[]; stock: { date: string; item: Id; batch: string; qty: number; why: string }[];
  nextInvoice: number;
}
