import type { Appt, Block, Clinic, Doctor, Invoice, Item, Machine, Mode, Pack, Patient, Room, Service, User } from "./types";
import { addDays, TODAY, weekday } from "./format";

// Every person, number and price here is invented for the demo.

export const DOCTORS: Doctor[] = [
  { id: "an", name: "Dr. Ananya Deshmukh", short: "Dr. Ananya", title: "Owner doctor", qual: "BHMS", reg: "DEMO-H-101", does: ["consult", "homeo"], off: ["Sunday"], from: 600, to: 1140 },
  { id: "ro", name: "Dr. Rohan Kulkarni", short: "Dr. Rohan", title: "Assistant doctor", qual: "MD Dermatology", reg: "DEMO-M-202", does: ["consult", "lhr", "yagt", "hydraf", "hifut", "prp"], off: ["Thursday", "Sunday"], from: 600, to: 1140 },
  { id: "me", name: "Dr. Meera Joshi", short: "Dr. Meera", title: "Tenant doctor", qual: "MD Dermatology", reg: "DEMO-M-303", does: ["consult"], off: ["Monday", "Wednesday", "Sunday"], from: 660, to: 1140 },
];
export const USERS: User[] = [
  { id: "an", name: "Dr. Ananya", role: "owner", job: "Owner" },
  { id: "ro", name: "Dr. Rohan", role: "doctor", job: "Doctor" },
  { id: "me", name: "Dr. Meera", role: "tenant", job: "Tenant doctor" },
  { id: "ka", name: "Kavita", role: "reception", job: "Reception" },
];
/** The tenant doctor rents a room and keeps a separate list of patients. */
export const TENANT = "me";
export const ROOMS: Room[] = [
  { id: "r1", name: "Consult room" },
  { id: "r2", name: "Laser room" },
  { id: "r3", name: "Skin care room" },
  { id: "r4", name: "Tenant room" },
];
export const MACHINES: Machine[] = [
  { id: "diode", name: "Diode laser" },
  { id: "yag", name: "ND YAG laser" },
  { id: "hifu", name: "HIFU" },
  { id: "hydra", name: "Hydrafacial" },
];
export const SERVICES: Service[] = [
  { id: "consult", name: "Consultation", mins: 20, paise: 80_000, rooms: ["r1", "r4"], uses: [] },
  { id: "homeo", name: "Homeopathy follow-up", mins: 20, paise: 60_000, rooms: ["r1"], uses: [] },
  { id: "lhr", name: "Laser hair removal", mins: 45, paise: 350_000, rooms: ["r2"], machine: "diode", uses: [{ item: "gel", qty: 1 }, { item: "razor", qty: 1 }] },
  { id: "yagt", name: "ND YAG laser", mins: 30, paise: 400_000, rooms: ["r2"], machine: "yag", uses: [{ item: "gel", qty: 1 }] },
  { id: "hydraf", name: "Hydrafacial", mins: 45, paise: 450_000, rooms: ["r3"], machine: "hydra", uses: [{ item: "tips", qty: 1 }] },
  { id: "hifut", name: "HIFU", mins: 60, paise: 1_800_000, rooms: ["r3"], machine: "hifu", uses: [{ item: "gel", qty: 2 }] },
  { id: "prp", name: "PRP", mins: 60, paise: 600_000, rooms: ["r3"], uses: [{ item: "prpkit", qty: 1 }] },
];

