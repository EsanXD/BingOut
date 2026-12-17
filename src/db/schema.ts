import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  primaryKey,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").unique(),
  passwordHash: text("password_hash"),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const linkedAccounts = pgTable("linked_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(), // steam | epic | demo
  providerAccountId: text("provider_account_id").notNull(),
  displayName: text("display_name").notNull(),
  avatarUrl: text("avatar_url"),
  lastSyncedAt: timestamp("last_synced_at"),
});

export const canonicalGames = pgTable("canonical_games", {
  id: uuid("id").defaultRandom().primaryKey(),
  igdbId: integer("igdb_id").unique(),
  steamAppId: integer("steam_appid"),
  epicSlug: text("epic_slug"),
  title: text("title").notNull(),
  normalizedTitle: text("normalized_title").notNull(),
  summary: text("summary"),
  coverUrl: text("cover_url"),
  genres: jsonb("genres").$type<string[]>().default([]).notNull(),
  tags: jsonb("tags").$type<string[]>().default([]).notNull(),
  gameModes: jsonb("game_modes").$type<string[]>().default([]).notNull(),
  estCompletionMins: integer("est_completion_mins"),
  metadataUpdatedAt: timestamp("metadata_updated_at").defaultNow().notNull(),
});

export const userGames = pgTable(
  "user_games",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    canonicalGameId: uuid("canonical_game_id")
      .notNull()
      .references(() => canonicalGames.id, { onDelete: "cascade" }),
    source: text("source").notNull(), // steam | epic_import | epic_manual | non_steam | demo
    platformLabel: text("platform_label"),
    playtimeMins: integer("playtime_mins").default(0).notNull(),
    isReadyInstalled: boolean("is_ready_installed").default(false).notNull(),
    unlockedAchievements: jsonb("unlocked_achievements")
      .$type<string[]>()
      .default([])
      .notNull(),
    syncedAt: timestamp("synced_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.canonicalGameId] })]
);

export const gameObjectives = pgTable("game_objectives", {
  id: uuid("id").defaultRandom().primaryKey(),
  canonicalGameId: uuid("canonical_game_id")
    .notNull()
    .references(() => canonicalGames.id, { onDelete: "cascade" }),
  source: text("source").notNull(), // llm | achievement | curated | template
  externalId: text("external_id"),
  title: text("title").notNull(),
  description: text("description").notNull(),
  proofHint: text("proof_hint").notNull(),
  isDeterministic: boolean("is_deterministic").default(false).notNull(),
  category: text("category").notNull(),
  difficulty: integer("difficulty").default(1).notNull(),
  durationTiers: jsonb("duration_tiers").$type<string[]>().default([]).notNull(),
  requiresPvp: boolean("requires_pvp").default(false).notNull(),
  isAsyncSafe: boolean("is_async_safe").default(true).notNull(),
  aiModel: text("ai_model"),
  upvotes: integer("upvotes").default(0).notNull(),
  downvotes: integer("downvotes").default(0).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const matches = pgTable("matches", {
  id: uuid("id").defaultRandom().primaryKey(),
  inviteCode: text("invite_code").notNull().unique(),
  hostUserId: uuid("host_user_id")
    .notNull()
    .references(() => users.id),
  status: text("status").default("lobby").notNull(),
  durationPreset: text("duration_preset").default("1h").notNull(),
  durationSeconds: integer("duration_seconds").default(3600).notNull(),
  ruleset: text("ruleset").default("lockout").notNull(),
  gameSpread: text("game_spread").default("playlist").notNull(),
  gridSize: integer("grid_size").default(3).notNull(),
  vetoesPerPlayer: integer("vetoes_per_player").default(2).notNull(),
  proofMode: text("proof_mode").default("screenshot").notNull(), // screenshot | honor
  anyGameRatioPct: integer("any_game_ratio_pct").default(25).notNull(),
  includeAsyncPvp: boolean("include_async_pvp").default(false).notNull(),
  gameVotesByUser: jsonb("game_votes_by_user")
    .$type<Record<string, string[]>>()
    .default({})
    .notNull(),
  rngRoll: jsonb("rng_roll").$type<Record<string, unknown> | null>(),
  discordWebhookUrl: text("discord_webhook_url"),
  winnerUserId: uuid("winner_user_id"),
  winningLine: jsonb("winning_line").$type<number[] | null>(),
  startedAt: timestamp("started_at"),
  endsAt: timestamp("ends_at"),
  completedAt: timestamp("completed_at"),
  proofsCleanedAt: timestamp("proofs_cleaned_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const matchPlayers = pgTable(
  "match_players",
  {
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    color: text("color").notNull(), // blue | coral
    vetoesRemaining: integer("vetoes_remaining").default(2).notNull(),
    isReady: boolean("is_ready").default(false).notNull(),
    score: integer("score").default(0).notNull(),
  },
  (table) => [primaryKey({ columns: [table.matchId, table.userId] })]
);

export const boardSquares = pgTable("board_squares", {
  id: uuid("id").defaultRandom().primaryKey(),
  matchId: uuid("match_id")
    .notNull()
    .references(() => matches.id, { onDelete: "cascade" }),
  rowIndex: integer("row_index").notNull(),
  colIndex: integer("col_index").notNull(),
  canonicalGameId: uuid("canonical_game_id").references(() => canonicalGames.id),
  isAnyGame: boolean("is_any_game").default(false).notNull(),
  objectiveTitle: text("objective_title").notNull(),
  objectiveDescription: text("objective_description").notNull(),
  proofHint: text("proof_hint").notNull(),
  category: text("category").notNull(),
  objectiveSource: text("objective_source").notNull(),
  isDeterministic: boolean("is_deterministic").default(false).notNull(),
  externalAchievementId: text("external_achievement_id"),
  difficulty: integer("difficulty").default(1).notNull(),
  claimedByUserId: uuid("claimed_by_user_id"),
  claimedGameTitle: text("claimed_game_title"),
  autoVerified: boolean("auto_verified").default(false).notNull(),
  proofUrl: text("proof_url"),
  status: text("status").default("open").notNull(),
  disputeNote: text("dispute_note"),
  claimedAt: timestamp("claimed_at"),
});

export const matchEvents = pgTable("match_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  matchId: uuid("match_id")
    .notNull()
    .references(() => matches.id, { onDelete: "cascade" }),
  userId: uuid("user_id"),
  eventType: text("event_type").notNull(),
  message: text("message").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
