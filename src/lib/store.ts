import fs from "fs";
import path from "path";
import crypto from "crypto";
import type {
  BoardSquare,
  CanonicalGame,
  DurationPreset,
  EnrichedUserGame,
  GameObjective,
  GameSource,
  GameSpread,
  LinkedAccount,
  Match,
  MatchDetailPayload,
  MatchEvent,
  MatchEventType,
  MatchPlayer,
  ProofMode,
  Provider,
  RivalConfirmableGame,
  Ruleset,
  SharedGame,
  User,
  UserGame,
} from "@/types";
import { buildSeedCanonicalGames, normalizeGameTitle } from "@/data/catalog";
import {
  DEFAULT_POST_MATCH_TTL_MINS,
  deleteProofFilesForMatch,
} from "@/lib/proof-storage";

interface DatabaseState {
  users: User[];
  linkedAccounts: LinkedAccount[];
  canonicalGames: CanonicalGame[];
  userGames: UserGame[];
  gameObjectives: GameObjective[];
  matches: Match[];
  matchPlayers: MatchPlayer[];
  boardSquares: BoardSquare[];
  matchEvents: MatchEvent[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DB_FILE = path.join(DATA_DIR, "db.json");

const globalForStore = globalThis as unknown as {
  __scDbState?: DatabaseState;
};

function createInitialState(): DatabaseState {
  const canonicalGames = buildSeedCanonicalGames();
  const now = new Date().toISOString();

  // Seed two ready-to-test demo personas with realistic cross-store Steam + Epic overlap
  const demoUserA: User = {
    id: "demo-player-alex",
    displayName: "Alex (Demo)",
    avatarUrl: "https://api.dicebear.com/9.x/thumbs/svg?seed=AlexGaming",
    createdAt: now,
  };
  const demoUserB: User = {
    id: "demo-player-sam",
    displayName: "Sam (Demo)",
    avatarUrl: "https://api.dicebear.com/9.x/thumbs/svg?seed=SamRival",
    createdAt: now,
  };

  const linkedAccounts: LinkedAccount[] = [
    {
      id: "link-alex-steam",
      userId: demoUserA.id,
      provider: "steam",
      providerAccountId: "76561198000000001",
      displayName: "Alex_Steam",
      avatarUrl: demoUserA.avatarUrl,
      lastSyncedAt: now,
    },
    {
      id: "link-alex-epic",
      userId: demoUserA.id,
      provider: "epic",
      providerAccountId: "epic-alex-001",
      displayName: "AlexEpic",
      avatarUrl: demoUserA.avatarUrl,
      lastSyncedAt: now,
    },
    {
      id: "link-sam-steam",
      userId: demoUserB.id,
      provider: "steam",
      providerAccountId: "76561198000000002",
      displayName: "Sam_Steam",
      avatarUrl: demoUserB.avatarUrl,
      lastSyncedAt: now,
    },
    {
      id: "link-sam-epic",
      userId: demoUserB.id,
      provider: "epic",
      providerAccountId: "epic-sam-002",
      displayName: "SamEpic",
      avatarUrl: demoUserB.avatarUrl,
      lastSyncedAt: now,
    },
  ];

  // Alex owns a mix of Steam & Epic games; Sam owns overlapping games (including cross-store!)
  const alexLibrary: Array<{ id: string; source: GameSource; mins: number; ready: boolean }> = [
    { id: "game-rocket-league", source: "steam", mins: 14200, ready: true },
    { id: "game-helldivers-2", source: "steam", mins: 4800, ready: true },
    { id: "game-terraria", source: "steam", mins: 9100, ready: true },
    { id: "game-risk-of-rain-2", source: "steam", mins: 5400, ready: true },
    { id: "game-portal-2", source: "steam", mins: 1100, ready: true },
    { id: "game-deep-rock-galactic", source: "steam", mins: 6300, ready: true },
    { id: "game-hades", source: "steam", mins: 3900, ready: true },
    { id: "game-stardew-valley", source: "steam", mins: 4200, ready: false },
    { id: "game-dead-by-daylight", source: "epic_import", mins: 1800, ready: true },
    { id: "game-borderlands-3", source: "steam", mins: 2600, ready: true },
    { id: "game-left-4-dead-2", source: "steam", mins: 3100, ready: true },
    { id: "game-lethal-company", source: "steam", mins: 2100, ready: true },
    { id: "game-vampire-survivors", source: "steam", mins: 2400, ready: true },
    { id: "game-overcooked-2", source: "epic_import", mins: 950, ready: true },
    { id: "game-fall-guys", source: "epic_manual", mins: 1200, ready: true },
    { id: "game-fortnite", source: "epic_manual", mins: 3400, ready: true },
    { id: "game-among-us", source: "epic_import", mins: 850, ready: true },
    { id: "game-chivalry-2", source: "epic_import", mins: 1300, ready: false },
    { id: "game-celeste", source: "steam", mins: 700, ready: true },
    { id: "game-slay-the-spire", source: "steam", mins: 5100, ready: true },
  ];

  const samLibrary: Array<{ id: string; source: GameSource; mins: number; ready: boolean }> = [
    { id: "game-rocket-league", source: "epic_manual", mins: 11300, ready: true }, // Cross-store!
    { id: "game-helldivers-2", source: "steam", mins: 5200, ready: true },
    { id: "game-terraria", source: "steam", mins: 7800, ready: true },
    { id: "game-risk-of-rain-2", source: "epic_import", mins: 4100, ready: true }, // Cross-store!
    { id: "game-portal-2", source: "steam", mins: 890, ready: true },
    { id: "game-deep-rock-galactic", source: "steam", mins: 4900, ready: true },
    { id: "game-hades", source: "epic_import", mins: 2800, ready: true }, // Cross-store!
    { id: "game-dead-by-daylight", source: "steam", mins: 3500, ready: true }, // Cross-store!
    { id: "game-borderlands-3", source: "epic_import", mins: 1900, ready: true }, // Cross-store!
    { id: "game-left-4-dead-2", source: "steam", mins: 4500, ready: true },
    { id: "game-lethal-company", source: "steam", mins: 1950, ready: true },
    { id: "game-vampire-survivors", source: "epic_manual", mins: 1600, ready: true }, // Cross-store!
    { id: "game-overcooked-2", source: "steam", mins: 1200, ready: true }, // Cross-store!
    { id: "game-fall-guys", source: "epic_manual", mins: 900, ready: true },
    { id: "game-fortnite", source: "epic_manual", mins: 4100, ready: true },
    { id: "game-among-us", source: "steam", mins: 1400, ready: true }, // Cross-store!
    { id: "game-celeste", source: "epic_import", mins: 600, ready: true }, // Cross-store!
    { id: "game-slay-the-spire", source: "steam", mins: 3300, ready: false },
    { id: "game-apex-legends", source: "steam", mins: 8200, ready: true },
  ];

  const userGames: UserGame[] = [
    ...alexLibrary.map((g) => ({
      userId: demoUserA.id,
      canonicalGameId: g.id,
      source: g.source,
      playtimeMins: g.mins,
      isReadyInstalled: g.ready,
      unlockedAchievements: [],
      syncedAt: now,
    })),
    ...samLibrary.map((g) => ({
      userId: demoUserB.id,
      canonicalGameId: g.id,
      source: g.source,
      playtimeMins: g.mins,
      isReadyInstalled: g.ready,
      unlockedAchievements: [],
      syncedAt: now,
    })),
  ];

  return {
    users: [demoUserA, demoUserB],
    linkedAccounts,
    canonicalGames,
    userGames,
    gameObjectives: [],
    matches: [],
    matchPlayers: [],
    boardSquares: [],
    matchEvents: [],
  };
}

function loadState(): DatabaseState {
  if (globalForStore.__scDbState) {
    return globalForStore.__scDbState;
  }
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw) as DatabaseState;
      // Ensure any newly added seed catalog games exist
      const seedGames = buildSeedCanonicalGames();
      const existingIds = new Set(parsed.canonicalGames.map((g) => g.id));
      for (const sg of seedGames) {
        if (!existingIds.has(sg.id)) {
          parsed.canonicalGames.push(sg);
        }
      }
      globalForStore.__scDbState = parsed;
      return parsed;
    }
  } catch (err) {
    console.warn("[store] Failed reading .data/db.json, recreating:", err);
  }

  const initial = createInitialState();
  globalForStore.__scDbState = initial;
  persistState(initial);
  return initial;
}