const people: [string, number, "F" | "M", string, string, string[]?][] = [
  ["Aarti Pawar", 31, "F", "Pigmentation", "Google"],
  ["Kiran Shinde", 27, "M", "Beard line shaping", "Social media"],
  ["Sunita Gaikwad", 46, "F", "Eczema", "Existing client", ["Fragrance"]],
  ["Pooja Nair", 34, "F", "Dull skin", "WhatsApp"],
  ["Vikram Salunkhe", 52, "M", "Loose jawline", "BNI"],
  ["Sneha Bhosale", 24, "F", "Acne", "Walk-in", ["Salicylic acid"]],
  ["Farhan Shaikh", 38, "M", "Psoriasis", "Existing client", ["Lactose"]],
  ["Neha Jadhav", 29, "F", "Underarm and leg hair", "BNI"],
  ["Rutuja More", 22, "F", "Acne marks", "Social media"],
  ["Imran Qureshi", 41, "M", "Hair thinning", "Google"],
  ["Lata Kamble", 58, "F", "Fine lines", "Existing client", ["Latex"]],
  ["Mihir Apte", 33, "M", "Open pores", "IT camp"],
  ["Shruti Phadke", 36, "F", "Melasma", "Existing client", ["Fragrance", "Lactose"]],
  ["Gauri Chavan", 26, "F", "Facial hair", "WhatsApp"],
  ["Tanvi Rane", 30, "F", "Uneven tone", "IT camp"],
  ["Omkar Thorat", 28, "M", "Tattoo fading", "Social media"],
  ["Deepa Iyer", 49, "F", "Sagging skin", "BNI"],
  ["Yash Mane", 16, "M", "Teenage acne", "Walk-in"],
  ["Anjali Sathe", 43, "F", "Rosacea", "Tenant doctor", ["Fragrance"]],
  ["Ritika Menon", 32, "F", "Bridal prep", "Google"],
  ["Sagar Wagh", 35, "M", "Back hair", "IT camp"],
  ["Meenal Gokhale", 61, "F", "Dry skin", "Existing client"],
  ["Zoya Khan", 25, "F", "Dark circles", "WhatsApp"],
  ["Prasad Lele", 47, "M", "Warts", "Tenant doctor"],
  ["Isha Bapat", 39, "F", "Pigmentation", "Tenant doctor"],
];
const PATIENTS: Patient[] = people.map(([name, age, gender, concern, source, allergies], i) => ({
  id: `p${i + 1}`, no: `SS-${String(i + 1).padStart(4, "0")}`, name, age, gender,
  mobile: `00000 ${String(i + 1).padStart(5, "0")}`, allergies: allergies ?? [], concern, source,
  since: addDays(TODAY, -(20 + ((i * 37) % 400))),
  consents: ["p9", "p16"].includes(`p${i + 1}`) ? [] : ["lhr", "yagt", "hydraf", "hifut", "prp"], offers: i % 3 === 0,
  ...(age < 18 ? { guardian: "Sandhya Mane (mother), consent signed" } : {}),
}));

