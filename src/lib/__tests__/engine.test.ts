import { describe, expect, it } from "vitest";
import { parseEpicLibraryImport } from "../epic";
import { evaluateMatchBoard } from "../bingo-rules";
import { generateBingoBoard } from "../board-generator";
import {
  parseSteamGamesHtml,
  parseSteamGamesXml,
  parseSteamProfileInput,
} from "../steam";
import { hashPassword, verifyPassword } from "../auth";
import { detectImageFormatFromBytes } from "../proof-storage";
import { buildMatchReplayTimeline, formatElapsed } from "../replay-commentary";
import { cleanupExpiredCompletedMatchProofs, getDb } from "../store";
import {
  buildPlaylistRngRoll,
  buildSingleGameRngRoll,
} from "../rng-selection";
import { buildSeedCanonicalGames } from "../../data/catalog";
import type { BoardSquare, Match, MatchPlayer } from "../../types";

describe("Epic Library Importer", () => {
  it("parses Playnite JSON exports and filters to Epic/untagged entries", () => {
    const sample = JSON.stringify([
      { Name: "Rocket League", Source: { Name: "Epic" }, Playtime: 7200, IsInstalled: true },
      { Name: "Borderlands 3", Source: "Epic", Playtime: 3600, IsInstalled: false },
      { Name: "Half-Life 2", Source: "Steam", Playtime: 1200, IsInstalled: true },
    ]);
    const parsed = parseEpicLibraryImport(sample);
    expect(parsed.map((p) => p.title)).toEqual(["Rocket League", "Borderlands 3"]);
    expect(parsed[0].playtimeMins).toBe(120);
    expect(parsed[0].isReadyInstalled).toBe(true);
  });

  it("parses Heroic/Legendary installed.json map", () => {
    const sample = JSON.stringify({
      Sugar: { app_name: "Sugar", title: "Rocket League", install_path: "/games/rl" },
      Catnip: { app_name: "Catnip", title: "Borderlands 3" },
    });
    const parsed = parseEpicLibraryImport(sample);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].isReadyInstalled).toBe(true);
  });

  it("parses newline / CSV lists cleanly", () => {
    const parsed = parseEpicLibraryImport("Title,Store\nFortnite,Epic\nFall Guys,Epic\nFortnite,Epic");
    expect(parsed.map((p) => p.title)).toEqual(["Fortnite", "Fall Guys"]);
  });
});

describe("Bingo Rules Engine", () => {
  const makeSquare = (
    idx: number,
    claimedByUserId: string | null,
    status: BoardSquare["status"] = claimedByUserId ? "claimed" : "open"
  ): BoardSquare => ({
    id: `sq-${idx}`,
    matchId: "m1",
    rowIndex: Math.floor(idx / 3),
    colIndex: idx % 3,
    canonicalGameId: "game-1",
    isAnyGame: false,
    gameTitle: "Test Game",
    gameCoverUrl: null,
    steamAppId: null,
    objectiveTitle: `Obj ${idx}`,
    objectiveDescription: "Desc",
    proofHint: "Hint",
    category: "combat",
    objectiveSource: "curated",
    isDeterministic: false,
    externalAchievementId: null,
    difficulty: 1,
    claimedByUserId,
    claimedGameTitle: null,
    autoVerified: false,
    proofUrl: claimedByUserId ? "/api/proofs/test.webp" : null,
    status,
    disputeNote: null,
    claimedAt: null,
  });

  it("detects diagonal Bingo line win in Lockout mode", () => {
    const squares = Array.from({ length: 9 }, (_, i) =>
      makeSquare(i, i === 0 || i === 4 || i === 8 ? "p1" : null)
    );
    const result = evaluateMatchBoard({
      squares,
      gridSize: 3,
      ruleset: "lockout",
      playerIds: ["p1", "p2"],
    });
    expect(result.winnerUserId).toBe("p1");
    expect(result.reason).toBe("bingo_line");
    expect(result.winningLine).toEqual([0, 4, 8]);
  });

  it("detects majority Lockout win (5/9) even without a Bingo line", () => {
    // 0, 1, 5, 6, 7 has no 3-in-a-row on a 3x3 grid
    const p1Idx = new Set([0, 1, 5, 6, 7]);
    const squares = Array.from({ length: 9 }, (_, i) =>
      makeSquare(i, p1Idx.has(i) ? "p1" : i === 2 ? "p2" : null)
    );
    const result = evaluateMatchBoard({
      squares,
      gridSize: 3,
      ruleset: "lockout",
      playerIds: ["p1", "p2"],
    });
    expect(result.winnerUserId).toBe("p1");
    expect(result.reason).toBe("majority");
  });

  it("excludes disputed squares from winning lines", () => {
    const squares = Array.from({ length: 9 }, (_, i) =>
      makeSquare(
        i,
        i < 3 ? "p1" : null,
        i === 2 ? "disputed" : i < 2 ? "claimed" : "open"
      )
    );
    const result = evaluateMatchBoard({
      squares,
      gridSize: 3,
      ruleset: "lockout",
      playerIds: ["p1", "p2"],
    });
    expect(result.winnerUserId).toBeNull();
  });
});

