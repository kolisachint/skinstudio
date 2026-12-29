// Lists of words that the server and the screens share.

export type Role = "owner" | "doctor" | "reception" | "staff" | "tenant";
export const ROLE: Record<Role, string> = { owner: "Owner", doctor: "Doctor", reception: "Reception", staff: "Treatment staff", tenant: "Tenant doctor" };
export const STATUS: Record<string, string> = { booked: "Booked", confirmed: "Confirmed", arrived: "Waiting", inroom: "In room", done: "Done", noshow: "No-show", cancelled: "Cancelled" };
/** Everyone in the demo signs in with this one. */
export const DEMO_PASSWORD = "skin-studio-demo";
export const MODES = ["UPI", "Cash", "Card", "Bank transfer"] as const;
export type Flag = "expired" | "low" | "d30" | "d60" | "d90";
export const FLAG: Record<Flag, string> = { expired: "Expired stock", low: "Low", d30: "Ends in 30 days", d60: "Ends in 60 days", d90: "Ends in 90 days" };
export const EXPORTS = { bills: "Bills", payments: "Payments", visits: "Visits", patients: "Patients", stock: "Stock", expenses: "Money out and rent", leads: "Enquiries" } as const;
export type Export = keyof typeof EXPORTS;
export const TONES = [["coral", "Coral"], ["aqua", "Aqua"], ["pink", "Pink"], ["sand", "Sand"], ["violet", "Violet"], ["leaf", "Leaf"]] as const;
