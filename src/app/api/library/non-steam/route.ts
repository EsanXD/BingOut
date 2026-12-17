import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { lookupIgdbGameByTitle } from "@/lib/igdb";
import {
  findOrCreateCanonicalGame,
  saveDb,
  upsertUserGame,
} from "@/lib/store";

const NonSteamSchema = z.object({
  title: z
    .string()
    .min(2, "Enter a game title (at least 2 characters).")
    .max(80),
  platformLabel: z.string().max(40).optional(),
});

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Sign in first to add non-Steam games." },
      { status: 401 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = NonSteamSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid game details." },
      { status: 400 }
    );
  }

  const cleanTitle = parsed.data.title.trim();
  const platformLabel = parsed.data.platformLabel?.trim() || "Non-Steam";

  const igdb = await lookupIgdbGameByTitle(cleanTitle);
  const canonical = findOrCreateCanonicalGame({
    title: cleanTitle,
    igdbId: igdb?.igdbId,
    summary: igdb?.summary,
    coverUrl: igdb?.coverUrl,
    genres: igdb?.genres,
    gameModes: igdb?.gameModes,
  });

  upsertUserGame({
    userId,
    canonicalGameId: canonical.id,
    source: "non_steam",
    platformLabel,
  });

  saveDb();
  return NextResponse.json(
    {
      ok: true,
      game: canonical,
      platformLabel,
    },
    { status: 201 }
  );
}
