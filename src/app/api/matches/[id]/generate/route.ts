import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  getDb,
  getMatchByIdOrCode,
  getUserById,
  saveDb,
} from "@/lib/store";

/**
 * Resets a completed match back into the Lobby for a Rematch so both players
 * go through voting, RNG spin, and mutual ready-up again.
 */
export async function POST(
  _req: NextRequest,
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
  if (match.status !== "completed") {
    return NextResponse.json(
      {
        error:
          "Use the mutual Ready/Unready flow to advance stages—neither player can force-skip a stage.",
      },
      { status: 400 }
    );
  }

  const db = getDb();
  const players = db.matchPlayers.filter((p) => p.matchId === match.id);
  if (!players.some((p) => p.userId === userId)) {
    return NextResponse.json({ error: "Not a match participant" }, { status: 403 });
  }

  db.boardSquares = db.boardSquares.filter((s) => s.matchId !== match.id);
  match.status = "lobby";
  match.gameVotesByUser = {};
  match.rngRoll = null;
  match.winnerUserId = null;
  match.winningLine = null;
  match.startedAt = null;
  match.endsAt = null;
  match.completedAt = null;
  match.proofsCleanedAt = null;

  for (const p of players) {
    p.isReady = false;
    p.score = 0;
    p.vetoesRemaining = match.vetoesPerPlayer;
  }

  const actor = getUserById(userId);
  addMatchEvent(
    match.id,
    userId,
    actor?.displayName ?? "Player",
    "ready",
    `${actor?.displayName ?? "Player"} opened a Rematch lobby! Cast new votes and ready up.`
  );

  saveDb();
  broadcastMatchUpdate(match.id, "rematch_lobby");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
