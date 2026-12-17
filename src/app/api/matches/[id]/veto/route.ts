import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { rerollBoardSquare } from "@/lib/board-generator";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  computeSharedGames,
  getDb,
  getMatchByIdOrCode,
  saveDb,
} from "@/lib/store";

const VetoSchema = z.object({
  squareId: z.string().min(1),
});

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
  if (match.status !== "veto") {
    return NextResponse.json(
      { error: "Vetoes can only be used during the pre-match veto phase." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = VetoSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "squareId is required" }, { status: 400 });
  }

  const db = getDb();
  const players = db.matchPlayers.filter((p) => p.matchId === match.id);
  const player = players.find((p) => p.userId === userId);
  if (!player) {
    return NextResponse.json({ error: "You are not in this match." }, { status: 403 });
  }
  if (player.vetoesRemaining <= 0) {
    return NextResponse.json({ error: "No vetoes remaining." }, { status: 400 });
  }

  const matchSquares = db.boardSquares.filter((s) => s.matchId === match.id);
  const targetIdx = db.boardSquares.findIndex(
    (s) => s.matchId === match.id && s.id === parsed.data.squareId
  );
  if (targetIdx === -1) {
    return NextResponse.json({ error: "Square not found" }, { status: 404 });
  }

  const targetSquare = db.boardSquares[targetIdx];
  const shared = computeSharedGames(players[0].userId, players[1].userId);
  const rolledIds = new Set(match.rngRoll?.selectedGameIds ?? []);
  const candidateGames =
    rolledIds.size > 0
      ? shared.filter((s) => rolledIds.has(s.game.id)).map((s) => s.game)
      : shared.map((s) => s.game);

  const replacement = await rerollBoardSquare({
    existingSquares: matchSquares,
    targetSquare,
    candidateGames: candidateGames.length > 0 ? candidateGames : shared.map((s) => s.game),
    durationPreset: match.durationPreset,
    includeAsyncPvp: match.includeAsyncPvp,
  });

  db.boardSquares[targetIdx] = replacement;
  player.vetoesRemaining -= 1;
  // Reset ready flags when the board changes so both players inspect the new square
  for (const p of players) p.isReady = false;

  addMatchEvent(
    match.id,
    player.userId,
    player.displayName,
    "veto",
    `${player.displayName} vetoed "${targetSquare.objectiveTitle}" → swapped to "${replacement.objectiveTitle}" (${replacement.gameTitle}).`,
    { squareId: replacement.id }
  );

  saveDb();
  broadcastMatchUpdate(match.id, "square_vetoed");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