function persistState(state: DatabaseState): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2));
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error("[store] Failed to persist state:", err);
  }
}

export function getDb(): DatabaseState {
  return loadState();
}

export function saveDb(): void {
  persistState(loadState());
}

export function getUserById(userId: string): User | null {
  return getDb().users.find((u) => u.id === userId) ?? null;
}

export function getUserByEmail(email: string): User | null {
  const normalized = email.trim().toLowerCase();
  return (
    getDb().users.find((u) => u.email?.toLowerCase() === normalized) ?? null
  );
}

export function createEmailUser(params: {
  email: string;
  displayName: string;
  passwordHash: string;
}): User {
  const db = getDb();
  const normalizedEmail = params.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const user: User = {
    id: crypto.randomUUID(),
    email: normalizedEmail,
    passwordHash: params.passwordHash,
    displayName: params.displayName.trim(),
    avatarUrl: `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(
      params.displayName.trim()
    )}`,
    createdAt: now,
  };
  db.users.push(user);
  saveDb();
  return user;
}

export function upsertUserByEmailProvider(params: {
  provider: "google" | "firebase";
  providerAccountId: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
}): User {
  const db = getDb();
  const normalizedEmail = params.email.trim().toLowerCase();
  const now = new Date().toISOString();

  // Check existing linked account OR existing email user
  const existingLink = db.linkedAccounts.find(
    (l) =>
      l.provider === params.provider &&
      l.providerAccountId === params.providerAccountId
  );
  let user =
    (existingLink
      ? db.users.find((u) => u.id === existingLink.userId)
      : undefined) ??
    db.users.find((u) => u.email?.toLowerCase() === normalizedEmail);

  if (!user) {
    user = {
      id: crypto.randomUUID(),
      email: normalizedEmail,
      passwordHash: null,
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl ??
        `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(
          params.displayName
        )}`,
      createdAt: now,
    };
    db.users.push(user);
  } else {
    if (!user.email) user.email = normalizedEmail;
    if (params.avatarUrl && !user.avatarUrl) user.avatarUrl = params.avatarUrl;
  }

  if (!existingLink) {
    db.linkedAccounts.push({
      id: crypto.randomUUID(),
      userId: user.id,
      provider: params.provider,
      providerAccountId: params.providerAccountId,
      displayName: params.displayName,
      avatarUrl: params.avatarUrl ?? user.avatarUrl,
      lastSyncedAt: now,
    });
  }

  saveDb();
  return user;
}

