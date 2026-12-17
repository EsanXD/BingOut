import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { getDb, getLinkedAccounts, getUserLibrary } from "@/lib/store";

export async function GET(req: NextRequest) {
  const userId = await getSessionUserId();
  const q = req.nextUrl.searchParams.get("q")?.trim().toLowerCase() ?? "";
  const db = getDb();

  const library = userId ? getUserLibrary(userId) : [];
  const linkedAccounts = userId ? getLinkedAccounts(userId) : [];
  const ownedIds = new Set(library.map((l) => l.canonicalGameId));

  const catalog = db.canonicalGames
    .filter((g) => {
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.genres.some((genre) => genre.toLowerCase().includes(q)) ||
        g.tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .map((g) => ({
      ...g,
      isOwnedByCurrentUser: ownedIds.has(g.id),
    }));

  return NextResponse.json({
    library,
    linkedAccounts,
    catalog,
  });
}
