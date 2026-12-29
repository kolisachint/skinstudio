import { type Ctx, put } from "./access";
import { addDays, addMonth, type Db, dmy, type Now, nowAt, weekday } from "./kit";
import { overlaps } from "./diary";
import { call } from "./flow";
import { makeLink } from "./links";
import { raise } from "./asks";
import { memberCall, packUsed } from "./bills";
import { DEMO_PASSWORD } from "./words";
import { clinic, doctors, machines, rooms, staff } from "../content/clinic";
import { products } from "../content/products";
import { plain } from "../content/sample";
import { treatments } from "../content/treatments";

// Two ways to start: an empty clinic with its lists, or the demo. Every person, number and price in the demo is invented.
// Treatments, doctors, rooms and products come from src/content, the same files the website is built from.

export { DEMO_PASSWORD };
const DOCTORS = doctors.map(plain), login = (l: string) => [l, DOCTORS.find((d) => d.login === l)?.name ?? staff.find((x) => x.login === l)?.name ?? ""] as const;
export const DEMO_LOGINS = [login("owner"), login("doctor"), login("reception"), login("staff"), login("tenant")];
/** Who can sign in to the demo now, with the people that the owner added in Team. */
export async function demoLogins(db: Db): Promise<{ login: string; name: string }[]> {
  const all = await db.all<{ login: string; name: string }>("select login, name from users where active = 1 order by id"), at = (l: string) => { const n = DEMO_LOGINS.findIndex((x) => x[0] === l); return n < 0 ? DEMO_LOGINS.length : n; };
  return all.sort((a, b) => at(a.login) - at(b.login)).map(({ login, name }) => ({ login, name }));
}
const CONSULT = 1, HOMEO = 2, LHR = 3, YAG = 4, HYDRA = 5, HIFU = 6, PRP = 7;
const GRAPH = 1, NATRUM = 2, THUJA = 3, GEL = 4, RAZOR = 5, TIPS = 6, KIT = 7, SPF = 8, MOIST = 9, WASH = 10, SERUM = 11;

// [name, minutes, paise, rooms, machine, treatment, homeo, uses]
const SERVICES: [string, number, number, number[], number | null, number, number, [number, number][]][] = [...treatments].sort((a, b) => a.id - b.id).map((t) => [t.name, t.mins, plain(t.price), t.rooms, t.machine, t.treatment ? 1 : 0, t.homeo ? 1 : 0, t.uses]);
const KEPT = "I can ask questions now or later, and I can stop at any time. I may withdraw this consent before the treatment starts.";
const RISK: Record<number, string> = {
  [LHR]: "Laser light heats the hair root. Several sessions are needed, and some hair can grow back. The skin can be red, sore or darker for a while. Burns, blisters and scars are rare. I will tell the doctor about sun exposure, medicines and pregnancy, and I will keep the area out of the sun after the session.",
  [YAG]: "The laser breaks up pigment in the skin. Several sessions can be needed and the result differs between people. Redness, swelling, small scabs and a lighter or darker patch can follow. Scars are rare. I will keep the area out of the sun after the session.",
  [HYDRA]: "The skin is cleaned and washed with liquids by a machine tip. Redness for some hours is common. Stinging, dryness, spots or an allergic reaction can follow. I have told the doctor about my allergies.",
  [HIFU]: "Focused ultrasound heats the deeper skin to tighten it. The effect builds over some months and differs between people. Pain during the session, swelling, bruises and numb skin for a while can follow. Burns and nerve weakness are rare.",
  [PRP]: "Blood is taken from my arm, prepared, and put back into the skin or scalp with a needle. Pain, swelling and bruises for some days are common. Infection is rare. The result differs between people and more sessions can be needed. I have told the doctor about blood thinners and blood disorders.",
};
/** The lists both kinds of clinic start with. A real clinic starts with no prices. */
export async function base(db: Db, prices: boolean): Promise<void> {
  for (const r of rooms) await db.run("insert into rooms (name, tenant, plan) values (?,?,?)", r.name, r.tenant ? 1 : 0, r.plan);
  for (const m of machines) await db.run("insert into machines (name) values (?)", m);
  for (const [name, mins, paise, rooms, machine, treatment, homeo, uses] of SERVICES)
    await db.run("insert into services (name, mins, paise, rooms, machine, treatment, homeo, uses, gst) values (?,?,?,?,?,?,?,?,?)", name, mins, prices ? paise : 0, JSON.stringify(rooms), machine, treatment, homeo, JSON.stringify(prices ? uses.map(([item, qty]) => ({ item, qty })) : []), null);
  const text = async (kind: string, service: number | null, body: string) => await db.run("insert into consent_texts (kind, service, version, body) values (?,?,1,?)", kind, service, body);
  for (const [id, risk] of Object.entries(RISK)) await text("treatment", Number(id), `The doctor explained the treatment, its aim, the other choices and what happens without it. ${risk} ${KEPT}`);
  await text("treatment", null, `The doctor explained the treatment, its aim, its common and serious risks, the care after it, the other choices and what happens without it. ${KEPT}`);
  await text("photo", null, "The clinic may take photos of the treated area to follow my progress. The photos are part of my medical record. Only people who treat me can open them. I can withdraw this consent, and no new photos will be taken.");
  await text("marketing", null, "The clinic may show my photos to other people, for example on its website or in the clinic, without my name. This is my free choice and my treatment does not depend on it. I can withdraw this consent, and the clinic stops using the photos.");
  await text("offers", null, "The clinic may send me messages about offers and news on this number. This is my free choice. I can withdraw it at any time by telling the clinic.");
  for (const [name, body, promo] of [
    ["Visit reminder", "Hello {name}, this is {clinic}. We look forward to seeing you for your visit. Reply here if you need another time.", 0],
    ["After the treatment", "Hello {name}, this is {clinic}. How is your skin after the treatment? Please call us if anything worries you.", 0],
    ["Payment reminder", "Hello {name}, this is {clinic}. A part of your bill is still open. You can pay by UPI, card or cash at the desk.", 0],
    ["Answer to an enquiry", "Hello {name}, thank you for your interest in {clinic}. When may we call you to answer your questions?", 0],
    ["News from the clinic", "Hello {name}, {clinic} has new visiting hours this month. Reply STOP if you do not want these messages.", 1],
  ] as const) await db.run("insert into messages (name, body, promo) values (?,?,?)", name, body, promo);
}

