import { type Fact, sample } from "./sample";

// What the clinic sells at the desk. The names are the ones in the app's stock.

const PRICE = "Current price of each treatment and product, with GST where it applies", PACK = "The products you really sell: names, full ingredient lists and pack photos";
export interface Product { slug: string; name: string; price: Fact<number>; contains: string[]; when: ("morning" | "night")[]; order: number; say: string; how: string; not: string; picture: string; about: Fact }
export const products: Product[] = [
  { slug: "facewash", name: "Clearing face wash", price: sample(48_000, PRICE), contains: ["Salicylic acid"], when: ["night"], order: 1, say: "Washes oil and dead skin out of the pores.", how: "A small amount on wet skin, once a day at night. Rinse well.", not: "Not for you if you react to salicylic acid, or if your skin is dry and sore.", picture: "product-facewash", about: sample("Bottle, 100 ml", PACK) },
  { slug: "serum", name: "Vitamin C serum", price: sample(110_000, PRICE), contains: [], when: ["morning"], order: 2, say: "Goes under sunscreen and helps it guard the skin against light.", how: "3 drops on dry skin, every morning.", not: "It can sting at first. Stop if the skin stays red.", picture: "product-serum", about: sample("Glass bottle, 30 ml", PACK) },
  { slug: "moisturiser", name: "Barrier moisturiser", price: sample(72_000, PRICE), contains: ["Fragrance"], when: ["morning", "night"], order: 3, say: "Keeps water in the skin, most of all after a treatment.", how: "A thin layer, twice a day.", not: "Contains fragrance. Ask us for another one if perfume bothers your skin.", picture: "product-moisturiser", about: sample("Tube, 50 g", PACK) },
  { slug: "sunscreen", name: "Sunscreen SPF 50", price: sample(65_000, PRICE), contains: [], when: ["morning"], order: 4, say: "The one product everybody needs after a laser.", how: "Two fingers' length for face and neck, every morning, and again after two hours in the sun.", not: "No sunscreen blocks everything. Shade and a hat still help.", picture: "product-sunscreen", about: sample("Tube, 50 g", PACK) },
];