export function linkSteamProfileToUser(params: {
  userId: string;
  steamId: string;
  displayName: string;
  avatarUrl?: string | null;
}): LinkedAccount {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db.linkedAccounts.find(
    (l) => l.userId === params.userId && l.provider === "steam"
  );
  if (existing) {
    existing.providerAccountId = params.steamId;
    existing.displayName = params.displayName;
    if (params.avatarUrl) existing.avatarUrl = params.avatarUrl;
    existing.lastSyncedAt = now;
    saveDb();
    return existing;
  }

  const created: LinkedAccount = {
    id: crypto.randomUUID(),
    userId: params.userId,
    provider: "steam",
    providerAccountId: params.steamId,
    displayName: params.displayName,
    avatarUrl: params.avatarUrl ?? null,
    lastSyncedAt: now,
  };
  db.linkedAccounts.push(created);
  saveDb();
  return created;
}

export function getLinkedAccounts(userId: string): LinkedAccount[] {
  return getDb().linkedAccounts.filter((l) => l.userId === userId);
}

export function upsertUserByProvider(params: {
  provider: Provider;
  providerAccountId: string;
  displayName: string;
  avatarUrl?: string | null;
  linkToExistingUserId?: string | null;
}): { user: User; account: LinkedAccount } {
  const db = getDb();
  const now = new Date().toISOString();

  // Check if this provider account is already linked
  const existingLink = db.linkedAccounts.find(
    (l) =>
      l.provider === params.provider &&
      l.providerAccountId === params.providerAccountId
  );

  if (existingLink) {
    existingLink.displayName = params.displayName;
    if (params.avatarUrl) existingLink.avatarUrl = params.avatarUrl;
    const user = db.users.find((u) => u.id === existingLink.userId);
    if (user) {
      if (params.linkToExistingUserId && params.linkToExistingUserId !== user.id) {
        // Re-link to current signed-in user if requested
        existingLink.userId = params.linkToExistingUserId;
        const target = db.users.find((u) => u.id === params.linkToExistingUserId);
        if (target) {
          saveDb();
          return { user: target, account: existingLink };
        }
      }
      saveDb();
      return { user, account: existingLink };
    }
  }

  let user: User | undefined;
  if (params.linkToExistingUserId) {
    user = db.users.find((u) => u.id === params.linkToExistingUserId);
  }

  if (!user) {
    user = {
      id: crypto.randomUUID(),
      displayName: params.displayName,
      avatarUrl:
        params.avatarUrl ??
        `https://api.dicebear.com/9.x/thumbs/svg?seed=${encodeURIComponent(params.displayName)}`,
      createdAt: now,
    };
    db.users.push(user);
  }

  const account: LinkedAccount = {
    id: crypto.randomUUID(),
    userId: user.id,
    provider: params.provider,
    providerAccountId: params.providerAccountId,
    displayName: params.displayName,
    avatarUrl: params.avatarUrl ?? user.avatarUrl,
    lastSyncedAt: null,
  };
  db.linkedAccounts.push(account);
  saveDb();
  return { user, account };
}

