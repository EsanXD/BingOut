export type Provider = "steam" | "epic" | "google" | "firebase" | "email" | "demo";
export type GameSource =
  | "steam"
  | "epic_import"
  | "epic_manual"
  | "non_steam"
  | "demo";
export type DurationPreset = "1h" | "2-3h" | "weekly";
export type Ruleset = "lockout" | "blackout" | "classic";
export type GameSpread = "single" | "playlist" | "chaos";
export type ProofMode = "screenshot" | "honor";
export type MatchStatus = "lobby" | "rolling" | "veto" | "active" | "paused" | "completed";
export type PlayerColor = "blue" | "coral";
export type ObjectiveCategory =
  | "loot"
  | "combat"
  | "chaos"
  | "pvp"
  | "coop"
  | "progression"
  | "any_game";
export type ObjectiveSource = "llm" | "achievement" | "curated" | "template";
export type SquareStatus = "open" | "claimed" | "disputed";
export type MatchEventType =
  | "join"
  | "vote"
  | "roll"
  | "generate"
  | "veto"
  | "ready"
  | "start"
  | "claim"
  | "unclaim"
  | "dispute"
  | "resolve"
  | "complete";

export interface User {
  id: string;
  email?: string | null;
  passwordHash?: string | null;
  displayName: string;
  avatarUrl: string | null;
  createdAt: string;
}

export type PublicUser = Omit<User, "passwordHash">;

export interface LinkedAccount {
  id: string;
  userId: string;
  provider: Provider;
  providerAccountId: string;
  displayName: string;
  avatarUrl: string | null;
  lastSyncedAt: string | null;
}

export interface SteamAchievementDef {
  apiName: string;
  displayName: string;
  description: string;
  globalPercent: number;
}

export interface CanonicalGame {
  id: string;
  igdbId: number | null;
  steamAppId: number | null;
  epicSlug: string | null;
  title: string;
  normalizedTitle: string;
  summary: string | null;
  coverUrl: string | null;
  genres: string[];
  tags: string[];
  gameModes: string[]; // "singleplayer", "coop", "pvp", "multiplayer"
  estCompletionMins: number | null;
  steamAchievements?: SteamAchievementDef[];
  metadataUpdatedAt: string;
}

export interface UserGame {
  userId: string;
  canonicalGameId: string;
  source: GameSource;
  platformLabel?: string | null; // e.g. "Switch", "Xbox Game Pass", "Battle.net"
  playtimeMins: number;
  isReadyInstalled: boolean;
  unlockedAchievements: string[];
  syncedAt: string;
}

export interface EnrichedUserGame extends UserGame {
  game: CanonicalGame;
}

export interface SharedGame {
  game: CanonicalGame;
  player1Source: GameSource;
  player2Source: GameSource;
  player1Ready: boolean;
  player2Ready: boolean;
  combinedPlaytimeMins: number;
  isCrossStore: boolean;
}

export interface RivalConfirmableGame {
  game: CanonicalGame;
  ownerUserId: string;
  ownerDisplayName: string;
  platformLabel: string | null;
}

export interface GameObjective {
  id: string;
  canonicalGameId: string;
  source: ObjectiveSource;
  externalId: string | null;
  title: string;
  description: string;
  proofHint: string;
  isDeterministic: boolean;
  category: ObjectiveCategory;
  difficulty: 1 | 2 | 3;
  durationTiers: DurationPreset[];
  requiresPvp: boolean;
  isAsyncSafe: boolean;
  aiModel: string | null;
  upvotes: number;
  downvotes: number;
  createdAt: string;
}

export interface RngSpinSlot {
  slotIndex: number;
  winnerGameId: string;
  runnerUpGameId: string | null;
  reelGameIds: string[]; // ordered list of game IDs on the spinning tape
  winningReelIndex: number; // index in reelGameIds where winner sits
  isNearMiss: boolean; // true ~1 in every 4 spins
  nearMissDirection: "left" | "right"; // needle lands on razor edge next to runner-up
  stopOffsetFraction: number; // -0.46..+0.46 of card width relative to card center
  isDoubleVote: boolean; // both players voted for this game
}

export interface RngRollResult {
  id: string;
  mode: "single" | "playlist";
  autoSelectedGameIds: string[]; // unanimously agreed games (skipped RNG!)
  selectedGameIds: string[]; // autoSelected + RNG winners
  slots: RngSpinSlot[]; // only contested slots that need an RNG spin
  rolledAt: string;
}

export interface Match {
  id: string;
  inviteCode: string;
  hostUserId: string;
  status: MatchStatus;
  durationPreset: DurationPreset;
  durationSeconds: number;
  ruleset: Ruleset;
  gameSpread: GameSpread;
  gridSize: 3 | 5 | 6;
  vetoesPerPlayer: number;
  proofMode: ProofMode;
  anyGameRatioPct: number; // 0-100: % of board squares that are "Any Game" (no game attached, no game reuse)
  includeAsyncPvp: boolean;
  gameVotesByUser: Record<string, string[]>; // userId -> voted canonicalGameIds (1 for single, up to 5 for playlist)
  rngRoll: RngRollResult | null;
  discordWebhookUrl: string | null;
  winnerUserId: string | null;
  winningLine: number[] | null; // array of square indices (row * gridSize + col)
  startedAt: string | null;
  endsAt: string | null;
  completedAt: string | null;
  proofsCleanedAt: string | null;
  createdAt: string;
}

export interface MatchPlayer {
  matchId: string;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  color: PlayerColor;
  vetoesRemaining: number;
  isReady: boolean;
  score: number;
}

export interface BoardSquare {
  id: string;
  matchId: string;
  rowIndex: number;
  colIndex: number;
  canonicalGameId: string | null; // null when isAnyGame === true
  isAnyGame: boolean;
  gameTitle: string; // "ANY GAME" when isAnyGame === true
  gameCoverUrl: string | null;
  steamAppId: number | null;
  objectiveTitle: string; // Concise ~5-word readable action shown directly on tile
  objectiveDescription: string;
  proofHint: string;
  category: ObjectiveCategory;
  objectiveSource: ObjectiveSource;
  isDeterministic: boolean;
  externalAchievementId: string | null;
  difficulty: 1 | 2 | 3;
  claimedByUserId: string | null;
  claimedGameTitle: string | null; // For isAnyGame squares: which game the player used (cannot reuse!)
  autoVerified: boolean;
  proofUrl: string | null;
  status: SquareStatus;
  disputeNote: string | null;
  claimedAt: string | null;
}

export interface MatchEvent {
  id: string;
  matchId: string;
  userId: string | null;
  userName: string | null;
  eventType: MatchEventType;
  message: string;
  proofUrl?: string | null;
  squareId?: string | null;
  createdAt: string;
}

export interface MatchDetailPayload {
  match: Match;
  players: MatchPlayer[];
  squares: BoardSquare[];
  sharedGames: SharedGame[];
  rivalNonSteamGames: RivalConfirmableGame[];
  events: MatchEvent[];
  currentUserId: string | null;
}
