// Tag suggestion pipeline. Deterministic signals decide; the LLM only proposes.
//
//   1. text     — an existing tag named in the message ("#office", "office ke liye")  -> auto
//   2. item     — past entries of the same item carry the tag (>=2 entries, >=60%)    -> auto
//   3. context  — same category / person / holding history (weaker)                  -> suggest
//   4. ai       — names the LLM proposed; mapped onto existing tags when similar      -> suggest
//
// "auto" tags arrive preselected in the preview; everything else needs a tap.
// Nothing is ever created from a suggestion alone: commit only creates a tag
// whose name the client sends back after the user saw it (see resolveTags).
import { ObjectId } from "mongodb";
import { getDb } from "./db";
import { normalizeName } from "./taxonomy";
import type { UserScope } from "./scope";
import type { CategoryDoc, PersonDoc, TagDoc } from "./types";

export type TagSource = "text" | "item" | "context" | "ai";

export interface TagSuggestion {
  /** null = a brand-new tag the AI proposed; created only if the user keeps it. */
  id: string | null;
  name: string;
  source: TagSource;
  auto: boolean;
}

export const MAX_TAGS_PER_ENTRY = 3;
const MAX_SUGGESTIONS = 6;
const MAX_NEW_TAGS_PER_DAY = 10;
const HISTORY_LIMIT = 40;

// Thresholds: support = how many past entries carry the tag, share = support / entries looked at.
const ITEM_RULE = { support: 2, share: 0.6 };
const PERSON_RULE = { support: 2, share: 0.6 };
const CATEGORY_RULE = { support: 3, share: 0.5 };

// ── Pure helpers (unit-tested in scripts/test-tagging.ts) ────────────────

export function tagKey(name: string): string {
  return normalizeName(name.trim().replace(/^#+/, "")).replace(/[\s_-]+/g, " ");
}

function singularWord(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss"))
    return w.slice(0, -1);
  return w;
}

/** Key used for "is this the same tag?" — case, spacing, '#', and plural-insensitive. */
export function matchKey(name: string): string {
  return tagKey(name).split(" ").map(singularWord).join(" ");
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [
    i,
    ...Array(b.length).fill(0),
  ]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
  }
  return dp[a.length]![b.length]!;
}

/** An existing tag that is the same thing as `name`: exact/plural match, or a one-letter typo on names of 5+ letters. */
export function findSimilarTag<T extends { name: string }>(
  name: string,
  tags: T[],
): T | undefined {
  const k = matchKey(name);
  if (!k) return undefined;
  const exact = tags.find((t) => matchKey(t.name) === k);
  if (exact) return exact;
  if (k.length < 5) return undefined;
  return tags.find((t) => {
    const tk = matchKey(t.name);
    return (
      tk.length >= 5 &&
      Math.abs(tk.length - k.length) <= 1 &&
      levenshtein(tk, k) <= 1
    );
  });
}

/** Trimmed display form, or null when the name can't be a tag at all. */
export function cleanTagName(raw: string): string | null {
  const name = raw.trim().replace(/^#+/, "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 30) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} &'-]*$/u.test(name)) return null;
  if (!/\p{L}/u.test(name)) return null; // "500", "2026"
  if (/^(rs|pkr|rupees?)\b/i.test(name)) return null;
  if (/\d{3,}/.test(name)) return null; // amounts / dates smuggled into a name
  if (
    /^(today|yesterday|tomorrow|aaj|kal|cash|bank|expense|income|misc|other|others|general|tag|tags)$/i.test(
      name,
    )
  ) {
    return null;
  }
  return name;
}

export type NewTagVerdict =
  { ok: true; name: string } | { ok: false; reason: string };

/** A proposed brand-new tag must not duplicate what the entry already records elsewhere. */
export function validateNewTag(
  raw: string,
  ctx: {
    categories: Pick<CategoryDoc, "name">[];
    people: Pick<PersonDoc, "name">[];
  },
): NewTagVerdict {
  const name = cleanTagName(raw);
  if (!name) return { ok: false, reason: "invalid" };
  const k = matchKey(name);
  if (ctx.categories.some((c) => matchKey(c.name) === k))
    return { ok: false, reason: "is a category" };
  if (ctx.people.some((p) => matchKey(p.name) === k))
    return { ok: false, reason: "is a person" };
  return { ok: true, name };
}

/** Existing tags named in the message, as a whole word or as #tag. */
export function tagsMentioned<T extends { name: string }>(
  text: string | undefined,
  tags: T[],
): T[] {
  if (!text) return [];
  const words = ` ${normalizeName(text).replace(/[^\p{L}\p{N}#]+/gu, " ")} `;
  return tags.filter((t) => {
    const k = tagKey(t.name);
    if (k.length < 3) return words.includes(` #${k} `);
    return words.includes(` ${k} `) || words.includes(` #${k} `);
  });
}

/** Tag ids carried by at least `rule.support` rows and `rule.share` of all rows. */
export function frequentTags(
  rows: { tag_ids?: ObjectId[] }[],
  rule: { support: number; share: number },
): string[] {
  if (rows.length === 0) return [];
  const counts = new Map<string, number>();
  for (const r of rows) {
    for (const id of new Set((r.tag_ids ?? []).map((t) => t.toHexString()))) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, n]) => n >= rule.support && n / rows.length >= rule.share)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => id);
}

