import { type Fact, sample } from "./sample";

// Every service: time, price, and what a patient reads about it. The website and the app's demo both read this file.
// The medical text is general information from the sources named with it. A doctor of the clinic must check it before it goes public.

export interface Source { name: string; url: string }
export interface Crowd { of: number; yes: number; say: string; from: string }
export interface Service {
  id: number; name: string; mins: number; price: Fact<number>; rooms: number[]; machine: number | null; treatment: boolean; homeo: boolean; uses: [item: number, qty: number][];
}
export interface Treatment extends Service {
  slug: string; line: string; helps: string[]; tone: string; film?: string; still: string; filmSays: string;
  steps: { title: string; say: string }[]; feel: string;
  plan: { when: string; say: string }[];
  /** What studies found, never what this clinic achieved. */
  results: { head: string; say: string; crowds?: Crowd[] }; after: string[]; common: string; rare: string; wait: string[]; sources: Source[];
}
const PRICE = "Current price of each treatment and product, with GST where it applies";
const S = {
  aad: { name: "American Academy of Dermatology, laser hair removal", url: "https://www.aad.org/public/cosmetic/hair-removal/laser-hair-removal-faqs" },
  dermnet: { name: "DermNet, lasers in dermatology", url: "https://dermnetnz.org/procedures/lasers.html" },
  tattoo: { name: "Review of laser tattoo removal, 2015", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC4411606" },
  hifu: { name: "Review of focused ultrasound for facial skin, 2023", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9861614/" },
  hydra: { name: "Study of six Hydrafacial sessions for acne, 2022", url: "https://pmc.ncbi.nlm.nih.gov/articles/PMC9762628" },
  hydra2: { name: "Healthline, what is a Hydrafacial", url: "https://www.healthline.com/health/what-is-hydrafacial" },
  prp: { name: "Nine trials of PRP for pattern hair loss, 2023", url: "https://pubmed.ncbi.nlm.nih.gov/37533146/" },
  osu: { name: "Ohio State University, PRP for hair loss", url: "https://health.osu.edu/health/skin-and-body/prp-for-hair-loss" },
  homeo: { name: "NHS 111 Wales, homeopathy", url: "https://111.wales.nhs.uk/homeopathy/" },
} satisfies Record<string, Source>;

export const treatments: Treatment[] = [
  {
    id: 1, slug: "first-visit", name: "Consultation", mins: 20, price: sample(80_000, PRICE), rooms: [1], machine: null, treatment: false, homeo: false, uses: [],
    line: "A doctor looks at your skin and tells you what can be done, and what is not worth doing.", helps: ["I'm not sure"], tone: "blush", still: "room-consult", filmSays: "",
    steps: [{ title: "You talk", say: "What bothers you, since when, and what you have tried." }, { title: "The doctor looks", say: "At your skin, your medicines and your allergies." }, { title: "You get a plan", say: "With the price, the risks and the choice to do nothing." }],
    feel: "Nothing is done to your skin on this visit.",
    plan: [{ when: "Before", say: "Write down your medicines and allergies, or bring the packs." }, { when: "On the day", say: "Come without make-up on the skin you want to show." }, { when: "After", say: "Take the plan home. You can say yes later, or not at all." }],
    results: { head: "You leave with an answer", say: "Sometimes the answer is a treatment. Sometimes it is a cream, a test, another specialist, or leaving the skin alone." },
    after: ["Read the consent text at home before you decide."], common: "", rare: "", wait: [], sources: [],
  },
  {
    id: 3, slug: "laser-hair-removal", name: "Laser hair removal", mins: 45, price: sample(350_000, PRICE), rooms: [2], machine: 1, treatment: true, homeo: false, uses: [[4, 1], [5, 1]],
    line: "Light warms the root of the hair, so less of it grows back.", helps: ["Hair I don't want"], tone: "coral", film: "laser", still: "laser", filmSays: "Light travels down the dark hair to its root. The root heats up, and the hair falls out in the days after.",
    steps: [{ title: "Light goes in", say: "The dark colour of the hair takes it up. The skin around it takes up much less." }, { title: "The root heats", say: "Only hairs that are growing that week respond." }, { title: "The hair falls", say: "That is why one session is never enough." }],
    feel: "Short warm snaps, like a rubber band. The skin is cooled all the time.",
    plan: [{ when: "First session", say: "Expect 10% to 25% less hair." }, { when: "Every 4 to 6 weeks", say: "Most people need 2 to 6 sessions." }, { when: "After that", say: "Most stay free of hair for months or years. What grows back is often finer, and may need a top-up." }],
    results: { head: "Less hair, not no hair", say: "It works best on dark hair. Fair, grey and red hair respond less. Darker skin can be treated, with more care and the right laser.", crowds: [{ of: 100, yes: 10, say: "hairs are gone after one session, at the low end", from: "aad" }, { of: 100, yes: 25, say: "at the high end", from: "aad" }] },
    after: ["Keep the area out of the sun.", "Cool it if it feels hot.", "Do not wax or pluck between sessions."], common: "Redness, swelling and soreness for 1 to 3 days.", rare: "Blisters, scars, infection, and lighter or darker patches. Some colour changes stay.",
    wait: ["Your skin is tanned or sunburnt", "You are pregnant", "You take medicine that makes skin react to light", "You have an infection or a wound there"], sources: [S.aad, S.dermnet],
  },
  {
    id: 4, slug: "pigment-laser", name: "ND YAG laser", mins: 30, price: sample(400_000, PRICE), rooms: [2], machine: 2, treatment: true, homeo: false, uses: [[4, 1]],
    line: "Very short flashes break colour in the skin into pieces the body can clear.", helps: ["Marks and uneven colour", "A tattoo I regret"], tone: "violet", film: "pigment", still: "pigment", filmSays: "Each flash breaks a group of colour grains. Over the next weeks the body carries the small pieces away.",
    steps: [{ title: "A test spot first", say: "One small spot, checked after 4 to 6 weeks, shows how your skin reacts." }, { title: "Flashes break the colour", say: "Large grains become small ones." }, { title: "Your body clears it", say: "This takes weeks, so sessions are far apart." }],
    feel: "Quick hot pricks. A numbing cream can help.",
    plan: [{ when: "Test spot", say: "Checked after 4 to 6 weeks." }, { when: "Tattoos", say: "About 7 to 10 sessions on average, some 8 weeks apart." }, { when: "Dark patches", say: "The doctor names the cause first. Some kinds come back, and some should not be treated with a laser." }],
    results: { head: "Lighter is likely, gone is not certain", say: "In one survey of 157 people with a tattoo, 38 of 100 had it removed completely. Outlines and changes in the skin's texture can stay.", crowds: [{ of: 100, yes: 38, say: "people had their tattoo removed completely", from: "tattoo" }] },
    after: ["Sunscreen every morning.", "Leave blisters and crusts alone.", "Call us if the area gets more painful."], common: "Redness, swelling, blisters and crusts.", rare: "Scars, and lighter or darker patches that can stay. The risk is higher on darker skin.",
    wait: ["The mark is new, growing or changing. It needs a doctor's look, not a laser", "Your skin is tanned", "You are pregnant", "You form thick scars"], sources: [S.tattoo, S.dermnet],
  },
  {
    id: 5, slug: "hydrafacial", name: "Hydrafacial", mins: 45, price: sample(450_000, PRICE), rooms: [3], machine: 4, treatment: true, homeo: false, uses: [[6, 1]],
    line: "A soft tip washes the skin with liquid and lifts out what blocks the pores.", helps: ["Dull skin, blocked pores"], tone: "aqua", film: "hydra", still: "hydra", filmSays: "Liquid swirls under the tip, loosens what sits in the pores and lifts it out.",
    steps: [{ title: "Wash", say: "Liquid loosens dead skin." }, { title: "Lift", say: "Gentle suction empties the pores." }, { title: "Feed", say: "A last liquid leaves the skin moist." }],
    feel: "Cool and wet, with a light pull. Some people feel a sting.",
    plan: [{ when: "Same day", say: "You can go back to your day." }, { when: "First days", say: "No scrubs and no peels at home." }, { when: "Later", say: "The effect fades. How often to repeat it is a matter of taste, not of need." }],
    results: { head: "Fresh skin for a while", say: "A small study followed 20 adults with mild acne through six sessions. There was no group without treatment to compare with, and one author worked for the maker.", crowds: [{ of: 20, yes: 4, say: "had clear or almost clear skin before", from: "hydra" }, { of: 20, yes: 13, say: "after six sessions", from: "hydra" }] },
    after: ["Sunscreen every morning.", "No scrubs for some days."], common: "Mild redness, stinging or itching.", rare: "Spots or an allergic reaction to one of the liquids.",
    wait: ["You have a rash, or your rosacea is active", "You are allergic to skin care products. Tell us which", "You are pregnant. Ask your doctor first"], sources: [S.hydra, S.hydra2],
  },
  {
    id: 6, slug: "hifu", name: "HIFU", mins: 60, price: sample(1_800_000, PRICE), rooms: [3], machine: 3, treatment: true, homeo: false, uses: [[4, 2]],
    line: "Sound meets at small points under the skin and warms them, so the skin tightens a little.", helps: ["Skin that has become loose"], tone: "sand", film: "hifu", still: "hifu", filmSays: "Sound waves pass the surface and meet deeper down. Only the points where they meet become hot.",
    steps: [{ title: "Sound passes the surface", say: "The top of the skin stays whole." }, { title: "It meets at a point", say: "Each point heats for a moment." }, { title: "The body repairs", say: "New firm tissue forms over some months." }],
    feel: "Deep, short, sometimes painful heat, most of all near bone.",
    plan: [{ when: "First weeks", say: "Little to see. That is normal." }, { when: "3 months", say: "The time when studies measured the change." }, { when: "1 year", say: "The change can fade. Nobody has good figures for later." }],
    results: { head: "A mild change that takes months", say: "Doctors saw a change far more often than the patients did. It is not a face lift. It does less on very loose skin and with a high body weight.", crowds: [{ of: 100, yes: 92, say: "were better after 3 months, said the doctors", from: "hifu" }, { of: 100, yes: 42, say: "were better, said the patients themselves", from: "hifu" }] },
    after: ["Your skin can be tender when you touch it.", "Call us at once if a part of your face feels weak or numb."], common: "Pain during the session, and redness with some swelling.", rare: "About 2 in 100: numb skin, bruises or burns.",
    wait: ["You have a metal implant or a pacemaker", "You are pregnant", "You have an open wound or an infection there", "Your skin is very loose. A surgeon can tell you more"], sources: [S.hifu],
  },
  {
    id: 7, slug: "prp", name: "PRP", mins: 60, price: sample(600_000, PRICE), rooms: [3], machine: null, treatment: true, homeo: false, uses: [[7, 1]],
    line: "A little of your own blood is spun, and the clear part goes back into the scalp or the skin.", helps: ["Hair that gets thinner"], tone: "rose", film: "prp", still: "prp", filmSays: "Spinning sorts the blood. The red cells sink. The golden part with the platelets is used.",
    steps: [{ title: "Blood is taken", say: "From your arm, as for a blood test." }, { title: "It is spun", say: "The parts separate in a few minutes." }, { title: "It goes back", say: "With many small injections." }],
    feel: "Many small pricks. The scalp can be sore for some days.",
    plan: [{ when: "First 3 months", say: "Three sessions, one a month." }, { when: "3 to 6 months", say: "The time when studies measured the change." }, { when: "After that", say: "A session every 3 to 6 months. Without them the effect does not last." }],
    results: { head: "More hair in some people", say: "Nine trials with 238 people found denser hair than with a dummy treatment after 3 and 6 months. The number and the thickness of hairs did not clearly differ. That is a promising result from small studies." },
    after: ["Keep the scalp clean and dry for the rest of the day.", "Expect it to be sore for some days."], common: "Pain, swelling and small bruises.", rare: "Infection or bleeding.",
    wait: ["You take blood thinners", "Your blood has few platelets, or you have a blood disorder", "You have a liver disease", "You have an infection on the scalp"], sources: [S.prp, S.osu],
  },
  {
    id: 2, slug: "homeopathy", name: "Homeopathy follow-up", mins: 20, price: sample(60_000, PRICE), rooms: [1], machine: null, treatment: false, homeo: true, uses: [],
    line: "A regular talk with a homeopathic doctor about a skin complaint that stays.", helps: ["A complaint that keeps coming back"], tone: "leaf", still: "remedies", filmSays: "",
    steps: [{ title: "A long first talk", say: "About the complaint, your health and your days." }, { title: "A remedy", say: "From a registered homeopathic doctor, on a written prescription." }, { title: "A look back", say: "What changed, and whether to go on, stop or see another specialist." }],
    feel: "It is a talk. Nothing is done to your skin.",
    plan: [{ when: "First visit", say: "Bring the names of all your medicines." }, { when: "Follow-ups", say: "The doctor agrees the time with you." }, { when: "If it gets worse", say: "We send you to a dermatologist without delay." }],
    results: { head: "What the research says", say: "Public health bodies such as NHS Wales have found no good evidence that homeopathy works for any health condition. If you choose it, choose it beside your other care, not in place of it." },
    after: ["Do not stop a medicine that another doctor gave you."], common: "", rare: "Some remedies can contain substances that do not suit you, or that change how other medicines work.",
    wait: ["Your skin is infected, blisters or spreads quickly. See a doctor today", "You want to use it in place of a medicine you need"], sources: [S.homeo],
  },
];
export const byId = (id: number): Treatment => { const t = treatments.find((x) => x.id === id); if (!t) throw new Error(`No treatment ${id}`); return t; };
export const helps = [...new Set(treatments.flatMap((t) => t.helps))];
export const sourceOf = (t: Treatment, key: string): Source => { const s = (S as Record<string, Source>)[key]; if (!s || !t.sources.includes(s)) throw new Error(`${t.slug} does not name the source ${key}`); return s; };
export const CHECKED = "2026-12-29";
