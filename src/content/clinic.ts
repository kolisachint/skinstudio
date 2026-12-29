import { type Fact, sample } from "./sample";

// Who and where the clinic is. The website and the app's demo both read this file.

export const clinic = {
  name: "The Skin Studio", city: "Pune",
  address: sample("12 Sample Lane, Demo Nagar, Pune 411000", "Address, how to find the door, and parking"),
  phone: sample("00000 00000", "Phone and WhatsApp number"),
  email: sample("hello@skinstudio.example", "E-mail address"),
  /** Minutes after midnight. */
  open: sample(600, "Opening hours and the weekly day off"), close: sample(1140, "Opening hours and the weekly day off"), closed: ["Sunday"],
  complaints: sample("Dr. Ananya Deshmukh, at the desk or by phone", "Who answers a complaint, and how fast"),
  licence: sample("SAMPLE-0000", "Clinic registration or licence numbers, if the clinic has them"),
};

export type Tone = "coral" | "aqua" | "pink" | "sand" | "violet" | "leaf";
/** How the drawn portrait looks. A drawing stands in for a photo, so nobody is mistaken for a real doctor. */
export interface Portrait { skin: string; hair: string; style: "bun" | "short" | "long"; coat: string; glasses?: boolean; beard?: boolean }
export interface Doctor {
  id: number; login: string; name: string; short: string; qual: string; reg: string; system: "homeopathy" | "modern";
  does: number[]; off: string[]; start: number; tone: Tone; job: string; about: string; speaks: string; own?: boolean; portrait: Portrait;
}
const NEED = "For each doctor: name, degree, council and registration number, working days, languages, a short profile, and a photo for the doctors page";
const doctor = (d: Doctor): Fact<Doctor> => sample(d, NEED);
// Service numbers are in treatments.ts.
export const doctors: Fact<Doctor>[] = [
  doctor({ id: 1, login: "owner", name: "Dr. Ananya Deshmukh", short: "Dr. Ananya", qual: "BHMS", reg: "SAMPLE-0001", system: "homeopathy", does: [1, 2], off: ["Sunday"], start: 600, tone: "coral",
    job: "Homeopathic physician, runs the clinic", about: "Sees new patients for a first talk and follows long-standing skin complaints. Sends you to a dermatologist when a complaint needs one.", speaks: "Marathi, Hindi, English", portrait: { skin: "#b97a56", hair: "#2a1520", style: "bun", coat: "#fff6f2" } }),
  doctor({ id: 2, login: "doctor", name: "Dr. Rohan Kulkarni", short: "Dr. Rohan", qual: "MD Dermatology", reg: "SAMPLE-0002", system: "modern", does: [1, 3, 4, 5, 6, 7], off: ["Thursday", "Sunday"], start: 600, tone: "aqua",
    job: "Dermatologist", about: "Examines your skin, decides whether a machine treatment suits it, and is in charge of every laser, HIFU, Hydrafacial and PRP session.", speaks: "Marathi, Hindi, English", portrait: { skin: "#a86a48", hair: "#1c1016", style: "short", coat: "#ffffff", glasses: true, beard: true } }),
  doctor({ id: 3, login: "tenant", name: "Dr. Meera Joshi", short: "Dr. Meera", qual: "MD Dermatology", reg: "SAMPLE-0003", system: "modern", does: [1], off: ["Monday", "Wednesday", "Sunday"], start: 660, tone: "pink", own: true,
    job: "Visiting dermatologist with a practice of her own", about: "Uses a room here on some days. She keeps her own patient records, and our team cannot read them.", speaks: "Marathi, English", portrait: { skin: "#cf9670", hair: "#3a1d1a", style: "long", coat: "#fff6f2" } }),
];
export const staff = [{ login: "reception", name: "Kavita Sawant" }, { login: "staff", name: "Suresh Patil" }];

export interface Room { key: string; name: string; tenant: boolean; plan: string; about: Fact; picture: string }
const CLEAN = "How you clean and sterilise, who services the machines and when, and which emergency kit stands ready";
const ROOM = "Photos of the reception and of each room, taken without patients";
export const rooms: Room[] = [
  { key: "consult", name: "Consult room", tenant: false, plan: "desk", about: "Every first visit starts here, at a table and not on a treatment bed.", picture: "room-consult" },
  { key: "laser", name: "Laser room", tenant: false, plan: "laser", about: sample("The light stays inside, and everybody in the room wears eye shields.", CLEAN), picture: "room-laser-room" },
  { key: "care", name: "Skin care room", tenant: false, plan: "care", about: sample("For Hydrafacial, HIFU and PRP. New tips, blades and needles for each person.", CLEAN), picture: "room-care-room" },
  { key: "tenant", name: "Tenant room", tenant: true, plan: "desk", about: "", picture: "" },
];
export const pictures = { rooms: sample("Computer-made pictures", ROOM), films: sample("Computer-made films", "If you want: a short film of the clinic, and of each treatment on a staff member who agrees") };
export const machines = ["Diode laser", "ND YAG laser", "HIFU", "Hydrafacial"];