export interface RankInput {
  tags: Pick<TagDoc, "_id" | "name">[];
  text: string[];
  item: string[];
  context: string[];
  aiNames: string[];
  /** Tag ids the user keeps removing for this item/person. */
  rejected: Set<string>;
  categories: Pick<CategoryDoc, "name">[];
  people: Pick<PersonDoc, "name">[];
}

export function rankSuggestions(input: RankInput): TagSuggestion[] {
  const byId = new Map(
    input.tags.map((t) => [t._id.toHexString(), t] as const),
  );
  const out: TagSuggestion[] = [];
  const seen = new Set<string>();

  const push = (id: string, source: TagSource, auto: boolean) => {
    const tag = byId.get(id);
    if (!tag || seen.has(id) || input.rejected.has(id)) return;
    seen.add(id);
    out.push({ id, name: tag.name, source, auto });
  };

  input.text.forEach((id) => push(id, "text", true));
  input.item.forEach((id) => push(id, "item", true));
  input.context.forEach((id) => push(id, "context", false));

  const newKeys = new Set<string>();
  for (const raw of input.aiNames) {
    const existing = findSimilarTag(raw, input.tags);
    if (existing) {
      push(existing._id.toHexString(), "ai", false);
      continue;
    }
    const verdict = validateNewTag(raw, input);
    if (!verdict.ok) continue;
    const k = matchKey(verdict.name);
    if (newKeys.has(k)) continue;
    newKeys.add(k);
    out.push({ id: null, name: verdict.name, source: "ai", auto: false });
  }

  let autos = 0;
  return out
    .map((s) =>
      s.auto && ++autos > MAX_TAGS_PER_ENTRY ? { ...s, auto: false } : s,
    )
    .slice(0, MAX_SUGGESTIONS);
}

// ── DB-backed pipeline ───────────────────────────────────────────────────

export interface TagDraft {
  rawText?: string;
  item?: string;
  categoryId?: string;
  personId?: string;
  holdingId?: string;
  /** new_tags from the LLM — proposals only. */
  aiNames?: string[];
}

