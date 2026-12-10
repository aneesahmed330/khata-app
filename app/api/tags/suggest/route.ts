import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { forUser } from "@/lib/scope";
import { suggestTags } from "@/lib/tagging";

// Manual entry asks here as the item/category/person is filled in. History
// and text signals only — no LLM, so it is cheap enough to call on every change.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : undefined);

  const scope = await forUser(session.userId);
  const tags = await scope.tags.find({}).toArray();
  const suggestions = await suggestTags(
    scope,
    {
      rawText: str(body.note),
      item: str(body.item),
      categoryId: str(body.categoryId),
      personId: str(body.personId),
    },
    { tags, categories: [], people: [] },
  );
  return NextResponse.json({ suggestions });
}