const d = (n: number) => addDays(TODAY, n);
const ITEMS: Item[] = [
  { id: "graph", name: "Graphites 200C", kind: "Medicine", unit: "bottle", reorder: 6, paise: 18_000, full: 30, contains: ["Lactose"], dose: "4 pills, twice a day, 14 days", batches: [{ no: "GR-118", expiry: d(24), qty: 5 }, { no: "GR-131", expiry: d(410), qty: 14 }] },
  { id: "natrum", name: "Natrum Mur 30C", kind: "Medicine", unit: "bottle", reorder: 6, paise: 16_000, full: 24, contains: ["Lactose"], dose: "4 pills, once a day, 21 days", batches: [{ no: "NM-064", expiry: d(300), qty: 12 }] },
  { id: "thuja", name: "Thuja 30C drops", kind: "Medicine", unit: "bottle", reorder: 5, paise: 21_000, full: 20, contains: [], dose: "5 drops in water, twice a day, 14 days", batches: [{ no: "TH-020", expiry: d(-9), qty: 3 }, { no: "TH-027", expiry: d(220), qty: 8 }] },
  { id: "gel", name: "Cooling gel", kind: "Consumable", unit: "sachet", reorder: 20, paise: 4_000, full: 80, contains: [], dose: "", batches: [{ no: "CG-77", expiry: d(75), qty: 22 }, { no: "CG-81", expiry: d(260), qty: 30 }] },
  { id: "razor", name: "Disposable razor", kind: "Consumable", unit: "piece", reorder: 15, paise: 2_500, full: 60, contains: [], dose: "", batches: [{ no: "RZ-09", expiry: d(700), qty: 9 }] },
  { id: "tips", name: "Hydrafacial tip", kind: "Consumable", unit: "piece", reorder: 8, paise: 35_000, full: 30, contains: [], dose: "", batches: [{ no: "HT-40", expiry: d(52), qty: 4 }, { no: "HT-44", expiry: d(330), qty: 12 }] },
  { id: "prpkit", name: "PRP kit", kind: "Consumable", unit: "kit", reorder: 4, paise: 90_000, full: 12, contains: ["Latex"], dose: "", batches: [{ no: "PK-12", expiry: d(140), qty: 3 }] },
  { id: "spf", name: "Sunscreen SPF 50", kind: "Retail", unit: "tube", reorder: 8, paise: 65_000, full: 30, contains: [], dose: "Two fingers' length, every morning, daily", batches: [{ no: "SF-201", expiry: d(41), qty: 6 }, { no: "SF-219", expiry: d(390), qty: 15 }] },
  { id: "moist", name: "Barrier moisturiser", kind: "Retail", unit: "tube", reorder: 6, paise: 72_000, full: 24, contains: ["Fragrance"], dose: "Thin layer, twice a day, 30 days", batches: [{ no: "BM-55", expiry: d(180), qty: 11 }] },
  { id: "wash", name: "Clearing face wash", kind: "Retail", unit: "bottle", reorder: 6, paise: 48_000, full: 24, contains: ["Salicylic acid"], dose: "Once a day at night, 30 days", batches: [{ no: "FW-31", expiry: d(88), qty: 5 }] },
  { id: "serum", name: "Vitamin C serum", kind: "Retail", unit: "bottle", reorder: 5, paise: 110_000, full: 20, contains: [], dose: "3 drops, every morning, 30 days", batches: [{ no: "VC-17", expiry: d(150), qty: 10 }] },
];