export function findOrCreateCanonicalGame(input: {
  title: string;
  steamAppId?: number | null;
  epicSlug?: string | null;
  igdbId?: number | null;
  summary?: string | null;
  coverUrl?: string | null;
  genres?: string[];
  tags?: string[];
  gameModes?: string[];
  estCompletionMins?: number | null;
}): CanonicalGame {
  const db = getDb();
  const normalized = normalizeGameTitle(input.title);

  let found =
    (input.steamAppId
      ? db.canonicalGames.find((g) => g.steamAppId === input.steamAppId)
      : undefined) ||
    (input.epicSlug
      ? db.canonicalGames.find((g) => g.epicSlug === input.epicSlug)
      : undefined) ||
    db.canonicalGames.find((g) => g.normalizedTitle === normalized);

  const now = new Date().toISOString();
  if (found) {
    if (input.steamAppId && !found.steamAppId) found.steamAppId = input.steamAppId;
    if (input.epicSlug && !found.epicSlug) found.epicSlug = input.epicSlug;
    if (input.igdbId && !found.igdbId) found.igdbId = input.igdbId;
    if (input.summary && !found.summary) found.summary = input.summary;
    if (input.coverUrl && !found.coverUrl) found.coverUrl = input.coverUrl;
    if (input.genres?.length && found.genres.length === 0) found.genres = input.genres;
    if (input.tags?.length && found.tags.length === 0) found.tags = input.tags;
    if (input.gameModes?.length && found.gameModes.length === 0)
      found.gameModes = input.gameModes;
    found.metadataUpdatedAt = now;
    return found;
  }

  const created: CanonicalGame = {
    id: `game-${crypto.randomUUID().slice(0, 12)}`,
    igdbId: input.igdbId ?? null,
    steamAppId: input.steamAppId ?? null,
    epicSlug: input.epicSlug ?? null,
    title: input.title,
    normalizedTitle: normalized,
    summary: input.summary ?? null,
    coverUrl:
      input.coverUrl ??
      (input.steamAppId
        ? `https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/${input.steamAppId}/header.jpg`
        : null),
    genres: input.genres ?? ["Action"],
    tags: input.tags ?? ["action"],
    gameModes: input.gameModes ?? ["singleplayer"],
    estCompletionMins: input.estCompletionMins ?? null,
    steamAchievements: [],
    metadataUpdatedAt: now,
  };
  db.canonicalGames.push(created);
  return created;
}