const PEOPLE: [string, number, "F" | "M", string, string, string[]?][] = [
  ["Aarti Pawar", 31, "F", "Pigmentation", "Google"], ["Kiran Shinde", 27, "M", "Beard line shaping", "Social media"], ["Sunita Gaikwad", 46, "F", "Eczema", "Existing client", ["Fragrance"]],
  ["Pooja Nair", 34, "F", "Dull skin", "WhatsApp"], ["Vikram Salunkhe", 52, "M", "Loose jawline", "BNI"], ["Sneha Bhosale", 24, "F", "Acne", "Walk-in", ["Salicylic acid"]],
  ["Farhan Shaikh", 38, "M", "Psoriasis", "Existing client", ["Lactose"]], ["Neha Jadhav", 29, "F", "Underarm and leg hair", "BNI"], ["Rutuja More", 22, "F", "Acne marks", "Social media"],
  ["Imran Qureshi", 41, "M", "Hair thinning", "Google"], ["Lata Kamble", 58, "F", "Fine lines", "Existing client", ["Latex"]], ["Mihir Apte", 33, "M", "Open pores", "IT camp"],
  ["Shruti Phadke", 36, "F", "Melasma", "Existing client", ["Fragrance", "Lactose"]], ["Gauri Chavan", 26, "F", "Facial hair", "WhatsApp"], ["Tanvi Rane", 30, "F", "Uneven tone", "IT camp"],
  ["Omkar Thorat", 28, "M", "Tattoo fading", "Social media"], ["Deepa Iyer", 49, "F", "Sagging skin", "BNI"], ["Yash Mane", 16, "M", "Teenage acne", "Walk-in"],
  ["Anjali Sathe", 43, "F", "Rosacea", "Tenant doctor", ["Fragrance"]], ["Ritika Menon", 32, "F", "Bridal prep", "Google"], ["Sagar Wagh", 35, "M", "Back hair", "IT camp"],
  ["Meenal Gokhale", 61, "F", "Dry skin", "Existing client"], ["Zoya Khan", 25, "F", "Dark circles", "WhatsApp"], ["Prasad Lele", 47, "M", "Warts", "Tenant doctor"], ["Isha Bapat", 39, "F", "Pigmentation", "Tenant doctor"],
];
const cost = (name: string): number => plain(products.find((x) => x.name === name)?.price ?? 0);
/** Links that work only in the demo, so the website can show what a patient sees. A real key is 43 random characters. */
export const DEMO_LINKS = { visit: "demo-visit-omkar", consent: "demo-consent-omkar", bill: "demo-bill-pooja", rx: "demo-prescription-sunita" }, DEMO_CODE = "246810";
const OWN = [19, 24, 25]; // the tenant doctor's patients
// [name, kind, unit, reorder, full, buy, paise, contains, potency, form, dose, batches [no, days to expiry, qty, supplier]]
const ITEMS: [string, string, string, number, number, number, number, string[], string, string, string, [string, number, number, string][]][] = [
  ["Graphites 200C", "Medicine", "bottle", 6, 30, 9_500, 18_000, ["Lactose"], "200C", "Pills", "4 pills, twice a day, 14 days", [["GR-118", 24, 5, "Demo Homeo Supply"], ["GR-131", 410, 14, "Demo Homeo Supply"]]],
  ["Natrum Mur 30C", "Medicine", "bottle", 6, 24, 8_000, 16_000, ["Lactose"], "30C", "Pills", "4 pills, once a day, 21 days", [["NM-064", 300, 12, "Demo Homeo Supply"]]],
  ["Thuja 30C drops", "Medicine", "bottle", 5, 20, 11_000, 21_000, [], "30C", "Drops", "5 drops in water, twice a day, 14 days", [["TH-020", -9, 3, "Demo Homeo Supply"], ["TH-027", 220, 8, "Demo Homeo Supply"]]],
  ["Cooling gel", "Consumable", "sachet", 20, 80, 2_200, 4_000, [], "", "", "", [["CG-77", 75, 22, "Demo Medical Traders"], ["CG-81", 260, 30, "Demo Medical Traders"]]],
  ["Disposable razor", "Consumable", "piece", 15, 60, 1_200, 2_500, [], "", "", "", [["RZ-09", 700, 9, "Demo Medical Traders"]]],
  ["Hydrafacial tip", "Consumable", "piece", 8, 30, 21_000, 35_000, [], "", "", "", [["HT-40", 52, 4, "Demo Medical Traders"], ["HT-44", 330, 12, "Demo Medical Traders"]]],
  ["PRP kit", "Consumable", "kit", 4, 12, 58_000, 90_000, ["Latex"], "", "", "", [["PK-12", 140, 3, "Demo Medical Traders"]]],
  ["Sunscreen SPF 50", "Retail", "tube", 8, 30, 41_000, cost("Sunscreen SPF 50"), [], "", "Cream", "Two fingers' length, every morning, daily", [["SF-201", 41, 6, "Demo Skin Care"], ["SF-219", 390, 15, "Demo Skin Care"]]],
  ["Barrier moisturiser", "Retail", "tube", 6, 24, 45_000, cost("Barrier moisturiser"), ["Fragrance"], "", "Cream", "Thin layer, twice a day, 30 days", [["BM-55", 180, 11, "Demo Skin Care"]]],
  ["Clearing face wash", "Retail", "bottle", 6, 24, 30_000, cost("Clearing face wash"), ["Salicylic acid"], "", "Wash", "Once a day at night, 30 days", [["FW-31", 88, 5, "Demo Skin Care"]]],
  ["Vitamin C serum", "Retail", "bottle", 5, 20, 68_000, cost("Vitamin C serum"), [], "", "Drops", "3 drops, every morning, 30 days", [["VC-17", 150, 10, "Demo Skin Care"]]],
];
const SIGN = "M8 60 C30 10 40 90 62 44 S96 20 104 58 S140 84 158 36 S196 30 214 56 L262 48";
/** A drawn patch in place of a photo, so the demo shows nobody's skin. */
const patch = (spots: number, tone: string): string => {
  const dots = Array.from({ length: spots }, (_, k) => `<circle cx="${30 + ((k * 61) % 250)}" cy="${28 + ((k * 43) % 180)}" r="${5 + (k % 4) * 3}" fill="#a8482f" opacity="${(0.35 + (k % 3) * 0.15).toFixed(2)}"/>`).join("");
  return `data:image/svg+xml;base64,${btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="${tone}"/>${dots}<text x="12" y="230" font-family="sans-serif" font-size="13" fill="#5b2c1a">Drawing for the demo</text></svg>`)}`;
};

/** The demo day is the latest Tuesday, when every doctor is in, and its clock starts at 11:40. */
export function demoShift(real: number): number {
  let d = nowAt(real).date;
  while (weekday(d) !== "Tuesday") d = addDays(d, -1);
  return Date.parse(`${d}T11:40:00+05:30`) - real;
}
export async function demo(db: Db, now: Now, hash: (p: string) => string): Promise<void> {
  await base(db, true);
  const T = now.date, d = (n: number) => addDays(T, n), C: Ctx = { db, now, me: { id: 1, name: "Demo", role: "owner" } };
  const pass = hash(DEMO_PASSWORD);
  for (const [login, name] of DEMO_LOGINS) await db.run("insert into users (id, name, login, pass, role) values (?,?,?,?,?)", ({ owner: 1, doctor: 2, tenant: 3, reception: 4, staff: 5 } as Record<string, number>)[login] ?? null, name, login, pass, login);
  for (const x of DOCTORS) await db.run("insert into doctors (id, short, qual, reg, system, does, off, start, stop, tone) values (?,?,?,?,?,?,?,?,1140,?)", x.id, x.short, x.qual, x.reg, x.system, JSON.stringify(x.does), JSON.stringify(x.off), x.start, x.tone);
  await put(db, "demo", true); await put(db, "address", plain(clinic.address)); await put(db, "phone", plain(clinic.phone));

  for (const [k, [name, age, gender, concern, source, allergies]] of PEOPLE.entries()) {
    const id = k + 1, since = d(-(20 + ((k * 37) % 400))), minor = age < 18, own = OWN.includes(id);
    await db.run("insert into patients (id, no, name, mobile, age, age_on, gender, address, job, allergies, history, concern, source, guardian, guardian_ok, notice, tenant, since) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", id, `SS-${String(id).padStart(4, "0")}`, name, `00000 ${String(id).padStart(5, "0")}`, age, T, gender, "Demo address, Pune", ["Teacher", "Engineer", "Shop owner", "Student", "Accountant"][k % 5] ?? "", JSON.stringify(allergies ?? []), k % 4 === 0 ? "No long illness reported." : "", concern, source, minor ? "Sandhya Mane" : "", minor ? `${since}T11:00` : null, `${since}T11:00`, own ? 3 : null, since);
    const sign = async (kind: string, service: number | null, text: number, by: number) => await db.run("insert into consents (patient, kind, service, text, signer, signature, at, by) values (?,?,?,?,?,?,?,?)", id, kind, service, text, minor ? "Sandhya Mane" : name, SIGN, `${since}T11:10`, by);
    if (!own && id !== 9 && id !== 16) for (const [n, s] of [LHR, YAG, HYDRA, HIFU, PRP].entries()) await sign("treatment", s, n + 1, 2);
    if (k % 3 === 0 && !own) await sign("offers", null, 9, 4);
    if ([4, 6, 8].includes(id)) await sign("photo", null, 7, 2);
    if (id === 4) await sign("marketing", null, 8, 2);
  }
  for (const [who, area, angle, a, b] of [[4, "Face", "Front", 26, 7], [6, "Left cheek", "Left side", 34, 15]] as const) {
    await db.run("insert into photos (patient, date, area, angle, stage, data, by) values (?,?,?,?,'Before',?,2)", who, d(-60), area, angle, patch(a, "#d9a583"));
    await db.run("insert into photos (patient, date, area, angle, stage, data, by) values (?,?,?,?,'After',?,2)", who, d(-5), area, angle, patch(b, "#e0b08f"));
  }
  for (const [name, kind, unit, reorder, full, buy, paise, contains, potency, form, dose] of ITEMS) await db.run("insert into items (name, kind, unit, reorder, full, buy, paise, contains, potency, form, dose) values (?,?,?,?,?,?,?,?,?,?,?)", name, kind, unit, reorder, full, buy, paise, JSON.stringify(contains), potency, form, dose);
  const PLANS: [string, number, number, number, number][] = [["Laser hair removal, 6 sessions", LHR, 6, 1_800_000, 365], ["Laser hair removal, 8 sessions", LHR, 8, 2_400_000, 365], ["Hydrafacial, 4 sessions", HYDRA, 4, 1_600_000, 180], ["PRP, 3 sessions", PRP, 3, 1_650_000, 240]];
  for (const p of PLANS) await db.run("insert into plans (name, service, sessions, paise, days) values (?,?,?,?,?)", ...p);
  await db.run("insert into member_plans (name, paise, discount, includes) values ('Glow', 250000, 10, ?)", JSON.stringify([{ service: HYDRA, qty: 1 }]));
  await db.run("insert into member_plans (name, paise, discount, includes) values ('Care', 90000, 5, ?)", JSON.stringify([{ service: CONSULT, qty: 1 }]));

  // Leave and breaks.
  for (let k = -7; k <= 14; k++) for (const doc of [1, 2]) await db.run("insert into blocks (doctor, date, start, mins, why) values (?,?,840,30,'Lunch')", doc, d(k));
  await db.run("insert into blocks (doctor, date, start, mins, why) values (1,?,960,120,'Leave')", d(2));

  // Bills are written at the end, in date order, so their numbers run on.
  type Bill = { patient: number; date: string; min: number; kind: string; ref: number; label: string; paise: number; paid: number; mode: string; link: (id: string) => unknown };
  const billsToMake: Bill[] = [];
  const line = (patient: number, date: string, min: number, kind: string, ref: number, label: string, paise: number, paid: number, mode: string, link: (id: string) => unknown = () => null) => billsToMake.push({ patient, date, min, kind, ref, label, paise, paid, mode, link });
  const PACKS: [number, number, number, number, string, number][] = [[2, 1, -96, 2_400_000, "Card", 2], [12, 2, -168, 1_600_000, "UPI", 3], [21, 0, -34, 900_000, "UPI", 1], [8, 0, -8, 1_000_000, "UPI", 0]];
  const packId = new Map<number, number>();
  const old: { appt: number; patient: number }[] = [];
  const visit = async (patient: number, doctor: number, room: number, sv: number, date: string, start: number, status: string, note = ""): Promise<number> => {
    const s = SERVICES[sv - 1];
    if (!s) throw new Error("service");
    const appt = await db.run("insert into appts (patient, doctor, room, machine, service, date, start, mins, status, note, by, began) values (?,?,?,?,?,?,?,?,?,?,?,?)", patient, doctor, room, s[4], sv, date, start, s[1], status, note, status === "done" ? doctor : 4, status === "inroom" || status === "done" ? start : null);
    if (status === "done" && s[5]) await db.run("insert into treatments (appt, patient, area, operator, energy, pulse, passes, shots, skin, adverse, note, next, by, at, locked) values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)", appt, patient, ({ [LHR]: "Underarms", [YAG]: "Cheeks", [HYDRA]: "Face", [HIFU]: "Jawline", [PRP]: "Scalp" } as Record<number, string>)[sv] ?? "Face", sv === PRP ? 2 : 5, sv === LHR ? "12 J/cm²" : sv === YAG ? "2.5 J/cm²" : sv === HIFU ? "0.8 J" : "", sv === LHR ? "30 ms" : "", sv === HYDRA ? "3" : "1", sv === LHR ? "180" : sv === HIFU ? "320" : "", appt % 5 === 0 ? "Mild redness" : "No reaction", "", "", addDays(date, sv === LHR ? 35 : 28), 2, `${date}T${String(Math.floor((start + s[1]) / 60)).padStart(2, "0")}:${String((start + s[1]) % 60).padStart(2, "0")}`);
    return appt;
  };
  // Sessions of the older packages, before the two weeks.
  for (const [patient, plan, at, , , n] of PACKS) for (let k = 0; k < n; k++) old.push({ patient, appt: await visit(patient, 2, PLANS[plan]?.[1] === LHR ? 2 : 3, PLANS[plan]?.[1] ?? LHR, d(at + 3 + k * 32), 660 + k * 45, "done") });

  let r = 7, turn = 0;
  const rand = (max: number) => { r = (r * 16_807) % 2_147_483_647; return r % max; };
  const seen: { date: string; doctor: number; room: number; patient: number; machine: number | null; start: number; mins: number }[] = [];
  const plan = [CONSULT, LHR, HOMEO, HYDRA, YAG, PRP, CONSULT], OFF: Record<number, string[]> = Object.fromEntries(DOCTORS.map((x) => [x.id, x.off]));
  for (let k = -7; k <= 7; k++) {
    const date = d(k);
    if (k === 0 || weekday(date) === "Sunday") continue;
    for (const [i, sv] of plan.entries()) {
      const s = SERVICES[sv - 1], tenant = i === 6, doctor = tenant ? 3 : sv === CONSULT || sv === HOMEO ? 1 : 2, room = tenant ? 4 : s?.[3][0] ?? 1;
      if (!s) continue;
      let patient = 1 + ((turn++ * 7) % 25);
      if (tenant) patient = OWN[Math.abs(k) % 3] ?? 19;
      else if (OWN.includes(patient)) patient = 1 + ((turn * 5) % 18);
      if (!tenant && s[5] && (patient === 9 || patient === 16)) patient += 1;
      if (OFF[doctor]?.includes(weekday(date))) continue;
      for (let start = (tenant ? 660 : 600) + rand(4) * 30; start + s[1] <= 1140; start += 15) {
        const busy = seen.some((a) => a.date === date && overlaps(a.start, a.mins, start, s[1]) && (a.doctor === doctor || a.room === room || a.patient === patient || (s[4] !== null && a.machine === s[4])))
          || (doctor !== 3 && overlaps(840, 30, start, s[1])) || (doctor === 1 && k === 2 && overlaps(960, 120, start, s[1]));
        if (busy) continue;
        const roll = rand(20), status = k > 0 ? (k < 3 && roll % 2 ? "confirmed" : "booked") : roll === 0 ? "noshow" : roll === 1 ? "cancelled" : "done";
        seen.push({ date, doctor, room, patient, machine: s[4], start, mins: s[1] });
        const id = await visit(patient, doctor, room, sv, date, start, status, status === "done" && !s[5] ? "Reviewed. Plan unchanged." : "");
        if (status === "done" && !tenant) {
          const part = rand(9) === 0;
          line(patient, date, start + s[1] + 5, "service", sv, s[0], s[2], part ? Math.round(s[2] / 200_000) * 100_000 : s[2], ["UPI", "UPI", "Cash", "Card"][rand(4)] ?? "UPI", async (b) => await db.run("update appts set invoice = ? where id = ?", b, id));
          if (s[5]) for (const n of [7, 30]) { const on = addDays(date, n); await db.run("insert into follows (patient, why, date, done, by) values (?,?,?,?,?)", patient, `${n} days after ${s[0]}`, on, on < T ? `${on}T17:00` : null, on < T ? 4 : null); }
        }
        break;
      }
    }
  }
  // Today, told by hand: a full morning with people in every state.
  const today: [number, number, number, number, number, string, string?][] = [
    [1, 1, 1, CONSULT, 600, "done", "New patient. Photos and history taken."], [2, 2, 2, LHR, 600, "done"], [3, 1, 1, HOMEO, 620, "done", "Itching is less. Same medicine again."], [4, 2, 3, HYDRA, 645, "done"],
    [20, 1, 1, CONSULT, 645, "booked"], [6, 1, 1, CONSULT, 680, "inroom"], [5, 2, 3, HIFU, 690, "inroom"], [7, 1, 1, HOMEO, 700, "arrived"], [8, 2, 2, LHR, 750, "arrived"], [9, 2, 3, HYDRA, 795, "confirmed"],
    [10, 1, 1, CONSULT, 780, "booked"], [14, 2, 2, LHR, 870, "confirmed"], [11, 2, 3, PRP, 915, "booked"], [16, 2, 2, YAG, 975, "booked"], [19, 3, 4, CONSULT, 690, "inroom"], [24, 3, 4, CONSULT, 720, "arrived"],
    [12, 2, 3, HYDRA, 1020, "booked"], [13, 1, 1, HOMEO, 1050, "confirmed"], [25, 3, 4, CONSULT, 960, "booked"],
  ];
  const id = new Map<number, number>();
  for (const [p, doc, room, sv, start, status, note] of today) id.set(p, await visit(p, doc, room, sv, T, start, status, note));
  const on = (p: number) => async (b: string) => { await db.run("update appts set invoice = ? where id = ?", b, id.get(p) ?? 0); };
  line(1, T, 622, "service", CONSULT, "Consultation", 80_000, 80_000, "UPI", on(1));
  line(3, T, 642, "service", HOMEO, "Homeopathy follow-up", 60_000, 0, "UPI", on(3));
  line(4, T, 692, "service", HYDRA, "Hydrafacial", 450_000, 200_000, "Card", on(4));
  await db.run("update treatments set skin = 'Mild redness', note = 'Settled in the clinic.' where appt = ?", id.get(4) ?? 0);

  // Memberships.
  for (const [p, l, from] of [[17, 1, -12], [22, 2, -26]] as const) {
    const name = l === 1 ? "Glow" : "Care";
    line(p, d(from), 700, "member", l, `${name} membership, 1 month`, l === 1 ? 250_000 : 90_000, l === 1 ? 250_000 : 90_000, "UPI");
    const to = addDays(addMonth(d(from)), -1);
    await memberCall(C, { patient: p, name, id: await db.run("insert into members (patient, plan, status, since, paid_from, paid_to) values (?,?,'active',?,?,?)", p, l, d(from), d(from), to) }, to);
  }
  for (const [patient, pl, at, paid, mode] of PACKS) {
    const l = PLANS[pl];
    if (l) line(patient, d(at), 640, "pack", pl + 1, l[0], l[3], paid, mode, async (b) => packId.set(patient, await db.run("insert into packs (patient, plan, name, service, total, paise, expiry, invoice, sold) values (?,?,?,?,?,?,?,?,?)", patient, pl + 1, l[0], l[1], l[2], l[3], addDays(d(at), l[4]), b, d(at))));
  }
  for (const [k, b] of billsToMake.sort((a, b) => a.date.localeCompare(b.date) || a.min - b.min).entries()) {
    const n = 201 + k, no = `INV-${String(n).padStart(4, "0")}`, hm = `${String(Math.floor(b.min / 60)).padStart(2, "0")}:${String(b.min % 60).padStart(2, "0")}`;
    await db.run("insert into invoices (id, n, patient, date, at, by) values (?,?,?,?,?,4)", no, n, b.patient, b.date, `${b.date}T${hm}`);
    await db.run("insert into lines (invoice, kind, ref, label, qty, paise) values (?,?,?,?,1,?)", no, b.kind, b.ref, b.label, b.paise);
    if (b.paid) await db.run("insert into payments (invoice, patient, paise, mode, date, time, by) values (?,?,?,?,?,?,4)", no, b.patient, b.paid, b.mode, b.date, b.min);
    await b.link(no);
  }
  for (const o of old) await db.run("insert into pack_uses (pack, appt, at) values (?,?,?)", packId.get(o.patient) ?? 0, o.appt, `${T}T09:00`);
  for (const o of old) await db.run("update appts set pack = ? where id = ?", packId.get(o.patient) ?? 0, o.appt);
  for (const p of [2, 8, 12]) await db.run("update appts set pack = ? where id = ?", packId.get(p) ?? 0, id.get(p) ?? 0);
  await db.run("insert into pack_uses (pack, appt, at) values (?,?,?)", packId.get(2) ?? 0, id.get(2) ?? 0, `${T}T10:46`);

  // Stock: the ledger adds up to what is on the shelf.
  const used = new Map<number, { appt: number; date: string; qty: number; name: string }[]>();
  for (const a of await db.all<{ id: number; service: number; date: string; name: string }>("select a.id, a.service, a.date, p.name from appts a join patients p on p.id = a.patient where a.status = 'done' and a.date >= ? order by a.date, a.start", d(-7)))
    for (const [item, qty] of SERVICES[a.service - 1]?.[7] ?? []) used.set(item, [...(used.get(item) ?? []), { appt: a.id, date: a.date, qty, name: a.name }]);
  for (const [k, it] of ITEMS.entries()) {
    const item = k + 1, gone = used.get(item) ?? [], live = it[11].findIndex((b) => b[1] > 0);
    for (const [n, [no, exp, qty, supplier]] of it[11].entries()) {
      const more = n === live ? gone.reduce((t, g) => t + g.qty, 0) : 0, got = d(-40 - n * 6), b = await db.run("insert into batches (item, no, expiry, qty, supplier, cost, received) values (?,?,?,?,?,?,?)", item, no, d(exp), qty, supplier, it[5], got);
      await db.run("insert into moves (item, batch, qty, kind, why, date, time, by) values (?,?,?,'in',?,?,630,5)", item, b, qty + more, `From ${supplier}`, got);
      if (n === live) for (const g of gone) await db.run("insert into moves (item, batch, qty, kind, why, date, time, by, ref) values (?,?,?,'use',?,?,700,2,?)", item, b, -g.qty, `Used for ${g.name}`, g.date, `visit-${g.appt}`);
    }
  }

  const rx = async (patient: number, doctor: number, on_: number, item: number, advice: string, follow: string, diagnosis: string) => {
    const it = ITEMS[item - 1];
    if (it) await db.run("insert into rx (patient, doctor, at, complaint, diagnosis, advice, follow, lines) values (?,?,?,?,?,?,?,?)", patient, doctor, `${d(on_)}T11:20`, "", diagnosis, advice, follow, JSON.stringify([{ type: it[1] === "Medicine" ? "homeo" : "product", item, name: it[0], potency: it[8], form: it[9], dose: it[10], often: "", days: "" }]));
  };
  await rx(7, 1, -21, THUJA, "Keep the skin moist. Avoid hot showers.", T, "Psoriasis"); await rx(3, 1, 0, GRAPH, "Cotton clothes only on the affected area.", d(14), "Eczema"); await rx(6, 1, -30, SPF, "Do not pick at spots.", T, "Acne"); await rx(13, 1, -28, THUJA, "Wear a wide hat outdoors.", T, "Melasma"); await rx(24, 3, -7, MOIST, "Keep the area dry.", T, "Warts");
  await db.run("insert into rx_templates (doctor, name, advice, lines) values (1, 'Dry eczema', 'Cotton clothes only on the affected area.', ?)", JSON.stringify([{ type: "homeo", item: GRAPH, name: "Graphites 200C", potency: "200C", form: "Pills", dose: "4 pills, twice a day, 14 days", often: "", days: "" }, { type: "product", item: MOIST, name: "Barrier moisturiser", potency: "", form: "Cream", dose: "Thin layer, twice a day, 30 days", often: "", days: "" }]));
  await db.run("insert into rx_templates (doctor, name, advice, lines) values (2, 'After laser', 'Stay out of the sun for 7 days.', ?)", JSON.stringify([{ type: "product", item: SPF, name: "Sunscreen SPF 50", potency: "", form: "Cream", dose: "Two fingers' length, every morning, daily", often: "", days: "" }]));

  for (const [p, why] of [[17, "30 days after HIFU"], [23, "7 days after Hydrafacial"]] as const) await db.run("insert into follows (patient, why, date) values (?,?,?)", p, why, T);
  for (const [name, n, interest, source, status, next, offers, made] of [
    ["Kavya Rao", 101, "Laser hair removal", "Social media", "new", 0, 1, 0], ["Nikhil Desai", 102, "HIFU", "BNI", "contacted", 0, 0, -2], ["Sana Mirza", 103, "Hydrafacial", "WhatsApp", "booked", 1, 1, -4], ["Rohit Kale", 104, "Tattoo fading", "Google", "new", 1, 0, -1],
    ["Prachi Naik", 105, "Acne", "IT camp", "visited", 3, 1, -9], ["Amol Jagtap", 106, "Hair thinning", "IT camp", "lost", null, 0, -20], ["Zoya Khan", 23, "Dark circles", "WhatsApp", "converted", null, 1, -24], ["Tanvi Rane", 15, "Uneven tone", "IT camp", "converted", null, 0, -12],
  ] as const) await db.run("insert into leads (name, mobile, interest, source, status, next, offers, made, by, patient) values (?,?,?,?,?,?,?,?,4,?)", name, `00000 ${String(n).padStart(5, "0")}`, interest, source, status, next === null ? null : d(next), offers, `${d(made)}T12:00`, status === "converted" ? n : null);
  // One wish from the website, with the day that the person would like.
  await db.run("insert into leads (name, mobile, interest, source, status, next, note, made, by, service, day, part) values ('Ira Sawant', '00000 00108', 'Hydrafacial', 'Website', 'new', ?, ?, ?, null, ?, ?, 'Afternoon')", T, `Would like ${weekday(d(7))} ${dmy(d(7))}, afternoon`, `${T}T09:20`, HYDRA, d(7));
  // Who is still at the desk: Sunita has a prescription, money due and a plan, and Kiran had a package session. Everyone else who is done has gone home.
  await db.run("update appts set away = date || 'T18:30' where status = 'done' and date < ?", T); await db.run("update appts set away = ? where id = ?", `${T}T10:32`, id.get(1) ?? 0); await db.run("update appts set away = ? where id = ?", `${T}T11:36`, id.get(4) ?? 0);
  await call(db, 3, "book", "Follow-up visit is due. Book it", d(12), String(await db.run("insert into nexts (patient, appt, service, date, by, made) values (3, ?, ?, ?, 1, ?)", id.get(3) ?? 0, HOMEO, d(14), `${T}T11:20`)));
  // Mihir asked on his private page for another time.
  const wants = `${weekday(d(3)).slice(0, 3)} ${dmy(d(3))}, morning`;
  await db.run("update appts set wants = ? where id = ?", wants, id.get(12) ?? 0); await call(db, 12, "move", `Asks for another time: ${wants}`, T, String(id.get(12) ?? 0));
  // Everyone who has been here before was asked about allergies then.
  await db.run("update patients set asked = since || 'T11:10', asked_by = coalesce(tenant, 1) where id in (select patient from appts where status = 'done')");
  await db.run("insert into referrals (doctor, name, mobile, note, date, patient, by) values (3, 'Meenal Gokhale', '00000 00022', 'Asked about dry skin care', ?, 22, 4)", d(-27));
  await db.run("insert into referrals (doctor, name, mobile, note, date, by) values (3, 'Harish Pol', '00000 00107', 'Interested in laser', ?, 4)", d(-3));
  for (const [kind, cat, payee, paise, mode, on_, note] of [
    ["expense", "Rent", "Demo landlord", 2_500_000, "Bank transfer", -24, "Clinic rent"], ["expense", "Salaries", "Reception and staff", 2_800_000, "Bank transfer", -24, ""], ["expense", "Electricity", "Power company", 740_000, "UPI", -15, ""], ["expense", "Supplies", "Demo Medical Traders", 1_260_000, "UPI", -12, "Gel, tips and kits"],
    ["expense", "Medical waste", "Waste collector", 150_000, "UPI", -10, "Monthly pickup"], ["expense", "Marketing", "Printer", 220_000, "Cash", -6, "Leaflets"], ["expense", "Supplies", "Demo Skin Care", 930_000, "UPI", -3, ""], ["payout", "Payout", "Dr. Rohan Kulkarni", 1_500_000, "Bank transfer", -5, "Half month"], ["rent", "Room rent", "Dr. Meera Joshi", 1_200_000, "UPI", -20, "Tenant room, 1 month"],
  ] as const) await db.run("insert into expenses (kind, category, payee, paise, mode, date, note, by) values (?,?,?,?,?,?,?,1)", kind, cat, payee, paise, mode, d(on_), note);
  const far = d(30), pooja = (await db.get<{ invoice: string }>("select invoice from appts where id = ?", id.get(4) ?? 0))?.invoice ?? "", sunita = (await db.get<{ id: number }>("select id from rx where patient = 3 order by id desc"))?.id ?? 0;
  await makeLink(C, { id: 16, name: "Omkar Thorat" }, "visit", id.get(16) ?? 0, far, DEMO_LINKS.visit, DEMO_CODE); await makeLink(C, { id: 16, name: "Omkar Thorat" }, "consent", YAG, far, DEMO_LINKS.consent, DEMO_CODE);
  await makeLink(C, { id: 4, name: "Pooja Nair" }, "bill", pooja, far, DEMO_LINKS.bill, DEMO_CODE); await makeLink(C, { id: 3, name: "Sunita Gaikwad" }, "rx", sunita, far, DEMO_LINKS.rx, DEMO_CODE);
  // Open requests, so each person finds something real on Today, and the calls that bills and packages bring by themselves.
  const soon: Now = { ...now, at: `${T}T11:25` }, aarti = (await db.get<{ invoice: string }>("select invoice from appts where id = ?", id.get(1) ?? 0))?.invoice ?? null;
  await raise(db, soon, { kind: "help", by: 5, to: 2, say: "The last session left the skin a little red. Shall we use the same settings? Please look before we start.", patient: 8, appt: id.get(8) ?? null });
  await raise(db, soon, { kind: "help", by: 2, role: "reception", say: "Please call and ask if 15 minutes earlier is possible. There is a form to sign first.", patient: 9, appt: id.get(9) ?? null });
  await raise(db, soon, { kind: "order", by: 5, role: "owner", say: "60 pieces. We have enough for this week only", item: RAZOR });
  await raise(db, soon, { kind: "refund", by: 4, role: "owner", say: "Aarti was told that the first talk is free. Please return ₹800.", patient: 1, invoice: aarti });
  for (const k of await db.all<{ id: number }>("select id from packs order by id")) await packUsed(db, k.id);
  for (const b of await db.all<{ id: string; patient: number; date: string; due: number }>("select i.id, i.patient, i.date, (select sum(l.qty * l.paise - l.discount) from lines l where l.invoice = i.id) - (select coalesce(sum(y.paise), 0) from payments y where y.invoice = i.id) as due from invoices i order by i.n")) if (b.due > 0) await call(db, b.patient, "due", `Bill ${b.id} is not paid yet`, addDays(b.date, 7), b.id);
  await C.db.run("insert into audit (at, who, act, what) values (?, null, 'demo', 'Demo data was made')", now.at);
}
export { WASH, SERUM, NATRUM };