export const svc = (id: string): Service => {
  const s = SERVICES.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown service ${id}`);
  return s;
};

export function overlap(a: number, am: number, b: number, bm: number): boolean {
  return a < b + bm && b < a + am;
}

export function makeSeed(): Clinic {
  const appts: Appt[] = [];
  const invoices: Invoice[] = [];
  let n = 201;
  const bill = (patient: string, date: string, label: string, paise: number, paid: number, mode: Mode, time: number): string => {
    const id = `INV-${String(n++).padStart(4, "0")}`;
    invoices.push({ id, patient, date, lines: [{ label, qty: 1, paise }], payments: paid > 0 ? [{ paise: paid, mode, date, time }] : [] });
    return id;
  };

  // Package sales first, so invoice numbers run in date order.
  const packs: Pack[] = [
    { id: "k2", patient: "p2", name: "Laser hair removal, 8 sessions", service: "lhr", total: 8, used: ["old1", "old2"], expiry: d(210), invoice: bill("p2", d(-96), "Laser hair removal, 8 sessions", 2_400_000, 2_400_000, "Card", 720) },
    { id: "k3", patient: "p12", name: "Hydrafacial, 4 sessions", service: "hydraf", total: 4, used: ["old3", "old4", "old5"], expiry: d(12), invoice: bill("p12", d(-80), "Hydrafacial, 4 sessions", 1_600_000, 1_600_000, "UPI", 800) },
    { id: "k4", patient: "p21", name: "Laser hair removal, 6 sessions", service: "lhr", total: 6, used: ["old6"], expiry: d(150), invoice: bill("p21", d(-34), "Laser hair removal, 6 sessions", 1_800_000, 900_000, "UPI", 1000) },
    { id: "k1", patient: "p8", name: "Laser hair removal, 6 sessions", service: "lhr", total: 6, used: [], expiry: d(180), invoice: bill("p8", d(-8), "Laser hair removal, 6 sessions", 1_800_000, 1_000_000, "UPI", 760) },
  ];

  const blocks: Block[] = [];
  for (let k = -7; k <= 7; k++) {
    for (const doc of ["an", "ro"]) blocks.push({ doctor: doc, date: d(k), start: 840, mins: 30, why: "Lunch" });
  }
  blocks.push({ doctor: "an", date: d(2), start: 960, mins: 120, why: "Leave" });

  // Two weeks around today. A small repeatable generator keeps the demo the same on every visit.
  let r = 7;
  const rand = (max: number) => { r = (r * 16_807) % 2_147_483_647; return r % max; };
  const plan = ["consult", "lhr", "homeo", "hydraf", "yagt", "prp", "consult"];
  let turn = 0;
  const own = ["p19", "p24", "p25"]; // the tenant doctor's patients
  for (let k = -7; k <= 7; k++) {
    const date = d(k);
    if (k === 0 || weekday(date) === "Sunday") continue;
    plan.forEach((sid, i) => {
      const s = svc(sid);
      const tenant = sid === "consult" && i === 6;
      const doctor = tenant ? TENANT : sid === "consult" || sid === "homeo" ? "an" : "ro";
      const room = tenant ? "r4" : s.rooms[0] ?? "r1";
      let patient = `p${1 + ((turn++ * 7) % 25)}`;
      if (tenant) patient = own[Math.abs(k) % 3] ?? "p19";
      else if (own.includes(patient)) patient = `p${1 + ((turn * 5) % 18)}`;
      if (DOCTORS.find((x) => x.id === doctor)?.off.includes(weekday(date))) return;
      const from = tenant ? 660 : 600;
      for (let start = from + rand(4) * 30; start + s.mins <= 1140; start += 15) {
        const busy = appts.some((a) => a.date === date && overlap(a.start, a.mins, start, s.mins) &&
          (a.doctor === doctor || a.room === room || a.patient === patient || (s.machine !== undefined && a.machine === s.machine)))
          || blocks.some((b) => b.date === date && b.doctor === doctor && overlap(b.start, b.mins, start, s.mins));
        if (busy) continue;
        const roll = rand(20);
        const status = k > 0 ? "booked" : roll === 0 ? "noshow" : roll === 1 ? "cancelled" : "done";
        const a: Appt = { id: `a${appts.length + 1}`, patient, doctor, room, service: sid, date, start, mins: s.mins, status, ...(s.machine ? { machine: s.machine } : {}) };
        if (status === "done" && !tenant) {
          const part = rand(9) === 0;
          const modes: Mode[] = ["UPI", "UPI", "Cash", "Card"];
          a.invoice = bill(patient, date, s.name, s.paise, part ? Math.round(s.paise / 200_000) * 100_000 : s.paise, modes[rand(4)] ?? "UPI", start + s.mins + 5);
        }
        if (status === "done") { a.note = s.uses.length ? "No reaction seen." : "Reviewed. Plan unchanged."; a.by = doctor; }
        appts.push(a);
        break;
      }
    });
  }

  // Today, told by hand: a full morning with people in every state.
  type Row = [string, string, string, string, number, Appt["status"], string?];
  const day: Row[] = [
    ["p1", "an", "r1", "consult", 600, "done"],
    ["p2", "ro", "r2", "lhr", 600, "done", "k2"],
    ["p3", "an", "r1", "homeo", 620, "done"],
    ["p4", "ro", "r3", "hydraf", 645, "done"],
    ["p20", "an", "r1", "consult", 645, "booked"],
    ["p6", "an", "r1", "consult", 680, "inroom"],
    ["p5", "ro", "r3", "hifut", 690, "inroom"],
    ["p7", "an", "r1", "homeo", 700, "arrived"],
    ["p8", "ro", "r2", "lhr", 750, "arrived", "k1"],
    ["p9", "ro", "r3", "hydraf", 795, "booked"],
    ["p10", "an", "r1", "consult", 780, "booked"],
    ["p14", "ro", "r2", "lhr", 870, "booked"],
    ["p11", "ro", "r3", "prp", 915, "booked"],
    ["p16", "ro", "r2", "yagt", 975, "booked"],
    ["p19", "me", "r4", "consult", 690, "inroom"],
    ["p24", "me", "r4", "consult", 720, "arrived"],
    ["p12", "ro", "r3", "hydraf", 1020, "booked", "k3"],
    ["p13", "an", "r1", "homeo", 1050, "booked"],
    ["p25", "me", "r4", "consult", 960, "booked"],
  ];
  day.forEach(([patient, doctor, room, service, start, status, pack], i) => {
    const s = svc(service);
    appts.push({ id: `t${i + 1}`, patient, doctor, room, service, date: TODAY, start, mins: s.mins, status, ...(s.machine ? { machine: s.machine } : {}), ...(pack ? { pack } : {}) });
  });
  const today = (id: string): Appt => {
    const a = appts.find((x) => x.id === id);
    if (!a) throw new Error(id);
    return a;
  };
  today("t1").invoice = bill("p1", TODAY, "Consultation", 80_000, 80_000, "UPI", 622);
  today("t3").invoice = bill("p3", TODAY, "Homeopathy follow-up", 60_000, 0, "UPI", 642);
  today("t4").invoice = bill("p4", TODAY, "Hydrafacial", 450_000, 200_000, "Card", 692);
  packs[0]?.used.push("t2");
  for (const [id, by, note] of [["t1", "an", "New patient. Photos and history taken."], ["t2", "ro", "No reaction seen."], ["t3", "an", "Itching is less. Same medicine again."], ["t4", "ro", "Mild redness, settled in the clinic."]] as const) { today(id).note = note; today(id).by = by; }

  return {
    patients: PATIENTS.map((p) => ({ ...p })), appts, blocks, packs, invoices,
    items: ITEMS.map((i) => ({ ...i, batches: i.batches.map((b) => ({ ...b })) })),
    rx: [
      { id: "rx1", patient: "p7", doctor: "an", date: d(-21), version: 1, lines: [{ item: "thuja", name: "Thuja 30C drops", dose: "5 drops in water, twice a day, 14 days" }], advice: "Keep the skin moist. Avoid hot showers.", follow: TODAY },
      { id: "rx2", patient: "p3", doctor: "an", date: TODAY, version: 1, lines: [{ item: "graph", name: "Graphites 200C", dose: "4 pills, twice a day, 14 days" }], advice: "Cotton clothes only on the affected area.", follow: d(14) },
      { id: "rx3", patient: "p6", doctor: "an", date: d(-30), version: 1, lines: [{ item: "spf", name: "Sunscreen SPF 50", dose: "Two fingers' length, every morning, daily" }], advice: "Do not pick at spots.", follow: TODAY },
      { id: "rx4", patient: "p13", doctor: "an", date: d(-28), version: 1, lines: [{ item: "thuja", name: "Thuja 30C drops", dose: "5 drops in water, twice a day, 14 days" }], advice: "Wear a wide hat outdoors.", follow: TODAY },
      { id: "rx5", patient: "p24", doctor: "me", date: d(-7), version: 1, lines: [{ item: "moist", name: "Barrier moisturiser", dose: "Thin layer, twice a day, 30 days" }], advice: "Keep the area dry.", follow: TODAY },
    ],
    follows: [
      { id: "f1", patient: "p17", why: "30 days after HIFU", date: TODAY, done: false },
      { id: "f2", patient: "p23", why: "7 days after Hydrafacial", date: TODAY, done: false },
      { id: "f3", patient: "p12", why: "Package expires in 12 days", date: TODAY, done: false },
    ],
    log: [{ date: TODAY, time: 600, who: "an", what: "Signed in" }],
    stock: [], nextInvoice: n,
  };
}