describe("Board Generator", () => {
  it("generates balanced 3x3 single-game and 5x5 playlist boards with proof hints", async () => {
    const games = buildSeedCanonicalGames().slice(0, 8);

    const singleBoard = await generateBingoBoard({
      matchId: "m-single",
      candidateGames: games,
      gridSize: 3,
      durationPreset: "1h",
      gameSpread: "single",
      anyGameRatioPct: 0,
      includeAsyncPvp: false,
      playerUserIds: [],
    });
    expect(singleBoard).toHaveLength(9);
    const uniqueSingleGames = new Set(singleBoard.map((s) => s.canonicalGameId));
    expect(uniqueSingleGames.size).toBe(1);
    expect(singleBoard.every((s) => s.proofHint.length > 5)).toBe(true);

    const playlistBoard = await generateBingoBoard({
      matchId: "m-playlist",
      candidateGames: games,
      gridSize: 5,
      durationPreset: "2-3h",
      gameSpread: "playlist",
      anyGameRatioPct: 0,
      includeAsyncPvp: false,
      playerUserIds: [],
    });
    expect(playlistBoard).toHaveLength(25);
    const uniquePlaylistGames = new Set(
      playlistBoard.map((s) => s.canonicalGameId)
    );
    expect(uniquePlaylistGames.size).toBeGreaterThanOrEqual(3);
    expect(uniquePlaylistGames.size).toBeLessThanOrEqual(5);

    // 100% Any-Game board works even with 0 shared games
    const anyGameBoard = await generateBingoBoard({
      matchId: "m-any",
      candidateGames: [],
      gridSize: 3,
      durationPreset: "1h",
      gameSpread: "chaos",
      anyGameRatioPct: 100,
      includeAsyncPvp: false,
      playerUserIds: [],
    });
    expect(anyGameBoard).toHaveLength(9);
    expect(anyGameBoard.every((s) => s.isAnyGame && s.gameTitle === "ANY GAME")).toBe(true);
    // All objectives are concise (~<= 7 words) and directly readable
    expect(
      anyGameBoard.every((s) => s.objectiveTitle.split(/\s+/).length <= 7)
    ).toBe(true);
  });
});

describe("Public Steam Profile Parser & Scraper", () => {
  it("parses Steam profile URLs, vanity names, and SteamID64", () => {
    expect(
      parseSteamProfileInput("https://steamcommunity.com/profiles/76561197960287930/games/")
    ).toEqual({ kind: "steamId64", value: "76561197960287930" });
    expect(
      parseSteamProfileInput("https://steamcommunity.com/id/gaben/")
    ).toEqual({ kind: "vanity", value: "gaben" });
    expect(parseSteamProfileInput("76561198000000001")).toEqual({
      kind: "steamId64",
      value: "76561198000000001",
    });
    expect(parseSteamProfileInput("my_cool_handle")).toEqual({
      kind: "vanity",
      value: "my_cool_handle",
    });
    expect(parseSteamProfileInput("not a valid url with spaces!")).toBeNull();
  });

  it("parses public Steam games XML and filters out non-games", () => {
    const xml = `
      <gamesList>
        <games>
          <game>
            <appID>620</appID>
            <name><![CDATA[Portal 2]]></name>
            <hoursOnRecord>12.5</hoursOnRecord>
            <hoursLast2Weeks>1.5</hoursLast2Weeks>
          </game>
          <game>
            <appID>323180</appID>
            <name><![CDATA[Portal 2 Soundtrack]]></name>
            <hoursOnRecord>0</hoursOnRecord>
          </game>
        </games>
      </gamesList>
    `;
    const games = parseSteamGamesXml(xml);
    expect(games).toHaveLength(1);
    expect(games[0]).toEqual({
      appId: 620,
      name: "Portal 2",
      playtimeMins: 750,
      playtime2WeeksMins: 90,
    });
  });

  it("parses embedded data-profile-gameslist HTML payload", () => {
    const html = `<div data-profile-gameslist="{&quot;rgGames&quot;:[{&quot;appid&quot;:105600,&quot;name&quot;:&quot;Terraria&quot;,&quot;playtime_forever&quot;:420}]}"></div>`;
    const games = parseSteamGamesHtml(html);
    expect(games).toHaveLength(1);
    expect(games[0].name).toBe("Terraria");
    expect(games[0].playtimeMins).toBe(420);
  });
});

