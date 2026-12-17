import crypto from "crypto";
import type {
  BoardSquare,
  CanonicalGame,
  DurationPreset,
  GameObjective,
  GameSpread,
  ObjectiveCategory,
  ObjectiveSource,
} from "@/types";
import {
  ANY_GAME_OBJECTIVES,
  CURATED_BY_GAME_ID,
  PROCEDURAL_TEMPLATES,
} from "@/data/objective-templates";
import { generateAiObjectivesForGame } from "@/lib/ai-generator";
import { fetchSteamGameAchievements, isSteamApiConfigured } from "@/lib/steam";
import { getDb, saveDb } from "@/lib/store";

export interface CandidateObjective {
  game: CanonicalGame;
  title: string;
  description: string;
  proofHint: string;
  category: ObjectiveCategory;
  source: ObjectiveSource;
  isDeterministic: boolean;
  externalAchievementId: string | null;
  difficulty: 1 | 2 | 3;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Balanced difficulty layouts (1 = Easy, 2 = Medium, 3 = Hard) so no row,
 * column, or diagonal is unfairly easy or hard.
 */
function getBalancedDifficultyGrid(gridSize: 3 | 5 | 6): Array<1 | 2 | 3> {
  if (gridSize === 3) {
    // Every row/col/diag sums to 6
    return [2, 1, 3, 3, 2, 1, 1, 3, 2];
  }
  if (gridSize === 5) {
    // Balanced 5x5 pattern: every row/col sums to 9–10
    return [
      1, 2, 3, 2, 1,
      2, 3, 1, 1, 2,
      3, 1, 2, 3, 1,
      2, 1, 3, 2, 2,
      1, 2, 1, 2, 3,
    ];
  }
  // 6x6 balanced pattern
  return [
    1, 2, 3, 1, 2, 3,
    2, 3, 1, 2, 3, 1,
    3, 1, 2, 3, 1, 2,
    1, 3, 2, 1, 3, 2,
    2, 1, 3, 2, 1, 3,
    3, 2, 1, 3, 2, 1,
  ];
}

function getGameSearchTokens(game: CanonicalGame): Set<string> {
  const tokens = new Set<string>();
  for (const s of [...game.genres, ...game.tags, ...game.gameModes]) {
    tokens.add(s.toLowerCase());
  }
  return tokens;
}

function selectActiveGames(
  pool: CanonicalGame[],
  gameSpread: GameSpread,
  totalSquares: number
): CanonicalGame[] {
  if (pool.length === 0) return [];
  const shuffled = shuffle(pool);
  if (gameSpread === "single") {
    return [shuffled[0]];
  }
  if (gameSpread === "playlist") {
    const target = Math.min(pool.length, Math.max(3, Math.min(5, totalSquares)));
    return shuffled.slice(0, target);
  }
  // chaos: up to 1 unique game per square
  return shuffled.slice(0, Math.min(pool.length, totalSquares));
}

function achievementDifficultyForPercent(
  percent: number,
  durationPreset: DurationPreset
): (1 | 2 | 3) | null {
  if (durationPreset === "1h") {
    if (percent >= 65) return 1;
    if (percent >= 35) return 2;
    return null;
  }
  if (durationPreset === "2-3h") {
    if (percent >= 55) return 1;
    if (percent >= 25) return 2;
    if (percent >= 12) return 3;
    return null;
  }
  // weekly
  if (percent >= 45) return 1;
  if (percent >= 18) return 2;
  if (percent >= 3) return 3;
  return null;
}

async function gatherCandidatesForGame(params: {
  game: CanonicalGame;
  durationPreset: DurationPreset;
  allowSyncPvp: boolean;
  neededCount: number;
  excludeAchievementIds: Set<string>;
  includeAchievements: boolean;
  forceFreshAi?: boolean;
}): Promise<{
  deterministic: CandidateObjective[];
  nonDeterministic: CandidateObjective[];
}> {
  const {
    game,
    durationPreset,
    allowSyncPvp,
    neededCount,
    excludeAchievementIds,
    includeAchievements,
    forceFreshAi,
  } = params;

  const deterministic: CandidateObjective[] = [];
  const nonDeterministic: CandidateObjective[] = [];
  const seenTitles = new Set<string>();

  // 1. Deterministic Steam Achievements (if Steam game + allowed)
  if (includeAchievements && game.steamAppId) {
    let achievements = game.steamAchievements ?? [];
    if (achievements.length === 0 && isSteamApiConfigured()) {
      achievements = await fetchSteamGameAchievements(game.steamAppId);
      if (achievements.length > 0) {
        game.steamAchievements = achievements;
        saveDb();
      }
    }
    for (const ach of shuffle(achievements)) {
      if (excludeAchievementIds.has(ach.apiName)) continue;
      const diff = achievementDifficultyForPercent(
        ach.globalPercent,
        durationPreset
      );
      if (!diff) continue;
      if (seenTitles.has(ach.displayName.toLowerCase())) continue;
      seenTitles.add(ach.displayName.toLowerCase());
      deterministic.push({
        game,
        title: ach.displayName,
        description: ach.description,
        proofHint: `Screenshot the in-game moment or notification proving "${ach.displayName}" (${ach.description}).`,
        category: "progression",
        source: "achievement",
        isDeterministic: false,
        externalAchievementId: ach.apiName,
        difficulty: diff,
      });
    }
  }

  // 2. AI-First Objective Generation (primary for non-deterministic squares)
  const aiObjectives: GameObjective[] = await generateAiObjectivesForGame({
    game,
    durationPreset,
    allowSyncPvp,
    count: Math.max(neededCount + 2, 5),
    forceFresh: forceFreshAi,
  });

  for (const obj of shuffle(aiObjectives)) {
    if (seenTitles.has(obj.title.toLowerCase())) continue;
    seenTitles.add(obj.title.toLowerCase());
    nonDeterministic.push({
      game,
      title: obj.title,
      description: obj.description,
      proofHint: obj.proofHint,
      category: obj.category,
      source: "llm",
      isDeterministic: false,
      externalAchievementId: null,
      difficulty: obj.difficulty,
    });
  }

  // 3. Curated Game-Specific Pool
  const curated = CURATED_BY_GAME_ID[game.id] ?? [];
  for (const obj of shuffle(curated)) {
    if (!obj.durationTiers.includes(durationPreset)) continue;
    if (!allowSyncPvp && obj.requiresPvp) continue;
    if (seenTitles.has(obj.title.toLowerCase())) continue;
    seenTitles.add(obj.title.toLowerCase());
    nonDeterministic.push({
      game,
      title: obj.title,
      description: obj.description,
      proofHint: obj.proofHint,
      category: obj.category,
      source: "curated",
      isDeterministic: false,
      externalAchievementId: null,
      difficulty: obj.difficulty,
    });
  }

  // 4. Genre/Tag Procedural Template Fallback (always fills any remaining slots cleanly)
  const gameTokens = getGameSearchTokens(game);
  for (const tpl of shuffle(PROCEDURAL_TEMPLATES)) {
    if (!tpl.durationTiers.includes(durationPreset)) continue;
    if (!allowSyncPvp && tpl.requiresPvp) continue;
    if (durationPreset === "weekly" && !allowSyncPvp && !tpl.isAsyncSafe) continue;
    if (tpl.excludedTags.some((ex) => gameTokens.has(ex.toLowerCase()))) continue;
    if (
      tpl.requiredTags.length > 0 &&
      !tpl.requiredTags.some((req) => gameTokens.has(req.toLowerCase()))
    ) {
      continue;
    }
    if (seenTitles.has(tpl.title.toLowerCase())) continue;
    seenTitles.add(tpl.title.toLowerCase());
    nonDeterministic.push({
      game,
      title: tpl.title,
      description: tpl.description,
      proofHint: tpl.proofHint,
      category: tpl.category,
      source: "template",
      isDeterministic: false,
      externalAchievementId: null,
      difficulty: tpl.difficulty,
    });
  }

  return { deterministic, nonDeterministic };
}

export async function generateBingoBoard(params: {
  matchId: string;
  candidateGames: CanonicalGame[];
  gridSize: 3 | 5 | 6;
  durationPreset: DurationPreset;
  gameSpread: GameSpread;
  anyGameRatioPct?: number;
  includeAsyncPvp: boolean;
  playerUserIds: string[];
}): Promise<BoardSquare[]> {
  const {
    matchId,
    candidateGames,
    gridSize,
    durationPreset,
    gameSpread,
    includeAsyncPvp,
  } = params;

  const totalSquares = gridSize * gridSize;
  const anyPct = Math.max(0, Math.min(100, params.anyGameRatioPct ?? 25));
  const desiredAnyGameCount =
    candidateGames.length === 0
      ? totalSquares
      : Math.round((totalSquares * anyPct) / 100);

  const activeGames = selectActiveGames(candidateGames, gameSpread, totalSquares);
  if (activeGames.length === 0 && desiredAnyGameCount < totalSquares) {
    throw new Error("At least 1 shared game is required to generate a board.");
  }

  const allowSyncPvp = durationPreset !== "weekly" || includeAsyncPvp;
  const perGameTarget =
    activeGames.length > 0
      ? Math.ceil(totalSquares / activeGames.length) + 2
      : 0;
  const gatheredList = await Promise.all(
    activeGames.map((game) =>
      gatherCandidatesForGame({
        game,
        durationPreset,
        allowSyncPvp,
        neededCount: perGameTarget,
        excludeAchievementIds: new Set(),
        includeAchievements: true,
      })
    )
  );

  // Pick which indices become "ANY GAME" (No Game Attached) wildcard squares
  const anyGameIndices = new Set(
    shuffle(Array.from({ length: totalSquares }, (_, i) => i)).slice(
      0,
      desiredAnyGameCount
    )
  );

  const anyGamePool = shuffle(
    ANY_GAME_OBJECTIVES.filter((o) => o.durationTiers.includes(durationPreset))
  );
  const usedAnyTitles = new Set<string>();
  const pickAnyGameObjective = (targetDiff: 1 | 2 | 3) => {
    const unused = anyGamePool.filter(
      (o) => !usedAnyTitles.has(o.title.toLowerCase())
    );
    const list =
      unused.length > 0
        ? unused
        : shuffle(ANY_GAME_OBJECTIVES).filter(
            (o) => !usedAnyTitles.has(o.title.toLowerCase())
          );
    if (list.length === 0) return null;
    list.sort(
      (a, b) =>
        Math.abs(a.difficulty - targetDiff) - Math.abs(b.difficulty - targetDiff)
    );
    const chosen = list[0];
    usedAnyTitles.add(chosen.title.toLowerCase());
    return chosen;
  };

  // Build slot plan for game-attached squares
  const cellGames: Array<CanonicalGame | null> = [];
  for (let i = 0; i < totalSquares; i++) {
    if (activeGames.length === 0) {
      cellGames.push(null);
      continue;
    }
    const row = Math.floor(i / gridSize);
    const col = i % gridSize;
    const idx = (row * 2 + col) % activeGames.length;
    cellGames.push(activeGames[idx]);
  }

  const difficultyTargets = getBalancedDifficultyGrid(gridSize);
  const poolsByGame = new Map(
    activeGames.map((g, i) => [g.id, gatheredList[i]])
  );
  const usedKey = new Set<string>();

  const pickBest = (
    list: CandidateObjective[],
    targetDiff: 1 | 2 | 3
  ): CandidateObjective | null => {
    const unused = list.filter(
      (c) => !usedKey.has(`${c.game.id}::${c.title.toLowerCase()}`)
    );
    if (unused.length === 0) return null;
    unused.sort(
      (a, b) =>
        Math.abs(a.difficulty - targetDiff) - Math.abs(b.difficulty - targetDiff)
    );
    const chosen = unused[0];
    usedKey.add(`${chosen.game.id}::${chosen.title.toLowerCase()}`);
    return chosen;
  };

  const allFallbackPool = gatheredList.flatMap((g) => [
    ...g.nonDeterministic,
    ...g.deterministic,
  ]);
  const squares: BoardSquare[] = [];

  for (let idx = 0; idx < totalSquares; idx++) {
    const row = Math.floor(idx / gridSize);
    const col = idx % gridSize;
    const targetDiff = difficultyTargets[idx];

    if (anyGameIndices.has(idx) || !cellGames[idx]) {
      const anyObj = pickAnyGameObjective(targetDiff) ?? {
        title: `Win a match (#${idx + 1})`,
        description: "Win a match or beat a level in any game (no repeating games).",
        proofHint: "Screenshot the victory screen and enter the game title.",
        difficulty: targetDiff,
      };
      squares.push({
        id: crypto.randomUUID(),
        matchId,
        rowIndex: row,
        colIndex: col,
        canonicalGameId: null,
        isAnyGame: true,
        gameTitle: "ANY GAME",
        gameCoverUrl: null,
        steamAppId: null,
        objectiveTitle: anyObj.title,
        objectiveDescription: anyObj.description,
        proofHint: anyObj.proofHint,
        category: "any_game",
        objectiveSource: "template",
        isDeterministic: false,
        externalAchievementId: null,
        difficulty: anyObj.difficulty,
        claimedByUserId: null,
        claimedGameTitle: null,
        autoVerified: false,
        proofUrl: null,
        status: "open",
        disputeNote: null,
        claimedAt: null,
      });
      continue;
    }

    const game = cellGames[idx]!;
    const pool = poolsByGame.get(game.id)!;

    const chosen =
      pickBest(pool.nonDeterministic, targetDiff) ??
      pickBest(pool.deterministic, targetDiff) ??
      pickBest(allFallbackPool, targetDiff) ?? {
        game,
        title: `Win a round (#${idx + 1})`,
        description: `Complete a notable milestone or victory in ${game.title}.`,
        proofHint: `Screenshot your completion or victory in ${game.title}.`,
        category: "progression",
        source: "template",
        isDeterministic: false,
        externalAchievementId: null,
        difficulty: targetDiff,
      };

    squares.push({
      id: crypto.randomUUID(),
      matchId,
      rowIndex: row,
      colIndex: col,
      canonicalGameId: chosen.game.id,
      isAnyGame: false,
      gameTitle: chosen.game.title,
      gameCoverUrl: chosen.game.coverUrl,
      steamAppId: chosen.game.steamAppId,
      objectiveTitle: chosen.title,
      objectiveDescription: chosen.description,
      proofHint: chosen.proofHint,
      category: chosen.category,
      objectiveSource: chosen.source,
      isDeterministic: false,
      externalAchievementId: chosen.externalAchievementId,
      difficulty: chosen.difficulty,
      claimedByUserId: null,
      claimedGameTitle: null,
      autoVerified: false,
      proofUrl: null,
      status: "open",
      disputeNote: null,
      claimedAt: null,
    });
  }

  return squares;
}

export async function rerollBoardSquare(params: {
  existingSquares: BoardSquare[];
  targetSquare: BoardSquare;
  candidateGames: CanonicalGame[];
  durationPreset: DurationPreset;
  includeAsyncPvp: boolean;
}): Promise<BoardSquare> {
  const {
    existingSquares,
    targetSquare,
    candidateGames,
    durationPreset,
    includeAsyncPvp,
  } = params;

  // If vetoing an ANY GAME square, swap with a fresh ANY GAME challenge
  if (targetSquare.isAnyGame || candidateGames.length === 0) {
    const existingAnyTitles = new Set(
      existingSquares
        .filter((s) => s.isAnyGame)
        .map((s) => s.objectiveTitle.toLowerCase())
    );
    const freshAny = shuffle(ANY_GAME_OBJECTIVES).find(
      (o) => !existingAnyTitles.has(o.title.toLowerCase())
    );
    if (freshAny) {
      return {
        ...targetSquare,
        canonicalGameId: null,
        isAnyGame: true,
        gameTitle: "ANY GAME",
        gameCoverUrl: null,
        steamAppId: null,
        objectiveTitle: freshAny.title,
        objectiveDescription: freshAny.description,
        proofHint: freshAny.proofHint,
        category: "any_game",
        difficulty: freshAny.difficulty,
      };
    }
  }

  const existingKeys = new Set(
    existingSquares.map(
      (s) => `${s.canonicalGameId ?? "ANY"}::${s.objectiveTitle.toLowerCase()}`
    )
  );
  const allowSyncPvp = durationPreset !== "weekly" || includeAsyncPvp;

  const otherGames = candidateGames.filter(
    (g) => g.id !== targetSquare.canonicalGameId
  );
  const chosenGame =
    otherGames.length > 0 ? shuffle(otherGames)[0] : candidateGames[0];

  const pool = await gatherCandidatesForGame({
    game: chosenGame,
    durationPreset,
    allowSyncPvp,
    neededCount: 4,
    excludeAchievementIds: new Set(),
    includeAchievements: true,
    forceFreshAi: false,
  });

  const combined = shuffle([...pool.nonDeterministic, ...pool.deterministic]);
  const fresh = combined.find(
    (c) => !existingKeys.has(`${c.game.id}::${c.title.toLowerCase()}`)
  );

  if (!fresh) {
    return {
      ...targetSquare,
      isAnyGame: false,
      objectiveTitle: `Win a match (${chosenGame.title})`,
      objectiveDescription: `Achieve any standout win, rare drop, or boss kill in ${chosenGame.title}.`,
      proofHint: `Screenshot the victory or loot popup in ${chosenGame.title}.`,
      isDeterministic: false,
      objectiveSource: "template",
      externalAchievementId: null,
    };
  }

  return {
    ...targetSquare,
    canonicalGameId: fresh.game.id,
    isAnyGame: false,
    gameTitle: fresh.game.title,
    gameCoverUrl: fresh.game.coverUrl,
    steamAppId: fresh.game.steamAppId,
    objectiveTitle: fresh.title,
    objectiveDescription: fresh.description,
    proofHint: fresh.proofHint,
    category: fresh.category,
    objectiveSource: fresh.source,
    isDeterministic: false,
    externalAchievementId: fresh.externalAchievementId,
    difficulty: fresh.difficulty,
  };
}
