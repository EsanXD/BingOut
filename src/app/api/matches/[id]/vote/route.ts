import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  computeSharedGames,
  getDb,
  getMatchByIdOrCode,
  saveDb,
} from "@/lib/store";

const VoteSchema = z.object({
  gameId: z.string().min(1).optional(),
  clearAll: z.boolean().optional(),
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
  if (match.status !== "lobby") {
    return NextResponse.json(
      { error: "Game votes can only be changed while in the lobby." },
      { status: 400 }
    );
  }
  if (match.gameSpread === "chaos") {
    return NextResponse.json(
      { error: "Full Library Chaos uses all shared games—no voting needed!" },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = VoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid vote payload" }, { status: 400 });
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
  if (players.length < 2) {
    return NextResponse.json(
      { error: "Wait for Player 2 to join before voting on shared games." },
      { status: 400 }
    );
  }

  if (!match.gameVotesByUser) {
    match.gameVotesByUser = {};
  }

  if (parsed.data.clearAll) {
    match.gameVotesByUser[userId] = [];
    actor.isReady = false;
    saveDb();
    broadcastMatchUpdate(match.id, "vote_updated");
    return NextResponse.json(buildMatchDetailPayload(match.id, userId));
  }

  const gameId = parsed.data.gameId;
  if (!gameId) {
    return NextResponse.json({ error: "gameId is required" }, { status: 400 });
  }

  const shared = computeSharedGames(players[0].userId, players[1].userId);
  const targetShared = shared.find((sg) => sg.game.id === gameId);
  if (!targetShared) {
    return NextResponse.json(
      { error: "That game is not in your shared library." },
      { status: 400 }
    );
  }

  const currentVotes = match.gameVotesByUser[userId] ?? [];

  if (match.gameSpread === "single") {
    if (currentVotes.includes(gameId)) {
      match.gameVotesByUser[userId] = [];
    } else {
      match.gameVotesByUser[userId] = [gameId];
      addMatchEvent(
        match.id,
        actor.userId,
        actor.displayName,
        "vote",
        `${actor.displayName} nominated ${targetShared.game.title} for the Single-Game spin.`
      );
    }
  } else {
    // Mini-Playlist: vote for up to 5 shared games
    const maxVotes = Math.min(5, shared.length);
    if (currentVotes.includes(gameId)) {
      match.gameVotesByUser[userId] = currentVotes.filter((g) => g !== gameId);
    } else {
      if (currentVotes.length >= maxVotes) {
        return NextResponse.json(
          {
            error: `You can nominate at most ${maxVotes} games for Mini-Playlist. Deselect one to swap.`,
          },
          { status: 400 }
        );
      }
      match.gameVotesByUser[userId] = [...currentVotes, gameId];
    }
  }

  // Changing a vote unreadies the player so they explicitly confirm their final picks
  actor.isReady = false;
  saveDb();
  broadcastMatchUpdate(match.id, "vote_updated");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
