import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  getDb,
  getMatchByIdOrCode,
  saveDb,
  upsertUserGame,
} from "@/lib/store";

const ConfirmGameSchema = z.object({
  canonicalGameId: z.string().min(1),
});

/**
 * Lets a player manually confirm they also own a rival's Non-Steam game,
 * adding it to their profile library and immediately unlocking it in the match's shared pool.
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id } = await context.params;
  const match = getMatchByIdOrCode(id);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = ConfirmGameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "canonicalGameId is required" },
      { status: 400 }
    );
  }

  const db = getDb();
  const players = db.matchPlayers.filter((p) => p.matchId === match.id);
  const actor = players.find((p) => p.userId === userId);
  if (!actor) {
    return NextResponse.json(
      { error: "You are not a player in this match." },
      { status: 403 }
    );
  }

  const game = db.canonicalGames.find(
    (g) => g.id === parsed.data.canonicalGameId
  );
  if (!game) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }

  // Grab platform label from rival's entry if present
  const rivalEntry = db.userGames.find(
    (ug) =>
      ug.userId !== userId &&
      ug.canonicalGameId === game.id &&
      ug.source === "non_steam"
  );

  upsertUserGame({
    userId,
    canonicalGameId: game.id,
    source: "non_steam",
    platformLabel: rivalEntry?.platformLabel ?? "Non-Steam",
  });

  addMatchEvent(
    match.id,
    actor.userId,
    actor.displayName,
    "join",
    `${actor.displayName} confirmed they also own ${game.title} (${
      rivalEntry?.platformLabel ?? "Non-Steam"
    }) — added to Shared Pool!`
  );

  saveDb();
  broadcastMatchUpdate(match.id, "non_steam_confirmed");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
