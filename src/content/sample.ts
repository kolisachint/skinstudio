// A made-up fact, marked where it is written. The website shows a small "sample" tag beside it, and the build lists every one of them.
// To put a real fact in: replace sample("made up", "what we need") with the real value.

export interface Sample<T = string> { sample: true; value: T; need: string }
export type Fact<T = string> = T | Sample<T>;
const all = new Map<string, unknown[]>();
export function sample<T>(value: T, need: string): Sample<T> { all.set(need, [...(all.get(need) ?? []), value]); return { sample: true, value, need }; }
export const isSample = (x: unknown): x is Sample<unknown> => typeof x === "object" && x !== null && (x as Sample).sample === true;
export const plain = <T>(x: Fact<T>): T => (isSample(x) ? (x.value as T) : (x as T));
/** Everything that is still made up, with what the clinic must send. */
export const samples = (): { need: string; now: unknown[] }[] => [...all].map(([need, now]) => ({ need, now }));