export function upsertUserGame(params: {
  userId: string;
  canonicalGameId: string;
  source: GameSource;
  platformLabel?: string | null;
  playtimeMins?: number;
  isReadyInstalled?: boolean;
  unlockedAchievements?: string[];
}): UserGame {
  const db = getDb();
  const now = new Date().toISOString();
  const existing = db.userGames.find(
    (ug) =>
      ug.userId === params.userId &&
      ug.canonicalGameId === params.canonicalGameId
  );

  if (existing) {
    if (params.playtimeMins !== undefined) {
      existing.playtimeMins = Math.max(
        existing.playtimeMins,
        params.playtimeMins
      );
    }
    if (params.platformLabel !== undefined) {
      existing.platformLabel = params.platformLabel;
    }
    if (params.isReadyInstalled !== undefined) {
      existing.isReadyInstalled = params.isReadyInstalled;
    }
    if (params.unlockedAchievements) {
      existing.unlockedAchievements = Array.from(
        new Set([...existing.unlockedAchievements, ...params.unlockedAchievements])
      );
    }
    existing.syncedAt = now;
    return existing;
  }

  const created: UserGame = {
    userId: params.userId,
    canonicalGameId: params.canonicalGameId,
    source: params.source,
    platformLabel: params.platformLabel ?? null,
    playtimeMins: params.playtimeMins ?? 0,
    isReadyInstalled: params.isReadyInstalled ?? true,
    unlockedAchievements: params.unlockedAchievements ?? [],
    syncedAt: now,
  };
  db.userGames.push(created);
  return created;
}

export function removeUserGame(userId: string, canonicalGameId: string): boolean {
  const db = getDb();
  const before = db.userGames.length;
  db.userGames = db.userGames.filter(
    (ug) => !(ug.userId === userId && ug.canonicalGameId === canonicalGameId)
  );
  if (db.userGames.length !== before) {
    saveDb();
    return true;
  }
  return false;
}

export function getUserLibrary(userId: string): EnrichedUserGame[] {
  const db = getDb();
  const gameMap = new Map(db.canonicalGames.map((g) => [g.id, g]));
  return db.userGames
    .filter((ug) => ug.userId === userId)
    .map((ug) => {
      const game = gameMap.get(ug.canonicalGameId);
      if (!game) return null;
      return { ...ug, game };
    })
    .filter((item): item is EnrichedUserGame => item !== null)
    .sort((a, b) => {
      if (b.playtimeMins !== a.playtimeMins) {
        return b.playtimeMins - a.playtimeMins;
      }
      return a.game.title.localeCompare(b.game.title);
    });
}

export function computeSharedGames(
  userId1: string,
  userId2: string
): SharedGame[] {
  const db = getDb();
  const gameMap = new Map(db.canonicalGames.map((g) => [g.id, g]));
  const user1Games = new Map(
    db.userGames
      .filter((ug) => ug.userId === userId1)
      .map((ug) => [ug.canonicalGameId, ug])
  );
  const shared: SharedGame[] = [];

  for (const ug2 of db.userGames.filter((ug) => ug.userId === userId2)) {
    const ug1 = user1Games.get(ug2.canonicalGameId);
    if (!ug1) continue;
    const game = gameMap.get(ug2.canonicalGameId);
    if (!game) continue;

    const p1Store =
      ug1.source === "steam"
        ? "steam"
        : ug1.source === "non_steam"
        ? "non_steam"
        : "epic";
    const p2Store =
      ug2.source === "steam"
        ? "steam"
        : ug2.source === "non_steam"
        ? "non_steam"
        : "epic";

    shared.push({
      game,
      player1Source: ug1.source,
      player2Source: ug2.source,
      player1Ready: true,
      player2Ready: true,
      combinedPlaytimeMins: ug1.playtimeMins + ug2.playtimeMins,
      isCrossStore: p1Store !== p2Store,
    });
  }

  return shared.sort((a, b) => {
    if (b.combinedPlaytimeMins !== a.combinedPlaytimeMins) {
      return b.combinedPlaytimeMins - a.combinedPlaytimeMins;
    }
    return a.game.title.localeCompare(b.game.title);
  });
}

export function generateInviteCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export function durationPresetToSeconds(preset: DurationPreset): number {
  switch (preset) {
    case "1h":
      return 60 * 60;
    case "2-3h":
      return 150 * 60; // 2.5 hours default
    case "weekly":
      return 7 * 24 * 60 * 60;
  }
}

