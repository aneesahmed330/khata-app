import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { resolveOrCreateTag } from "@/lib/resolve";
import { cleanTagName, findSimilarTag } from "@/lib/tagging";
import { loadLedger, tagTotals } from "@/lib/analytics";

// Mobile-only: backs the tag picker on the manual-entry and edit-transaction
// screens. GET lists every tag the user has (for the picker); POST resolves
// a typed name to an existing tag or creates one, mirroring how NL commit
// already handles new_tags (lib/resolve.ts's resolveOrCreateTag).

export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const tags = await scope.tags.find({}, { sort: { usage_count: -1 } }).toArray();

  // ?totals=1 backs the mobile Tags screen (same numbers as web /tags).
  if (new URL(req.url).searchParams.get("totals")) {
    const totals = tagTotals(await loadLedger(scope), tags);
    const used = new Set(totals.map((t) => t.id));
    const unused = tags
      .filter((t) => !used.has(t._id.toHexString()))
      .map((t) => ({ id: t._id.toHexString(), name: t.name, total: 0, count: 0, thisMonth: 0, last: null }));
    return NextResponse.json({ tags: [...totals, ...unused] });
  }

  return NextResponse.json({
    tags: tags.map((t) => ({ id: t._id.toHexString(), name: t.name })),
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const scope = await forUser(session.userId);
  const body = await req.json().catch(() => ({}));
  const raw = String(body.name ?? "").trim();
  if (!raw) return NextResponse.json({ error: "Tag name is required." }, { status: 400 });

  // Typed by hand, so category/person-name rules don't apply — but the same
  // thing spelled differently must land on the tag that already exists.
  const existing = findSimilarTag(raw, await scope.tags.find({}).toArray());
  if (existing) {
    return NextResponse.json({ id: existing._id.toHexString(), name: existing.name, created: false });
  }
  const name = cleanTagName(raw);
  if (!name) {
    return NextResponse.json(
      { error: "Use 2-30 letters or numbers for a tag, not an amount or date." },
      { status: 400 },
    );
  }
  const res = await resolveOrCreateTag(scope, name);
  return NextResponse.json({ id: res.id.toHexString(), name, created: res.created });
}
