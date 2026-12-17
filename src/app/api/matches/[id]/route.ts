import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  buildMatchDetailPayload,
  durationPresetToSeconds,
  getDb,
  getMatchByIdOrCode,
  saveDb,
} from "@/lib/store";

const UpdateMatchSchema = z.object({
  durationPreset: z.enum(["1h", "2-3h", "weekly"]).optional(),
  ruleset: z.enum(["lockout", "blackout", "classic"]).optional(),
  gameSpread: z.enum(["single", "playlist", "chaos"]).optional(),
  gridSize: z.union([z.literal(3), z.literal(5), z.literal(6)]).optional(),
  vetoesPerPlayer: z.number().int().min(0).max(5).optional(),
  proofMode: z.enum(["screenshot", "honor"]).optional(),
  anyGameRatioPct: z.number().int().min(0).max(100).optional(),
  includeAsyncPvp: z.boolean().optional(),
  discordWebhookUrl: z.string().max(300).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const userId = await getSessionUserId();
  const match = getMatchByIdOrCode(id);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }
  const payload = buildMatchDetailPayload(match.id, userId);
  return NextResponse.json(payload);
}

export async function PATCH(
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
      { error: "Match settings can only be changed in the lobby." },
      { status: 400 }
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = UpdateMatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (data.durationPreset !== undefined) {
    match.durationPreset = data.durationPreset;
    match.durationSeconds = durationPresetToSeconds(data.durationPreset);
  }
  if (data.ruleset !== undefined) match.ruleset = data.ruleset;
  if (data.gameSpread !== undefined) match.gameSpread = data.gameSpread;
  if (data.gridSize !== undefined) match.gridSize = data.gridSize;
  if (data.vetoesPerPlayer !== undefined) {
    match.vetoesPerPlayer = data.vetoesPerPlayer;
    const db = getDb();
    for (const p of db.matchPlayers.filter((mp) => mp.matchId === match.id)) {
      p.vetoesRemaining = data.vetoesPerPlayer;
    }
  }
  if (data.proofMode !== undefined) {
    match.proofMode = data.proofMode;
  }
  if (data.anyGameRatioPct !== undefined) {
    match.anyGameRatioPct = data.anyGameRatioPct;
  }
  if (data.includeAsyncPvp !== undefined) {
    match.includeAsyncPvp = data.includeAsyncPvp;
  }
  if (data.discordWebhookUrl !== undefined) {
    match.discordWebhookUrl = data.discordWebhookUrl?.trim() || null;
  }

  saveDb();
  broadcastMatchUpdate(match.id, "settings_updated");
  return NextResponse.json(buildMatchDetailPayload(match.id, userId));
}