export interface TagContext {
  tags: TagDoc[];
  categories: Pick<CategoryDoc, "name">[];
  people: Pick<PersonDoc, "name">[];
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function oid(id: string | undefined): ObjectId | null {
  return id && ObjectId.isValid(id) ? new ObjectId(id) : null;
}

export function feedbackKeys(draft: {
  item?: string;
  personId?: string;
  holdingId?: string;
}): string[] {
  const keys: string[] = [];
  const item = draft.item ? tagKey(draft.item) : "";
  if (item) keys.push(`item:${item}`);
  if (draft.personId) keys.push(`person:${draft.personId}`);
  if (draft.holdingId) keys.push(`holding:${draft.holdingId}`);
  return keys;
}

async function historyRows(scope: UserScope, filter: Record<string, unknown>) {
  return scope.transactions
    .find(
      { ...filter, deleted_at: { $exists: false } },
      { projection: { tag_ids: 1 } },
    )
    .sort({ date: -1 })
    .limit(HISTORY_LIMIT)
    .toArray();
}

export async function suggestTags(
  scope: UserScope,
  draft: TagDraft,
  ctx: TagContext,
): Promise<TagSuggestion[]> {
  if (ctx.tags.length === 0 && !draft.aiNames?.length) return [];

  const item = draft.item?.trim();
  const categoryId = oid(draft.categoryId);
  const personId = oid(draft.personId);
  const holdingId = oid(draft.holdingId);

  const [itemRows, categoryRows, personRows, holdingRows, rejected] =
    await Promise.all([
      item
        ? historyRows(scope, {
            item: { $regex: `^${escapeRegex(item)}$`, $options: "i" },
          })
        : [],
      categoryId ? historyRows(scope, { category_id: categoryId }) : [],
      personId ? historyRows(scope, { person_id: personId }) : [],
      holdingId ? historyRows(scope, { holding_id: holdingId }) : [],
      rejectedTagIds(scope, feedbackKeys(draft)),
    ]);

  return rankSuggestions({
    tags: ctx.tags,
    text: tagsMentioned(draft.rawText, ctx.tags).map((t) =>
      t._id.toHexString(),
    ),
    item: [
      ...frequentTags(itemRows, ITEM_RULE),
      ...frequentTags(personRows, PERSON_RULE),
      ...frequentTags(holdingRows, PERSON_RULE),
    ],
    context: frequentTags(categoryRows, CATEGORY_RULE),
    aiNames: draft.aiNames ?? [],
    rejected,
    categories: ctx.categories,
    people: ctx.people,
  });
}

/** Only the preselected ones — for write paths with no preview (loans, investments). */
export async function autoTagIds(
  scope: UserScope,
  draft: TagDraft,
): Promise<ObjectId[]> {
  const tags = await scope.tags.find({}).toArray();
  if (tags.length === 0) return [];
  const suggestions = await suggestTags(
    scope,
    { ...draft, aiNames: [] },
    { tags, categories: [], people: [] },
  );
  return suggestions
    .filter((s) => s.auto && s.id)
    .map((s) => new ObjectId(s.id!));
}

// ── Feedback: remember removed suggestions so they stop coming back ──────

interface TagFeedbackDoc {
  user_id: ObjectId;
  key: string;
  tag_id: ObjectId;
  accepted: number;
  rejected: number;
}

async function feedbackCol() {
  return (await getDb()).collection<TagFeedbackDoc>("tag_feedback");
}

async function rejectedTagIds(
  scope: UserScope,
  keys: string[],
): Promise<Set<string>> {
  if (keys.length === 0) return new Set();
  const rows = await (
    await feedbackCol()
  )
    .find({ user_id: scope.userId, key: { $in: keys } })
    .toArray();
  return new Set(
    rows
      .filter((r) => r.rejected > r.accepted)
      .map((r) => r.tag_id.toHexString()),
  );
}

export async function recordTagFeedback(
  scope: UserScope,
  keys: string[],
  accepted: ObjectId[],
  rejected: ObjectId[],
): Promise<void> {
  if (keys.length === 0 || accepted.length + rejected.length === 0) return;
  const ops = keys.flatMap((key) => [
    ...accepted.map((tag_id) => ({ tag_id, field: "accepted" as const, key })),
    ...rejected.map((tag_id) => ({ tag_id, field: "rejected" as const, key })),
  ]);
  await (
    await feedbackCol()
  ).bulkWrite(
    ops.map(({ tag_id, field, key }) => ({
      updateOne: {
        filter: { user_id: scope.userId, key, tag_id },
        update: {
          $inc: { [field]: 1 },
          $setOnInsert: {
            user_id: scope.userId,
            key,
            tag_id,
            [field === "accepted" ? "rejected" : "accepted"]: 0,
          },
        },
        upsert: true,
      },
    })),
    { ordered: false },
  );
}

// ── Commit-side resolution ───────────────────────────────────────────────

export interface ResolvedTags {
  ids: ObjectId[];
  created: string[];
}

/**
 * Turns what the client sent back into tag ids, re-validating everything:
 *  - ids must be this user's existing tags (anything else is dropped)
 *  - names map onto an existing similar tag first; a new tag is created only
 *    when `reviewed` (the user saw it in the preview) and it passes validation
 *    and the daily cap
 *  - at most MAX_TAGS_PER_ENTRY in total
 */
export async function resolveTags(
  scope: UserScope,
  input: { ids?: string[]; names?: string[]; reviewed: boolean },
): Promise<ResolvedTags> {
  const tags = await scope.tags.find({}).toArray();
  const byId = new Map(tags.map((t) => [t._id.toHexString(), t] as const));
  const ids: ObjectId[] = [];
  const seen = new Set<string>();
  const created: string[] = [];
  const add = (id: ObjectId) => {
    const k = id.toHexString();
    if (seen.has(k) || ids.length >= MAX_TAGS_PER_ENTRY) return;
    seen.add(k);
    ids.push(id);
  };

  for (const raw of input.ids ?? []) {
    const tag = byId.get(String(raw));
    if (tag) add(tag._id);
  }

  const names = input.names ?? [];
  if (names.length > 0) {
    const [categories, people] = await Promise.all([
      scope.categories.find({}, { projection: { name: 1 } }).toArray(),
      scope.people.find({}, { projection: { name: 1 } }).toArray(),
    ]);
    let budget = input.reviewed ? await newTagBudget(scope) : 0;
    for (const raw of names) {
      if (ids.length >= MAX_TAGS_PER_ENTRY) break;
      const existing = findSimilarTag(raw, tags);
      if (existing) {
        add(existing._id);
        continue;
      }
      if (budget <= 0) continue;
      const verdict = validateNewTag(raw, { categories, people });
      if (!verdict.ok) continue;
      const id = new ObjectId();
      const doc: TagDoc = {
        _id: id,
        user_id: scope.userId,
        name: verdict.name,
        name_normalized: normalizeName(verdict.name),
        auto_created: true,
        created_from_text: raw,
        created_at: new Date(),
        usage_count: 0,
      };
      try {
        await scope.tags.raw().insertOne(doc);
        tags.push(doc);
        created.push(verdict.name);
        budget--;
        add(id);
      } catch {
        // Unique index race: someone created the same name a moment ago.
        const again = await scope.tags.findOne({
          name_normalized: doc.name_normalized,
        });
        if (again) add(again._id);
      }
    }
  }
  return { ids, created };
}

async function newTagBudget(scope: UserScope): Promise<number> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const made = await scope.tags.countDocuments({ created_at: { $gte: since } });
  return Math.max(MAX_NEW_TAGS_PER_DAY - made, 0);
}

const TAGGABLE = new Set(["add_expense", "add_income", "lend_money", "borrow_money", "transfer"]);

interface ParsedLike {
  intent: string;
  item?: string;
  category_id?: string;
  person_id?: string;
  new_tags?: string[];
  actions?: ParsedLike[];
}

/** One suggestion list per action (a single-intent message is action 0). */
export async function suggestForParsed(
  scope: UserScope,
  parsed: ParsedLike,
  rawText: string,
  ctx: TagContext,
): Promise<TagSuggestion[][]> {
  const actions = parsed.intent === "multi" ? (parsed.actions ?? []) : [parsed];
  return Promise.all(
    actions.map((a) =>
      TAGGABLE.has(a.intent)
        ? suggestTags(
            scope,
            {
              // In a multi message the whole text mentions every action's tags; only
              // trust a text match when there is one action.
              rawText: actions.length === 1 ? rawText : undefined,
              item: a.item,
              categoryId: a.category_id,
              personId: a.person_id,
              aiNames: a.new_tags,
            },
            ctx,
          ).catch((err) => {
            console.error("tag suggestions failed:", err);
            return [];
          })
        : Promise.resolve([]),
    ),
  );
}
