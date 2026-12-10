// Pure-function tests for lib/tagging.ts — no database, no network.
// Run: npx tsx scripts/test-tagging.ts
import assert from "node:assert/strict";
import { ObjectId } from "mongodb";
import {
  cleanTagName,
  findSimilarTag,
  frequentTags,
  matchKey,
  rankSuggestions,
  tagsMentioned,
  validateNewTag,
  MAX_TAGS_PER_ENTRY,
} from "../lib/tagging";

let failed = 0;
function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}\n     ${(err as Error).message}`);
  }
}

const tag = (name: string) => ({ _id: new ObjectId(), name });
const office = tag("Office");
const eid = tag("Eid");
const trip = tag("Murree Trip");
const ammi = tag("Ammi");
const groceriesTag = tag("Groceries Run");
const tags = [office, eid, trip, ammi, groceriesTag];
const id = (t: { _id: ObjectId }) => t._id.toHexString();
const categories = [
  { name: "Food" },
  { name: "Groceries" },
  { name: "Transport" },
];
const people = [{ name: "Bilal" }];

test("matchKey ignores case, #, spacing and plurals", () => {
  assert.equal(matchKey("#Office"), matchKey("office"));
  assert.equal(matchKey("Murree  Trips"), matchKey("murree trip"));
  assert.equal(matchKey("Utilities"), matchKey("utility"));
  assert.notEqual(matchKey("Glass"), matchKey("Glas"));
});

test("findSimilarTag maps duplicates onto the existing tag", () => {
  assert.equal(findSimilarTag("office", tags), office);
  assert.equal(findSimilarTag("#OFFICE", tags), office);
  assert.equal(findSimilarTag("Murree trips", tags), trip);
  assert.equal(findSimilarTag("Murre Trip", tags), trip); // one-letter typo
  assert.equal(findSimilarTag("Eids", tags), eid);
});

test("findSimilarTag does not merge different short words", () => {
  assert.equal(findSimilarTag("Ami", tags), undefined); // too short for typo matching
  assert.equal(findSimilarTag("Wedding", tags), undefined);
  assert.equal(findSimilarTag("Off", tags), undefined);
});

test("cleanTagName rejects junk", () => {
  for (const bad of [
    "",
    "a",
    "500",
    "2026",
    "Rs 500",
    "pkr",
    "today",
    "Cash",
    "misc",
    "x".repeat(31),
    "Bill 12345",
    "@@@",
    "#",
  ]) {
    assert.equal(cleanTagName(bad), null, `should reject "${bad}"`);
  }
  assert.equal(cleanTagName("  #Murree   Trip "), "Murree Trip");
  assert.equal(cleanTagName("Eid 2"), "Eid 2");
  assert.equal(cleanTagName("ابو"), "ابو");
});

test("validateNewTag refuses category and person names", () => {
  assert.deepEqual(validateNewTag("food", { categories, people }), {
    ok: false,
    reason: "is a category",
  });
  assert.deepEqual(validateNewTag("Groceries", { categories, people }), {
    ok: false,
    reason: "is a category",
  });
  assert.deepEqual(validateNewTag("bilal", { categories, people }), {
    ok: false,
    reason: "is a person",
  });
  assert.deepEqual(validateNewTag("Wedding", { categories, people }), {
    ok: true,
    name: "Wedding",
  });
});

test("tagsMentioned finds whole words and #tags only", () => {
  assert.deepEqual(tagsMentioned("office ke liye 500 ka lunch", tags), [
    office,
  ]);
  assert.deepEqual(tagsMentioned("lunch #eid", tags), [eid]);
  assert.deepEqual(tagsMentioned("murree trip pe petrol", tags), [trip]);
  assert.deepEqual(tagsMentioned("officer ko 500 diye", tags), []); // no substring hits
  assert.deepEqual(tagsMentioned("Eidgah road", tags), []);
  assert.deepEqual(tagsMentioned(undefined, tags), []);
});

test("frequentTags needs both support and share", () => {
  const rows = (n: number, withTag: number) =>
    Array.from({ length: n }, (_, i) => ({
      tag_ids: i < withTag ? [office._id] : [],
    }));
  assert.deepEqual(frequentTags(rows(3, 2), { support: 2, share: 0.6 }), [
    id(office),
  ]);
  assert.deepEqual(frequentTags(rows(1, 1), { support: 2, share: 0.6 }), []); // one entry is not a habit
  assert.deepEqual(frequentTags(rows(10, 5), { support: 2, share: 0.6 }), []); // 50% is not enough
  assert.deepEqual(frequentTags([], { support: 2, share: 0.6 }), []);
  // a duplicated id on one row counts once
  assert.deepEqual(
    frequentTags([{ tag_ids: [eid._id, eid._id] }, { tag_ids: [] }], {
      support: 2,
      share: 0.5,
    }),
    [],
  );
});

const base = {
  tags,
  text: [],
  item: [],
  context: [],
  aiNames: [],
  rejected: new Set<string>(),
  categories,
  people,
};

test("text and item history are auto, context and ai are not", () => {
  const out = rankSuggestions({
    ...base,
    text: [id(office)],
    item: [id(eid)],
    context: [id(trip)],
    aiNames: ["Ammi"],
  });
  assert.deepEqual(
    out.map((s) => [s.name, s.source, s.auto]),
    [
      ["Office", "text", true],
      ["Eid", "item", true],
      ["Murree Trip", "context", false],
      ["Ammi", "ai", false],
    ],
  );
});

test("ai names map to existing tags instead of creating duplicates", () => {
  const out = rankSuggestions({
    ...base,
    aiNames: ["office", "Offices", "#OFFICE"],
  });
  assert.equal(out.length, 1);
  assert.equal(out[0]!.id, id(office));
});

test("invalid ai names are dropped; valid new ones have no id", () => {
  const out = rankSuggestions({
    ...base,
    aiNames: ["Food", "500", "Bilal", "Wedding", "wedding"],
  });
  assert.deepEqual(out, [
    { id: null, name: "Wedding", source: "ai", auto: false },
  ]);
});

test("rejected tags never come back", () => {
  const out = rankSuggestions({
    ...base,
    text: [id(office)],
    item: [id(eid)],
    rejected: new Set([id(office), id(eid)]),
  });
  assert.deepEqual(out, []);
});

test("unknown ids are ignored", () => {
  const out = rankSuggestions({
    ...base,
    item: [new ObjectId().toHexString()],
  });
  assert.deepEqual(out, []);
});

test(`at most ${MAX_TAGS_PER_ENTRY} auto tags, the rest become suggestions`, () => {
  const out = rankSuggestions({ ...base, text: tags.map(id) });
  assert.equal(out.filter((s) => s.auto).length, MAX_TAGS_PER_ENTRY);
  assert.equal(out.length, tags.length);
});

test("same tag from several signals appears once, strongest source wins", () => {
  const out = rankSuggestions({
    ...base,
    text: [id(eid)],
    item: [id(eid)],
    context: [id(eid)],
    aiNames: ["Eid"],
  });
  assert.deepEqual(
    out.map((s) => [s.name, s.source, s.auto]),
    [["Eid", "text", true]],
  );
});

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nall passed");
