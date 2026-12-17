import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { parseEpicLibraryImport } from "@/lib/epic";
import { lookupIgdbGameByTitle } from "@/lib/igdb";
import {
  findOrCreateCanonicalGame,
  getDb,
  saveDb,
  upsertUserGame,
} from "@/lib/store";

const EpicImportSchema = z.object({
  mode: z.enum(["import_text", "quick_pick"]),
  rawText: z.string().optional(),
  gameIds: z.array(z.string()).optional(),
  customTitles: z.array(z.string()).optional(),
  markReady: z.boolean().optional(),
});

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = EpicImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid import payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { mode, rawText, gameIds, customTitles, markReady } = parsed.data;
  const db = getDb();
  let addedCount = 0;
  const importedTitles: string[] = [];

  if (mode === "quick_pick") {
    for (const gid of gameIds ?? []) {
      const game = db.canonicalGames.find((g) => g.id === gid);
      if (!game) continue;
      upsertUserGame({
        userId,
        canonicalGameId: game.id,
        source: "epic_manual",
        isReadyInstalled: markReady ?? true,
      });
      addedCount++;
      importedTitles.push(game.title);
    }

    for (const rawTitle of customTitles ?? []) {
      const clean = rawTitle.trim();
      if (!clean) continue;
      const igdb = await lookupIgdbGameByTitle(clean);
      const canonical = findOrCreateCanonicalGame({
        title: clean,
        igdbId: igdb?.igdbId,
        summary: igdb?.summary,
        coverUrl: igdb?.coverUrl,
        genres: igdb?.genres,
        gameModes: igdb?.gameModes,
      });
      upsertUserGame({
        userId,
        canonicalGameId: canonical.id,
        source: "epic_manual",
        isReadyInstalled: markReady ?? true,
      });
      addedCount++;
      importedTitles.push(canonical.title);
    }
  } else {
    const games = parseEpicLibraryImport(rawText ?? "");
    if (games.length === 0) {
      return NextResponse.json(
        {
          error:
            "No games found in that import. Paste a Playnite JSON, Heroic/Legendary installed.json, Epic GDPR JSON, or one game title per line.",
        },
        { status: 400 }
      );
    }

    for (const g of games) {
      const canonical = findOrCreateCanonicalGame({
        title: g.title,
        epicSlug: g.epicSlug ?? null,
      });
      upsertUserGame({
        userId,
        canonicalGameId: canonical.id,
        source: "epic_import",
        playtimeMins: g.playtimeMins ?? 0,
        isReadyInstalled: markReady ?? g.isReadyInstalled ?? false,
      });
      addedCount++;
      importedTitles.push(canonical.title);
    }
  }

  // Ensure an Epic linked account badge exists if they imported Epic games
  const hasEpicLink = db.linkedAccounts.some(
    (l) => l.userId === userId && l.provider === "epic"
  );
  const now = new Date().toISOString();
  if (hasEpicLink) {
    const link = db.linkedAccounts.find(
      (l) => l.userId === userId && l.provider === "epic"
    );
    if (link) link.lastSyncedAt = now;
  }

  saveDb();
  return NextResponse.json({
    ok: true,
    addedCount,
    importedTitles: importedTitles.slice(0, 20),
  });
}