export function createMatchRecord(params: {
  hostUser: User;
  durationPreset: DurationPreset;
  ruleset: Ruleset;
  gameSpread: GameSpread;
  gridSize: 3 | 5 | 6;
  vetoesPerPlayer: number;
  proofMode: ProofMode;
  anyGameRatioPct: number;
  includeAsyncPvp: boolean;
  discordWebhookUrl?: string | null;
}): Match {
  const db = getDb();
  const now = new Date().toISOString();
  let inviteCode = generateInviteCode();
  while (db.matches.some((m) => m.inviteCode === inviteCode)) {
    inviteCode = generateInviteCode();
  }

  const match: Match = {
    id: crypto.randomUUID(),
    inviteCode,
    hostUserId: params.hostUser.id,
    status: "lobby",
    durationPreset: params.durationPreset,
    durationSeconds: durationPresetToSeconds(params.durationPreset),
    ruleset: params.ruleset,
    gameSpread: params.gameSpread,
    gridSize: params.gridSize,
    vetoesPerPlayer: params.vetoesPerPlayer,
    proofMode: params.proofMode,
    anyGameRatioPct: params.anyGameRatioPct,
    includeAsyncPvp: params.includeAsyncPvp,
    gameVotesByUser: {},
    rngRoll: null,
    discordWebhookUrl: params.discordWebhookUrl?.trim() || null,
    winnerUserId: null,
    winningLine: null,
    startedAt: null,
    endsAt: null,
    completedAt: null,
    proofsCleanedAt: null,
    createdAt: now,
  };

  db.matches.push(match);
  db.matchPlayers.push({
    matchId: match.id,
    userId: params.hostUser.id,
    displayName: params.hostUser.displayName,
    avatarUrl: params.hostUser.avatarUrl,
    color: "blue",
    vetoesRemaining: params.vetoesPerPlayer,
    isReady: false,
    score: 0,
  });

  addMatchEvent(
    match.id,
    params.hostUser.id,
    params.hostUser.displayName,
    "join",
    `${params.hostUser.displayName} created the match lobby (${inviteCode}).`
  );

  saveDb();
  return match;
}

export function addMatchEvent(
  matchId: string,
  userId: string | null,
  userName: string | null,
  eventType: MatchEventType,
  message: string,
  extra?: { proofUrl?: string | null; squareId?: string | null }
): MatchEvent {
  const db = getDb();
  const event: MatchEvent = {
    id: crypto.randomUUID(),
    matchId,
    userId,
    userName,
    eventType,
    message,
    proofUrl: extra?.proofUrl ?? null,
    squareId: extra?.squareId ?? null,
    createdAt: new Date().toISOString(),
  };
  db.matchEvents.push(event);
  return event;
}

export function getMatchByIdOrCode(idOrCode: string): Match | null {
  const db = getDb();
  const upper = idOrCode.trim().toUpperCase();
  return (
    db.matches.find((m) => m.id === idOrCode) ??
    db.matches.find((m) => m.inviteCode === upper) ??
    null
  );
}

const globalCleanup = globalThis as unknown as {
  __scLastMatchProofSweepAt?: number;
};

/**
 * Cleans up screenshots for any completed match whose `completedAt` is older
 * than `PROOF_POST_MATCH_TTL_MINS` (default: 60 minutes = 1 hour).
 * Preserves match scores, winner, timestamps, and replay commentary forever.
 */
export async function cleanupExpiredCompletedMatchProofs(
  ttlMinutes?: number
): Promise<number> {
  const mins =
    ttlMinutes ??
    Math.max(
      1,
      Number(process.env.PROOF_POST_MATCH_TTL_MINS || DEFAULT_POST_MATCH_TTL_MINS)
    );
  const cutoffMs = Date.now() - mins * 60 * 1000;
  const db = getDb();
  let cleanedMatches = 0;

  for (const m of db.matches) {
    if (m.status !== "completed" || m.proofsCleanedAt) continue;
    const finishedAtStr = m.completedAt ?? m.endsAt ?? m.createdAt;
    const finishedMs = new Date(finishedAtStr).getTime();
    if (!Number.isFinite(finishedMs) || finishedMs > cutoffMs) continue;

    const matchSquares = db.boardSquares.filter((s) => s.matchId === m.id);
    const matchEvents = db.matchEvents.filter((e) => e.matchId === m.id);
    const urls = [
      ...matchSquares.map((s) => s.proofUrl).filter((u): u is string => Boolean(u)),
      ...matchEvents.map((e) => e.proofUrl).filter((u): u is string => Boolean(u)),
    ];

    await deleteProofFilesForMatch(m.id, urls);

    for (const s of matchSquares) s.proofUrl = null;
    for (const e of matchEvents) e.proofUrl = null;
    m.proofsCleanedAt = new Date().toISOString();
    cleanedMatches++;
  }

  if (cleanedMatches > 0) {
    saveDb();
  }
  return cleanedMatches;
}

