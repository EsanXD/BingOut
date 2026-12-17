import crypto from "crypto";
import { GoogleGenAI, Type } from "@google/genai";
import type {
  CanonicalGame,
  DurationPreset,
  GameObjective,
  ObjectiveCategory,
} from "@/types";
import { getDb, saveDb } from "@/lib/store";

export function isAiGeneratorConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

const VALID_CATEGORIES = new Set<ObjectiveCategory>([
  "loot",
  "combat",
  "chaos",
  "pvp",
  "coop",
  "progression",
]);

function normalizeCategory(raw: string): ObjectiveCategory {
  const lower = raw.toLowerCase().trim() as ObjectiveCategory;
  return VALID_CATEGORIES.has(lower) ? lower : "action" in VALID_CATEGORIES ? "combat" : "combat";
}

function normalizeDifficulty(raw: number): 1 | 2 | 3 {
  if (raw <= 1) return 1;
  if (raw >= 3) return 3;
  return 2;
}

/**
 * Generates bespoke, screenshot-verifiable objectives for a specific game using Gemini
 * structured JSON output, and caches them in `db.gameObjectives` to avoid repeat spend.
 */
export async function generateAiObjectivesForGame(params: {
  game: CanonicalGame;
  durationPreset: DurationPreset;
  allowSyncPvp: boolean;
  count: number;
  forceFresh?: boolean;
}): Promise<GameObjective[]> {
  const db = getDb();
  const { game, durationPreset, allowSyncPvp, count, forceFresh } = params;

  // 1. Check cached AI objectives first (unless forceFresh requested)
  if (!forceFresh) {
    const cached = db.gameObjectives.filter(
      (o) =>
        o.canonicalGameId === game.id &&
        o.source === "llm" &&
        o.durationTiers.includes(durationPreset) &&
        (allowSyncPvp || !o.requiresPvp) &&
        o.downvotes - o.upvotes < 2
    );
    if (cached.length >= count) {
      return cached;
    }
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return [];
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";

    const durationGuidance =
      durationPreset === "1h"
        ? "Quick 1-hour blitz: objectives must take 5–20 minutes each (fast micro-challenges, early loot, quick fights, funny deaths, single multiplayer rounds)."
        : durationPreset === "2-3h"
        ? "2–3 hour session showdown: mix of quick objectives (10–20m) and mid-session goals (30–60m, bosses, best-of-3 duels, crafting/upgrades)."
        : "Weekly pop-in/pop-out (3–7 days): deeper progression milestones, rare finds, winning full runs, or beating short games. MUST be achievable asynchronously unless PvP is enabled.";

    const pvpRule = allowSyncPvp
      ? "Include 1-2 head-to-head PvP/rival challenges if the game supports multiplayer/PvP."
      : "Do NOT require both players to be online at the same time (set requiresPvp=false, isAsyncSafe=true).";

    const prompt = `You are designing Lockout Bingo challenges for TWO friends racing head-to-head in the video game "${game.title}".

Game metadata:
- Genres: ${game.genres.join(", ") || "Unknown"}
- Tags: ${game.tags.join(", ") || "General"}
- Modes: ${game.gameModes.join(", ") || "Singleplayer"}
- Summary: ${game.summary || "Video game"}

Match pacing: ${durationGuidance}
Multiplayer rule: ${pvpRule}

Generate ${Math.max(count, 6)} distinct, super fun, SPECIFIC objectives tailored to real mechanics in "${game.title}".
Include variety across categories: loot (chests/items), combat (kills/bosses), chaos (funny deaths, friendly fire / kill an ally if supported, silly wildcards), pvp/coop (if supported), and progression.

CRITICAL RULES — READABILITY & PROOF:
1. "title" MUST be 3 to 6 words, plain, literal, and immediately obvious what to do WITHOUT reading a description!
   - GOOD titles: "Open a gold chest", "Kill an ally with C4", "Beat rival in 1v1", "Pet Cerberus", "Die to fall damage"
   - BAD titles (too vague/punny): "Accidental Democracy", "Big Spender", "Not Even Close", "Gravity Wins"
2. Keep "description" to 1 short clarifying sentence.
3. Every objective must produce an unmistakable visual moment on screen (scoreboard, kill feed, opened chest, death message, HUD stat, victory screen) and include a crisp "proofHint".`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            objectives: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  proofHint: { type: Type.STRING },
                  category: {
                    type: Type.STRING,
                    enum: ["loot", "combat", "chaos", "pvp", "coop", "progression"],
                  },
                  difficulty: { type: Type.INTEGER },
                  requiresPvp: { type: Type.BOOLEAN },
                  isAsyncSafe: { type: Type.BOOLEAN },
                },
                required: [
                  "title",
                  "description",
                  "proofHint",
                  "category",
                  "difficulty",
                  "requiresPvp",
                  "isAsyncSafe",
                ],
              },
            },
          },
          required: ["objectives"],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) return [];

    const parsed = JSON.parse(rawText) as {
      objectives?: Array<{
        title: string;
        description: string;
        proofHint: string;
        category: string;
        difficulty: number;
        requiresPvp: boolean;
        isAsyncSafe: boolean;
      }>;
    };

    const now = new Date().toISOString();
    const created: GameObjective[] = [];
    const existingTitles = new Set(
      db.gameObjectives
        .filter((o) => o.canonicalGameId === game.id)
        .map((o) => o.title.toLowerCase())
    );

    for (const item of parsed.objectives ?? []) {
      if (!item.title || !item.description || !item.proofHint) continue;
      if (existingTitles.has(item.title.toLowerCase())) continue;
      existingTitles.add(item.title.toLowerCase());

      const obj: GameObjective = {
        id: crypto.randomUUID(),
        canonicalGameId: game.id,
        source: "llm",
        externalId: null,
        title: item.title.trim().slice(0, 64),
        description: item.description.trim().slice(0, 200),
        proofHint: item.proofHint.trim().slice(0, 180),
        isDeterministic: false, // AI objectives ALWAYS require screenshot proof
        category: normalizeCategory(item.category),
        difficulty: normalizeDifficulty(item.difficulty),
        durationTiers: [durationPreset],
        requiresPvp: Boolean(item.requiresPvp),
        isAsyncSafe: Boolean(item.isAsyncSafe),
        aiModel: model,
        upvotes: 0,
        downvotes: 0,
        createdAt: now,
      };
      db.gameObjectives.push(obj);
      created.push(obj);
    }

    if (created.length > 0) {
      saveDb();
    }

    return db.gameObjectives.filter(
      (o) =>
        o.canonicalGameId === game.id &&
        o.source === "llm" &&
        o.durationTiers.includes(durationPreset) &&
        (allowSyncPvp || !o.requiresPvp)
    );
  } catch (err) {
    console.warn(`[ai-generator] Falling back to templates for ${game.title}:`, err);
    return [];
  }
}
