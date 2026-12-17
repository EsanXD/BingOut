import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { normalizeGameTitle } from "@/data/catalog";
import { getSessionUserId } from "@/lib/auth";
import { evaluateMatchBoard } from "@/lib/bingo-rules";
import { sendDiscordWebhook } from "@/lib/discord";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  getDb,
  getMatchByIdOrCode,
  saveDb,
} from "@/lib/store";

const ClaimActionSchema = z.object({
  action: z.enum(["claim", "unclaim", "dispute", "resolve"]).default("claim"),
  proofUrl: z.string().max(600).optional().nullable(),
  claimedGameTitle: z.string().max(80).optional().nullable(),
  disputeNote: z.string().max(240).optional().nullable(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string; squareId: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { id, squareId } = await context.params;
  const match = getMatchByIdOrCode(id);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  if (match.status !== "active" && match.status !== "completed") {
    return NextResponse.json(
      { error: "Match must be active to update squares." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = ClaimActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action payload" }, { status: 400 });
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

  const square = db.boardSquares.find(
    (s) => s.matchId === match.id && s.id === squareId
  );
  if (!square) {
    return NextResponse.json({ error: "Square not found" }, { status: 404 });
  }

  const { action, proofUrl, claimedGameTitle, disputeNote } = parsed.data;

  if (action === "claim") {
    if (match.status === "completed") {
      return NextResponse.json(
        { error: "Match is already completed." },
        { status: 400 }
      );
    }

    // Lockout enforcement: cannot steal an already-claimed square
    if (
      (match.ruleset === "lockout" || match.ruleset === "blackout") &&
      square.claimedByUserId &&
      square.claimedByUserId !== userId
    ) {
      return NextResponse.json(
        { error: "This square is already locked out by your rival!" },
        { status: 409 }
      );
    }

    // Enforce screenshot proof whenever the match uses Screenshot Proof mode
    const cleanProof = proofUrl?.trim() || null;
    const requiresScreenshot = (match.proofMode ?? "screenshot") === "screenshot";
    if (requiresScreenshot && !cleanProof) {
      return NextResponse.json(
        {
          error:
            "Screenshot proof is required to claim squares in this match. Paste (Ctrl+V) or upload a screenshot first.",
          code: "PROOF_REQUIRED",
        },
        { status: 400 }
      );
    }

    if (
      cleanProof &&
      !cleanProof.startsWith("/api/proofs/") &&
      !cleanProof.startsWith("https://")
    ) {
      return NextResponse.json(
        { error: "Invalid proof URL format." },
        { status: 400 }
      );
    }

    // Enforce "No Game Twice" rule for ANY GAME (No Game Attached) squares!
    let cleanClaimedGame: string | null = null;
    if (square.isAnyGame) {
      cleanClaimedGame = claimedGameTitle?.trim() || null;
      if (!cleanClaimedGame || cleanClaimedGame.length < 2) {
        return NextResponse.json(
          {
            error:
              "Enter which game you completed this Any-Game challenge in (you cannot reuse the same game twice).",
            code: "GAME_REQUIRED",
          },
          { status: 400 }
        );
      }

      const normalizedCandidate = normalizeGameTitle(cleanClaimedGame);
      const alreadyUsedSquare = db.boardSquares.find(
        (other) =>
          other.matchId === match.id &&
          other.id !== square.id &&
          other.isAnyGame &&
          other.claimedByUserId === actor.userId &&
          other.status !== "open" &&
          other.claimedGameTitle &&
          normalizeGameTitle(other.claimedGameTitle) === normalizedCandidate
      );

      if (alreadyUsedSquare) {
        return NextResponse.json(
          {
            error: `You already used "${alreadyUsedSquare.claimedGameTitle}" on "${alreadyUsedSquare.objectiveTitle}"! Pick a different game.`,
            code: "GAME_ALREADY_USED",
          },
          { status: 400 }
        );
      }
    }

    square.claimedByUserId = actor.userId;
    square.claimedGameTitle = cleanClaimedGame;
    square.proofUrl = cleanProof ?? square.proofUrl;
    square.autoVerified = false;
    square.status = "claimed";
    square.disputeNote = null;
    square.claimedAt = new Date().toISOString();

    const gameLabel = square.isAnyGame
      ? `${cleanClaimedGame} (Any Game)`
      : square.gameTitle;

    addMatchEvent(
      match.id,
      actor.userId,
      actor.displayName,
      "claim",
      `${actor.displayName} claimed "${square.objectiveTitle}" in ${gameLabel}!`,
      { proofUrl: square.proofUrl, squareId: square.id }
    );

    void sendDiscordWebhook({
      webhookUrl: match.discordWebhookUrl,
      title: `${actor.displayName} claimed a square!`,
      description: `**${gameLabel}** — *${square.objectiveTitle}*`,
      color: actor.color === "blue" ? 0x00d2ff : 0xff4d2e,
      imageUrl: square.proofUrl,
    });
  } else if (action === "unclaim") {
    if (square.claimedByUserId !== actor.userId) {
      return NextResponse.json(
        { error: "You can only unclaim your own squares." },
        { status: 403 }
      );
    }
    square.claimedByUserId = null;
    square.claimedGameTitle = null;
    square.proofUrl = null;
    square.autoVerified = false;
    square.status = "open";
    square.disputeNote = null;
    square.claimedAt = null;
    if (match.status === "completed") {
      match.status = "active";
      match.winnerUserId = null;
      match.winningLine = null;
      match.completedAt = null;
      match.proofsCleanedAt = null;
    }

    addMatchEvent(
      match.id,
      actor.userId,
      actor.displayName,
      "unclaim",
      `${actor.displayName} unclaimed "${square.objectiveTitle}" (${square.gameTitle}).`,
      { squareId: square.id }
    );
  } else if (action === "dispute") {
    if (!square.claimedByUserId || square.claimedByUserId === actor.userId) {
      return NextResponse.json(
        { error: "You can only dispute squares claimed by your rival." },
        { status: 400 }
      );
    }
    square.status = "disputed";
    square.disputeNote =
      disputeNote?.trim() || "Rival requested a closer look at the screenshot proof.";
    addMatchEvent(
      match.id,
      actor.userId,
      actor.displayName,
      "dispute",
      `${actor.displayName} disputed "${square.objectiveTitle}": ${square.disputeNote}`,
      { squareId: square.id }
    );
  } else if (action === "resolve") {
    if (square.status !== "disputed") {
      return NextResponse.json(
        { error: "Square is not currently disputed." },
        { status: 400 }
      );
    }
    square.status = "claimed";
    square.disputeNote = null;
    addMatchEvent(
      match.id,
      actor.userId,
      actor.displayName,
      "resolve",
      `${actor.displayName} resolved the dispute on "${square.objectiveTitle}".`,
      { squareId: square.id }
    );
  }

  // Re-evaluate scores and Bingo win conditions
  const matchSquares = db.boardSquares.filter((s) => s.matchId === match.id);
  const evalResult = evaluateMatchBoard({
    squares: matchSquares,
    gridSize: match.gridSize,
    ruleset: match.ruleset,
    playerIds: players.map((p) => p.userId),
  });

  for (const p of players) {
    p.score = evalResult.scores[p.userId] ?? 0;
  }

  if (evalResult.winnerUserId && match.status === "active") {
    match.status = "completed";
    match.winnerUserId = evalResult.winnerUserId;
    match.winningLine = evalResult.winningLine;
    match.completedAt = new Date().toISOString();
    match.proofsCleanedAt = null;
    const winner = players.find((p) => p.userId === evalResult.winnerUserId);
    const reasonText =
      evalResult.reason === "bingo_line"
        ? "by completing a BINGO line!"
        : evalResult.reason === "majority"
        ? "by locking out a majority of the board!"
        : "with the highest score!";

    addMatchEvent(
      match.id,
      winner?.userId ?? null,
      winner?.displayName ?? null,
      "complete",
      `🏆 ${winner?.displayName ?? "Player"} WINS ${reasonText}`
    );

    void sendDiscordWebhook({
      webhookUrl: match.discordWebhookUrl,
      title: `🏆 ${winner?.displayName ?? "Winner"} won BingOut!`,
      description: `Won ${reasonText}\nFinal Score: ${players
        .map((p) => `${p.displayName}: ${p.score}`)
        .join(" | ")}`,
      color: 0xeab308,
    });
  } else if (action === "claim" && evalResult.threats.length > 0) {
    const actorThreat = evalResult.threats.find((t) => t.userId === actor.userId);
    if (actorThreat) {
      void sendDiscordWebhook({
        webhookUrl: match.discordWebhookUrl,
        title: `⚠️ Bingo Alert!`,
        description: `${actor.displayName} is **1 square away** from a Bingo line!`,
        color: 0xf59e0b,
      });
    }
  }

  saveDb();
  broadcastMatchUpdate(match.id, `square_${action}`);
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
