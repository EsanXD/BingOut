import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import {
  createMatchRecord,
  getUserById,
  getUserMatches,
} from "@/lib/store";

const CreateMatchSchema = z.object({
  durationPreset: z.enum(["1h", "2-3h", "weekly"]).default("1h"),
  ruleset: z.enum(["lockout", "blackout", "classic"]).default("lockout"),
  gameSpread: z.enum(["single", "playlist", "chaos"]).default("playlist"),
  gridSize: z.union([z.literal(3), z.literal(5), z.literal(6)]).default(3),
  vetoesPerPlayer: z.number().int().min(0).max(5).default(2),
  proofMode: z.enum(["screenshot", "honor"]).default("screenshot"),
  anyGameRatioPct: z.number().int().min(0).max(100).default(25),
  includeAsyncPvp: z.boolean().default(false),
  discordWebhookUrl: z.string().max(300).optional().nullable(),
});

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ matches: [] });
  }
  return NextResponse.json({ matches: getUserMatches(userId) });
}

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first to create a match." }, { status: 401 });
  }
  const user = getUserById(userId);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = CreateMatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid match settings", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const match = createMatchRecord({
    hostUser: user,
    ...parsed.data,
  });

  return NextResponse.json({ match }, { status: 201 });
}
