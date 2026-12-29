import { expect, test } from "bun:test";

// A design version never changes after it is checked in. A change is a new file. See docs/design/prototype/SYNC.md.
const FROZEN: Record<string, string> = {
  "skinstudio-v1.html": "a68903576934f1202a3648e322664f6b8797583101b8102b21eb6c23e17c2cd4",
  "skinstudio-site-v1.html": "2f50fbca32835e31247ce68f367655af6c18eae839a8bbf4842d009c7cca60e9",
};
test.each(Object.entries(FROZEN))("%s is unchanged", async (file, sha) => {
  const h = new Bun.CryptoHasher("sha256").update(await Bun.file(`${import.meta.dir}/../docs/design/prototype/${file}`).arrayBuffer());
  expect(h.digest("hex")).toBe(sha);
});
