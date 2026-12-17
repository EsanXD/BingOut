import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { generateBingoBoard } from "@/lib/board-generator";
import { sendDiscordWebhook } from "@/lib/discord";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  buildPlaylistRngRoll,
  buildSingleGameRngRoll,
} from "@/lib/rng-selection";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  computeSharedGames,
  getDb,
  getMatchByIdOrCode,
  saveDb,
} from "@/lib/store";

/**
 * Mutual Ready / Unready gate for EVERY stage of board creation:
 * - lobby   -> (both ready) -> rolling (for single/playlist) OR veto/active (for chaos)
 * - rolling -> (both ready) -> veto (or active if vetoesPerPlayer === 0)
 * - veto    -> (both ready) -> active
 * Neither player can unilaterally force the next stage.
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

  const body = (await req.json().catch(() => ({}))) as {
    action?: "toggle_ready" | "ready" | "unready" | "pause" | "resume";
  };
  const action = body.action ?? "toggle_ready";
  const db = getDb();
  const players = db.matchPlayers.filter((p) => p.matchId === match.id);
  const player = players.find((p) => p.userId === userId);
  if (!player) {
    return NextResponse.json(
      { error: "You are not a player in this match." },
      { status: 403 }
    );
  }

  // Pause / Resume for active matches (great for Weekly Pop-In/Pop-Out)
  if (action === "pause" && match.status === "active") {
    match.status = "paused";
    addMatchEvent(
      match.id,
      player.userId,
      player.displayName,
      "ready",
      `${player.displayName} paused the match.`
    );
    saveDb();
    broadcastMatchUpdate(match.id, "paused");
    return NextResponse.json(buildMatchDetailPayload(match.id, userId));
  }

  if (action === "resume" && match.status === "paused") {
    match.status = "active";
    addMatchEvent(
      match.id,
      player.userId,
      player.displayName,
      "ready",
      `${player.displayName} resumed the match!`
    );
    saveDb();
    broadcastMatchUpdate(match.id, "resumed");
    return NextResponse.json(buildMatchDetailPayload(match.id, userId));
  }

  if (
    match.status !== "lobby" &&
    match.status !== "rolling" &&
    match.status !== "veto"
  ) {
    return NextResponse.json(
      { error: `Cannot change ready state while match is ${match.status}.` },
      { status: 400 }
    );
  }

  if (players.length < 2) {
    return NextResponse.json(
      { error: "Waiting for Player 2 to join before readying up." },
      { status: 400 }
    );
  }

  const nextReady =
    action === "ready"
      ? true
      : action === "unready"
      ? false
      : !player.isReady;

  // Validate vote requirements before readying up in the lobby
  const shared = computeSharedGames(players[0].userId, players[1].userId);
  const isAllAnyGame = (match.anyGameRatioPct ?? 0) === 100;
  if (match.status === "lobby" && nextReady && !isAllAnyGame) {
    if (shared.length === 0) {
      return NextResponse.json(
        { error: "You need at least 1 shared game in common before readying up (or use 100% Any-Game mode)." },
        { status: 400 }
      );
    }
    const votes = match.gameVotesByUser?.[player.userId] ?? [];
    if (match.gameSpread === "single" && votes.length !== 1) {
      return NextResponse.json(
        { error: "Select 1 shared game before readying up for the Single-Game spin." },
        { status: 400 }
      );
    }
    if (match.gameSpread === "playlist") {
      const requiredVotes = Math.min(5, shared.length);
      if (votes.length < requiredVotes) {
        return NextResponse.json(
          {
            error: `Pick ${requiredVotes} shared games (${votes.length}/${requiredVotes} picked) before readying up for the Mini-Playlist draw.`,
          },
          { status: 400 }
        );
      }
    }
  }

  player.isReady = nextReady;
  addMatchEvent(
    match.id,
    player.userId,
    player.displayName,
    "ready",
    nextReady
      ? `${player.displayName} is READY.`
      : `${player.displayName} unreadied.`
  );

  const bothReady = players.length >= 2 && players.every((p) => p.isReady);

  if (bothReady) {
    if (match.status === "lobby") {
      // Advance Lobby -> Rolling (single/playlist) OR Chaos Board Generation
      const sharedIds = shared.map((s) => s.game.id);
      const p1Votes = match.gameVotesByUser?.[players[0].userId] ?? [];
      const p2Votes = match.gameVotesByUser?.[players[1].userId] ?? [];

      if (
        !isAllAnyGame &&
        (match.gameSpread === "single" || match.gameSpread === "playlist")
      ) {
        const roll =
          match.gameSpread === "single"
            ? buildSingleGameRngRoll({
                p1VoteId: p1Votes[0] ?? sharedIds[0],
                p2VoteId: p2Votes[0] ?? sharedIds[0],
                sharedGameIds: sharedIds,
              })
            : buildPlaylistRngRoll({
                p1VoteIds: p1Votes,
                p2VoteIds: p2Votes,
                sharedGameIds: sharedIds,
                targetCount: Math.min(5, sharedIds.length),
              });

        match.rngRoll = roll;
        const chosenTitles = roll.selectedGameIds
          .map((gid) => shared.find((s) => s.game.id === gid)?.game.title ?? gid)
          .join(", ");

        // If all selections were unanimously agreed on (0 RNG slots needed),
        // automatically lock them in and skip the RNG spin stage!
        if (roll.slots.length === 0) {
          addMatchEvent(
            match.id,
            null,
            null,
            "roll",
            `🤝 Both players agreed on ${chosenTitles}! Automatically selected without RNG spin.`
          );
          const winnerIds = new Set(roll.selectedGameIds);
          const winningGames = shared
            .filter((s) => winnerIds.has(s.game.id))
            .map((s) => s.game);
          await buildBoardAndAdvanceToVetoOrActive(
            match,
            players,
            winningGames.length > 0 ? winningGames : shared.map((s) => s.game)
          );
          saveDb();
          broadcastMatchUpdate(match.id, "board_generated");
          return NextResponse.json(buildMatchDetailPayload(match.id, userId));
        }

        match.status = "rolling";
        for (const p of players) p.isReady = false;

        const nearMissCount = roll.slots.filter((s) => s.isNearMiss).length;
        const autoNote =
          roll.autoSelectedGameIds.length > 0
            ? ` (${roll.autoSelectedGameIds.length} auto-locked by mutual agreement)`
            : "";
        addMatchEvent(
          match.id,
          null,
          null,
          "roll",
          `🎰 RNG Spin locked in: ${chosenTitles}${autoNote}${
            nearMissCount > 0 ? " • Near-miss drama!" : ""
          }`
        );

        saveDb();
        broadcastMatchUpdate(match.id, "stage_rolling");
        return NextResponse.json(buildMatchDetailPayload(match.id, userId));
      } else {
        // Full Library Chaos -> generate board straight from all shared games
        await buildBoardAndAdvanceToVetoOrActive(
          match,
          players,
          shared.map((s) => s.game)
        );
        saveDb();
        broadcastMatchUpdate(match.id, "board_generated");
        return NextResponse.json(buildMatchDetailPayload(match.id, userId));
      }
    } else if (match.status === "rolling") {
      // Advance Rolling -> Generate board from RNG winners -> Veto (or Active)
      const winnerIds = new Set(match.rngRoll?.selectedGameIds ?? []);
      const winningGames = shared
        .filter((s) => winnerIds.has(s.game.id))
        .map((s) => s.game);
      const pool =
        winningGames.length > 0 ? winningGames : shared.map((s) => s.game);

      await buildBoardAndAdvanceToVetoOrActive(match, players, pool);
      saveDb();
      broadcastMatchUpdate(match.id, "board_generated");
      return NextResponse.json(buildMatchDetailPayload(match.id, userId));
    } else if (match.status === "veto") {
      // Advance Veto -> Active Match!
      const now = new Date();
      match.status = "active";
      match.startedAt = now.toISOString();
      match.endsAt = new Date(
        now.getTime() + match.durationSeconds * 1000
      ).toISOString();

      addMatchEvent(
        match.id,
        null,
        null,
        "start",
        `Match LIVE! Race to win the ${match.gridSize}×${match.gridSize} ${match.ruleset.toUpperCase()} board!`
      );

      void sendDiscordWebhook({
        webhookUrl: match.discordWebhookUrl,
        title: `BingOut Match Started! (${match.inviteCode})`,
        description: `${players
          .map((p) => p.displayName)
          .join(" vs ")} — ${match.gridSize}×${match.gridSize} ${
          match.ruleset
        } (${match.durationPreset}). Race is LIVE!`,
        color: 0x22c55e,
      });

      saveDb();
      broadcastMatchUpdate(match.id, "match_started");
      return NextResponse.json(buildMatchDetailPayload(match.id, userId));
    }
  }

  saveDb();
  broadcastMatchUpdate(match.id, nextReady ? "player_ready" : "player_unready");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}

async function buildBoardAndAdvanceToVetoOrActive(
  match: NonNullable<ReturnType<typeof getMatchByIdOrCode>>,
  players: ReturnType<typeof getDb>["matchPlayers"],
  candidateGames: ReturnType<typeof computeSharedGames>[number]["game"][]
) {
  const db = getDb();
  const squares = await generateBingoBoard({
    matchId: match.id,
    candidateGames,
    gridSize: match.gridSize,
    durationPreset: match.durationPreset,
    gameSpread: match.gameSpread,
    anyGameRatioPct: match.anyGameRatioPct ?? 25,
    includeAsyncPvp: match.includeAsyncPvp,
    playerUserIds: players.map((p) => p.userId),
  });

  db.boardSquares = db.boardSquares.filter((s) => s.matchId !== match.id);
  db.boardSquares.push(...squares);

  for (const p of players) {
    p.vetoesRemaining = match.vetoesPerPlayer;
    p.isReady = false;
    p.score = 0;
  }

  match.winnerUserId = null;
  match.winningLine = null;

  if (match.vetoesPerPlayer > 0) {
    match.status = "veto";
    match.startedAt = null;
    match.endsAt = null;
  } else {
    const now = new Date();
    match.status = "active";
    match.startedAt = now.toISOString();
    match.endsAt = new Date(
      now.getTime() + match.durationSeconds * 1000
    ).toISOString();
  }

  const aiCount = squares.filter((s) => s.objectiveSource === "llm").length;
  addMatchEvent(
    match.id,
    null,
    null,
    "generate",
    `Generated ${match.gridSize}×${match.gridSize} board${
      aiCount > 0 ? ` (${aiCount} AI-crafted challenges)` : ""
    } — Verification: ${
      match.proofMode === "honor" ? "Honor System" : "Screenshot Proof Required"
    }.`
  );
}