function triggerThrottledPostMatchProofSweep(): void {
  const now = Date.now();
  if (
    !globalCleanup.__scLastMatchProofSweepAt ||
    now - globalCleanup.__scLastMatchProofSweepAt > 5 * 60 * 1000
  ) {
    globalCleanup.__scLastMatchProofSweepAt = now;
    void cleanupExpiredCompletedMatchProofs();
  }
}

export function buildMatchDetailPayload(
  matchId: string,
  currentUserId: string | null
): MatchDetailPayload | null {
  triggerThrottledPostMatchProofSweep();
  const db = getDb();
  const match = db.matches.find((m) => m.id === matchId);
  if (!match) return null;
  if (!match.gameVotesByUser) {
    match.gameVotesByUser = {};
  }
  if (match.rngRoll === undefined) {
    match.rngRoll = null;
  }
  if (!match.proofMode) {
    match.proofMode = "screenshot";
  }
  if (match.anyGameRatioPct === undefined) {
    match.anyGameRatioPct = 25;
  }
  if (match.completedAt === undefined) {
    match.completedAt = null;
  }
  if (match.proofsCleanedAt === undefined) {
    match.proofsCleanedAt = null;
  }

  const players = db.matchPlayers.filter((p) => p.matchId === match.id);
  const squares = db.boardSquares
    .filter((s) => s.matchId === match.id)
    .map((s) => ({
      ...s,
      isAnyGame: Boolean(s.isAnyGame),
      claimedGameTitle: s.claimedGameTitle ?? null,
    }))
    .sort((a, b) =>
      a.rowIndex !== b.rowIndex
        ? a.rowIndex - b.rowIndex
        : a.colIndex - b.colIndex
    );

  let sharedGames: SharedGame[] = [];
  const rivalNonSteamGames: RivalConfirmableGame[] = [];

  if (players.length >= 2) {
    sharedGames = computeSharedGames(players[0].userId, players[1].userId);

    // Find Non-Steam games owned by rival that currentUserId hasn't confirmed yet
    if (currentUserId) {
      const rival = players.find((p) => p.userId !== currentUserId);
      if (rival) {
        const myOwnedIds = new Set(
          db.userGames
            .filter((ug) => ug.userId === currentUserId)
            .map((ug) => ug.canonicalGameId)
        );
        const gameMap = new Map(db.canonicalGames.map((g) => [g.id, g]));
        for (const ug of db.userGames) {
          if (ug.userId !== rival.userId || ug.source !== "non_steam") continue;
          if (myOwnedIds.has(ug.canonicalGameId)) continue;
          const game = gameMap.get(ug.canonicalGameId);
          if (!game) continue;
          rivalNonSteamGames.push({
            game,
            ownerUserId: rival.userId,
            ownerDisplayName: rival.displayName,
            platformLabel: ug.platformLabel ?? "Non-Steam",
          });
        }
      }
    }
  } else if (players.length === 1) {
    const p1Lib = getUserLibrary(players[0].userId);
    sharedGames = p1Lib.map((ug) => ({
      game: ug.game,
      player1Source: ug.source,
      player2Source: ug.source,
      player1Ready: true,
      player2Ready: false,
      combinedPlaytimeMins: ug.playtimeMins,
      isCrossStore: false,
    }));
  }

  const events = db.matchEvents
    .filter((e) => e.matchId === match.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 80);

  return {
    match,
    players,
    squares,
    sharedGames,
    rivalNonSteamGames,
    events,
    currentUserId,
  };
}

export function getUserMatches(userId: string): Array<{
  match: Match;
  players: MatchPlayer[];
  claimedCount: number;
  totalSquares: number;
}> {
  const db = getDb();
  const joinedIds = new Set(
    db.matchPlayers.filter((p) => p.userId === userId).map((p) => p.matchId)
  );
  return db.matches
    .filter((m) => joinedIds.has(m.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((match) => {
      const players = db.matchPlayers.filter((p) => p.matchId === match.id);
      const squares = db.boardSquares.filter((s) => s.matchId === match.id);
      return {
        match,
        players,
        claimedCount: squares.filter((s) => s.claimedByUserId !== null).length,
        totalSquares: squares.length,
      };
    });
}