describe("Email/Password Auth Hashing", () => {
  it("hashes and verifies passwords with unique random salts", () => {
    const h1 = hashPassword("super-secret-pass");
    const h2 = hashPassword("super-secret-pass");
    expect(h1).not.toBe(h2);
    expect(verifyPassword("super-secret-pass", h1)).toBe(true);
    expect(verifyPassword("wrong-pass", h1)).toBe(false);
  });
});

describe("RNG Case Opening & Mini-Playlist Selection", () => {
  it("picks between single-game votes and triggers ~1-in-4 near-miss stops with adjacent runner-up", () => {
    const sharedIds = buildSeedCanonicalGames()
      .slice(0, 12)
      .map((g) => g.id);
    const p1Vote = sharedIds[0];
    const p2Vote = sharedIds[1];

    // Deterministic RNG forcing a near-miss (rand < 0.25)
    let nearMissRollCount = 0;
    const totalSpins = 400;
    for (let i = 0; i < totalSpins; i++) {
      const roll = buildSingleGameRngRoll({
        p1VoteId: p1Vote,
        p2VoteId: p2Vote,
        sharedGameIds: sharedIds,
      });
      expect(roll.selectedGameIds).toHaveLength(1);
      expect([p1Vote, p2Vote]).toContain(roll.selectedGameIds[0]);

      const slot = roll.slots[0];
      expect(slot.reelGameIds[slot.winningReelIndex]).toBe(slot.winnerGameId);

      if (slot.isNearMiss) {
        nearMissRollCount++;
        expect(Math.abs(slot.stopOffsetFraction)).toBeGreaterThanOrEqual(0.43);
        const adjIdx =
          slot.nearMissDirection === "left"
            ? slot.winningReelIndex - 1
            : slot.winningReelIndex + 1;
        expect(slot.reelGameIds[adjIdx]).toBe(slot.runnerUpGameId);
      } else {
        expect(Math.abs(slot.stopOffsetFraction)).toBeLessThanOrEqual(0.25);
      }
    }

    // 1-in-4 (25%) across 400 trials should comfortably fall between 15% and 35%
    expect(nearMissRollCount).toBeGreaterThan(60);
    expect(nearMissRollCount).toBeLessThan(140);
  });

  it("automatically selects a single game with zero RNG slots when both players agree", () => {
    const sharedIds = buildSeedCanonicalGames()
      .slice(0, 6)
      .map((g) => g.id);
    const roll = buildSingleGameRngRoll({
      p1VoteId: sharedIds[2],
      p2VoteId: sharedIds[2],
      sharedGameIds: sharedIds,
    });
    expect(roll.autoSelectedGameIds).toEqual([sharedIds[2]]);
    expect(roll.selectedGameIds).toEqual([sharedIds[2]]);
    expect(roll.slots).toHaveLength(0);
  });

  it("auto-locks mutually agreed playlist games and spins RNG only for remaining contested slots", () => {
    const sharedIds = buildSeedCanonicalGames()
      .slice(0, 10)
      .map((g) => g.id);
    const p1Votes = sharedIds.slice(0, 5); // 0,1,2,3,4
    const p2Votes = sharedIds.slice(3, 8); // 3,4,5,6,7 (3 & 4 are agreed!)

    const roll = buildPlaylistRngRoll({
      p1VoteIds: p1Votes,
      p2VoteIds: p2Votes,
      sharedGameIds: sharedIds,
      targetCount: 5,
    });

    expect(roll.mode).toBe("playlist");
    expect(roll.autoSelectedGameIds).toEqual([sharedIds[3], sharedIds[4]]);
    expect(roll.selectedGameIds).toHaveLength(5);
    expect(new Set(roll.selectedGameIds).size).toBe(5);
    expect(roll.selectedGameIds).toContain(sharedIds[3]);
    expect(roll.selectedGameIds).toContain(sharedIds[4]);
    // Only 3 contested slots should spin!
    expect(roll.slots).toHaveLength(3);
    for (const slot of roll.slots) {
      expect(slot.reelGameIds[slot.winningReelIndex]).toBe(slot.winnerGameId);
    }
  });
});

