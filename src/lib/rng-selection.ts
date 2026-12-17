import crypto from "crypto";
import type { RngRollResult, RngSpinSlot } from "@/types";

function pickRandom<T>(arr: T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

function buildReelSlot(params: {
  slotIndex: number;
  winnerGameId: string;
  runnerUpGameId: string | null;
  fillerPool: string[];
  isDoubleVote: boolean;
  reelLength: number;
  winningIndex: number;
  rand: () => number;
}): RngSpinSlot {
  const {
    slotIndex,
    winnerGameId,
    runnerUpGameId,
    fillerPool,
    isDoubleVote,
    reelLength,
    winningIndex,
    rand,
  } = params;

  const pool = fillerPool.length > 0 ? fillerPool : [winnerGameId];
  const reel: string[] = [];

  for (let i = 0; i < reelLength; i++) {
    let pick = pickRandom(pool, rand);
    // Avoid boring back-to-back identical filler cards when pool has variety
    if (pool.length > 1 && i > 0 && pick === reel[i - 1]) {
      const alt = pool.filter((id) => id !== reel[i - 1]);
      pick = pickRandom(alt, rand);
    }
    reel.push(pick);
  }

  // Place winner at winningIndex
  reel[winningIndex] = winnerGameId;

  // Exactly 1 in every 4 spins (25%) triggers a razor-edge near hit/miss!
  const isNearMiss = rand() < 0.25;
  const nearMissDirection: "left" | "right" = rand() < 0.5 ? "left" : "right";

  // Pick a visible contrasting runner-up card right next to the winner on near-miss
  const contrastRunnerUp =
    runnerUpGameId && runnerUpGameId !== winnerGameId
      ? runnerUpGameId
      : pool.find((id) => id !== winnerGameId) ?? winnerGameId;

  let stopOffsetFraction: number;
  if (isNearMiss) {
    // Place the runner-up immediately adjacent on the needle's side
    const adjacentIdx =
      nearMissDirection === "left" ? winningIndex - 1 : winningIndex + 1;
    if (adjacentIdx >= 0 && adjacentIdx < reel.length) {
      reel[adjacentIdx] = contrastRunnerUp;
    }
    // Land within 43%–47.5% of card width from center (literally pixels from the seam!)
    const magnitude = 0.43 + rand() * 0.045;
    stopOffsetFraction =
      nearMissDirection === "left" ? -magnitude : magnitude;
  } else {
    // Land cleanly inside the middle 44% of the winning card
    stopOffsetFraction = (rand() - 0.5) * 0.44;
  }

  return {
    slotIndex,
    winnerGameId,
    runnerUpGameId: contrastRunnerUp !== winnerGameId ? contrastRunnerUp : null,
    reelGameIds: reel,
    winningReelIndex: winningIndex,
    isNearMiss,
    nearMissDirection,
    stopOffsetFraction: Number(stopOffsetFraction.toFixed(4)),
    isDoubleVote,
  };
}

export function getUnanimousVoteIds(
  p1VoteIds: string[],
  p2VoteIds: string[]
): string[] {
  const p2Set = new Set(p2VoteIds);
  const seen = new Set<string>();
  const unanimous: string[] = [];
  for (const id of p1VoteIds) {
    if (p2Set.has(id) && !seen.has(id)) {
      seen.add(id);
      unanimous.push(id);
    }
  }
  return unanimous;
}

/**
 * Single-game CS:GO case opening RNG draw between Player 1 and Player 2's chosen games.
 * If both players agree on the exact same game, it is automatically chosen with zero RNG slots!
 */
export function buildSingleGameRngRoll(params: {
  p1VoteId: string;
  p2VoteId: string;
  sharedGameIds: string[];
  randomFn?: () => number;
}): RngRollResult {
  const rand = params.randomFn ?? Math.random;
  const { p1VoteId, p2VoteId, sharedGameIds } = params;

  if (p1VoteId === p2VoteId) {
    return {
      id: crypto.randomUUID(),
      mode: "single",
      autoSelectedGameIds: [p1VoteId],
      selectedGameIds: [p1VoteId],
      slots: [],
      rolledAt: new Date().toISOString(),
    };
  }

  const p1Wins = rand() < 0.5;
  const winnerGameId = p1Wins ? p1VoteId : p2VoteId;
  const runnerUpGameId = p1Wins ? p2VoteId : p1VoteId;

  // Weight the tape heavily with both players' picks mixed with other shared titles for suspense
  const fillerPool = [
    p1VoteId,
    p2VoteId,
    p1VoteId,
    p2VoteId,
    ...sharedGameIds.slice(0, 10),
  ];

  const slot = buildReelSlot({
    slotIndex: 0,
    winnerGameId,
    runnerUpGameId,
    fillerPool,
    isDoubleVote: false,
    reelLength: 52,
    winningIndex: 40,
    rand,
  });

  return {
    id: crypto.randomUUID(),
    mode: "single",
    autoSelectedGameIds: [],
    selectedGameIds: [winnerGameId],
    slots: [slot],
    rolledAt: new Date().toISOString(),
  };
}

/**
 * Mini-Playlist RNG draw:
 * - Any game BOTH players voted for is automatically locked into the lineup!
 * - Remaining seats (up to targetCount=5) are drawn via RNG from contested votes.
 */
export function buildPlaylistRngRoll(params: {
  p1VoteIds: string[];
  p2VoteIds: string[];
  sharedGameIds: string[];
  targetCount?: number;
  randomFn?: () => number;
}): RngRollResult {
  const rand = params.randomFn ?? Math.random;
  const uniqueNominated = Array.from(
    new Set([...params.p1VoteIds, ...params.p2VoteIds])
  );
  const desiredCount = Math.min(
    params.targetCount ?? 5,
    Math.max(1, uniqueNominated.length)
  );

  // 1. Unanimously agreed games are automatically chosen first
  const unanimousAll = getUnanimousVoteIds(params.p1VoteIds, params.p2VoteIds);
  const autoSelectedGameIds = unanimousAll.slice(0, desiredCount);
  const autoSet = new Set(autoSelectedGameIds);

  const selectedGameIds: string[] = [...autoSelectedGameIds];
  const slots: RngSpinSlot[] = [];

  // 2. Spin RNG only for the remaining contested seats
  let remainingContested = uniqueNominated.filter((id) => !autoSet.has(id));
  const remainingNeeded = desiredCount - autoSelectedGameIds.length;

  for (let i = 0; i < remainingNeeded; i++) {
    if (remainingContested.length === 0) break;
    const winnerGameId = pickRandom(remainingContested, rand);
    selectedGameIds.push(winnerGameId);

    const others = remainingContested.filter((id) => id !== winnerGameId);
    const runnerUpGameId =
      others.length > 0
        ? pickRandom(others, rand)
        : params.sharedGameIds.find((id) => id !== winnerGameId) ?? null;

    const fillerPool =
      others.length >= 2
        ? [winnerGameId, ...others, ...uniqueNominated]
        : [...uniqueNominated, ...params.sharedGameIds.slice(0, 8)];

    slots.push(
      buildReelSlot({
        slotIndex: autoSelectedGameIds.length + i,
        winnerGameId,
        runnerUpGameId,
        fillerPool,
        isDoubleVote: false,
        reelLength: 36,
        winningIndex: 27,
        rand,
      })
    );

    remainingContested = others;
  }

  return {
    id: crypto.randomUUID(),
    mode: "playlist",
    autoSelectedGameIds,
    selectedGameIds,
    slots,
    rolledAt: new Date().toISOString(),
  };
}