describe("Proof Upload Magic-Byte Validation", () => {
  it("accepts genuine PNG, JPEG, and WebP headers and rejects GIF/SVG/text", () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    const webp = Buffer.from("RIFF\x24\x00\x00\x00WEBP", "latin1");
    const gif = Buffer.from("GIF89a000000", "ascii");
    const svg = Buffer.from("<svg xmlns='x'>", "ascii");

    expect(detectImageFormatFromBytes(png)).toBe("png");
    expect(detectImageFormatFromBytes(jpg)).toBe("jpg");
    expect(detectImageFormatFromBytes(webp)).toBe("webp");
    expect(detectImageFormatFromBytes(gif)).toBeNull();
    expect(detectImageFormatFromBytes(svg)).toBeNull();
  });
});

describe("Post-Match Replay Timeline & Triggered Commentary", () => {
  it("orders claims chronologically by timestamp and fires speedrun, clapback, and winning commentary triggers", () => {
    const start = new Date("2026-12-16T22:00:00.000Z").getTime();
    const match: Match = {
      id: "m-replay",
      inviteCode: "REPLAY",
      hostUserId: "p1",
      status: "completed",
      durationPreset: "1h",
      durationSeconds: 3600,
      ruleset: "lockout",
      gameSpread: "playlist",
      gridSize: 3,
      vetoesPerPlayer: 2,
      proofMode: "screenshot",
      anyGameRatioPct: 25,
      includeAsyncPvp: false,
      gameVotesByUser: {},
      rngRoll: null,
      discordWebhookUrl: null,
      winnerUserId: "p1",
      winningLine: [0, 1, 2],
      startedAt: new Date(start).toISOString(),
      endsAt: new Date(start + 3600_000).toISOString(),
      completedAt: new Date(start + 180_000).toISOString(),
      proofsCleanedAt: null,
      createdAt: new Date(start).toISOString(),
    };
    const players: MatchPlayer[] = [
      { matchId: "m-replay", userId: "p1", displayName: "Alex", avatarUrl: null, color: "blue", vetoesRemaining: 2, isReady: true, score: 2 },
      { matchId: "m-replay", userId: "p2", displayName: "Sam", avatarUrl: null, color: "coral", vetoesRemaining: 2, isReady: true, score: 1 },
    ];
    const mkSq = (id: string, col: number, who: string, offsetSec: number, title: string): BoardSquare => ({
      id,
      matchId: "m-replay",
      rowIndex: 0,
      colIndex: col,
      canonicalGameId: "g1",
      isAnyGame: false,
      gameTitle: "HELLDIVERS 2",
      gameCoverUrl: null,
      steamAppId: null,
      objectiveTitle: title,
      objectiveDescription: title,
      proofHint: "hint",
      category: "chaos",
      objectiveSource: "curated",
      isDeterministic: false,
      externalAchievementId: null,
      difficulty: 1,
      claimedByUserId: who,
      claimedGameTitle: null,
      autoVerified: false,
      proofUrl: "/api/proofs/a.webp",
      status: "claimed",
      disputeNote: null,
      claimedAt: new Date(start + offsetSec * 1000).toISOString(),
    });

    // Intentionally pass out of order to verify chronological sorting
    const squares = [
      mkSq("s3", 2, "p1", 180, "Kill ally with a Stratagem"),
      mkSq("s1", 0, "p1", 45, "Open a treasure chest"),
      mkSq("s2", 1, "p2", 65, "Die to fall damage"),
    ];

    const timeline = buildMatchReplayTimeline({ match, players, squares });
    expect(timeline.map((t) => t.square.id)).toEqual(["s1", "s2", "s3"]);
    expect(timeline[0].elapsedLabel).toBe("+00:45");
    expect(timeline[0].triggerBadge).toContain("SPEEDRUN OPENER");
    expect(timeline[1].deltaSeconds).toBe(20);
    expect(timeline[1].triggerBadge).toContain("20s CLAPBACK");
    expect(timeline[2].isWinningClaim).toBe(true);
    expect(timeline[2].triggerBadge).toContain("NAIL-BITER");
    expect(formatElapsed(3665)).toBe("+1:01:05");
  });

  it("cleans up proof URLs 1 hour after match completion while keeping fresh finished matches intact", async () => {
    const db = getDb();
    const now = Date.now();
    const oldMatchId = "test-cleanup-old";
    const freshMatchId = "test-cleanup-fresh";

    const mkMatch = (id: string, completedAgoMins: number): Match => ({
      id,
      inviteCode: id.slice(-6).toUpperCase(),
      hostUserId: "demo-player-alex",
      status: "completed",
      durationPreset: "1h",
      durationSeconds: 3600,
      ruleset: "lockout",
      gameSpread: "single",
      gridSize: 3,
      vetoesPerPlayer: 1,
      proofMode: "screenshot",
      anyGameRatioPct: 0,
      includeAsyncPvp: false,
      gameVotesByUser: {},
      rngRoll: null,
      discordWebhookUrl: null,
      winnerUserId: "demo-player-alex",
      winningLine: [0, 1, 2],
      startedAt: new Date(now - (completedAgoMins + 20) * 60_000).toISOString(),
      endsAt: new Date(now).toISOString(),
      completedAt: new Date(now - completedAgoMins * 60_000).toISOString(),
      proofsCleanedAt: null,
      createdAt: new Date(now - (completedAgoMins + 25) * 60_000).toISOString(),
    });

    const mkSq = (matchId: string, proofUrl: string): BoardSquare => ({
      id: `sq-${matchId}`,
      matchId,
      rowIndex: 0,
      colIndex: 0,
      canonicalGameId: "g1",
      isAnyGame: false,
      gameTitle: "Terraria",
      gameCoverUrl: null,
      steamAppId: null,
      objectiveTitle: "Open a chest",
      objectiveDescription: "Open a chest",
      proofHint: "hint",
      category: "loot",
      objectiveSource: "curated",
      isDeterministic: false,
      externalAchievementId: null,
      difficulty: 1,
      claimedByUserId: "demo-player-alex",
      claimedGameTitle: null,
      autoVerified: false,
      proofUrl,
      status: "claimed",
      disputeNote: null,
      claimedAt: new Date(now - 65 * 60_000).toISOString(),
    });

    db.matches.push(mkMatch(oldMatchId, 65), mkMatch(freshMatchId, 20));
    db.boardSquares.push(
      mkSq(oldMatchId, "/api/proofs/old_test.webp"),
      mkSq(freshMatchId, "/api/proofs/fresh_test.webp")
    );

    const cleaned = await cleanupExpiredCompletedMatchProofs(60);
    expect(cleaned).toBeGreaterThanOrEqual(1);

    const oldSq = db.boardSquares.find((s) => s.matchId === oldMatchId);
    const freshSq = db.boardSquares.find((s) => s.matchId === freshMatchId);
    const oldMatch = db.matches.find((m) => m.id === oldMatchId);

    expect(oldSq?.proofUrl).toBeNull();
    expect(oldMatch?.proofsCleanedAt).not.toBeNull();
    expect(freshSq?.proofUrl).toBe("/api/proofs/fresh_test.webp");

    // Clean up test fixtures from in-memory store
    db.matches = db.matches.filter((m) => m.id !== oldMatchId && m.id !== freshMatchId);
    db.boardSquares = db.boardSquares.filter((s) => s.matchId !== oldMatchId && s.matchId !== freshMatchId);
  });
});
