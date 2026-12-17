import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { broadcastMatchUpdate } from "@/lib/realtime";
import {
  addMatchEvent,
  buildMatchDetailPayload,
  getDb,
  getMatchByIdOrCode,
  getUserById,
  saveDb,
} from "@/lib/store";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const sessionUserId = await getSessionUserId();
  if (!sessionUserId) {
    return NextResponse.json({ error: "Sign in first to join a match." }, { status: 401 });
  }

  const { id } = await context.params;
  const match = getMatchByIdOrCode(id);
  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const body = (await req.json().catch(() => ({}))) as { addDemoRival?: boolean };
  const db = getDb();
  const existingPlayers = db.matchPlayers.filter((p) => p.matchId === match.id);

  let joiningUser = getUserById(sessionUserId);
  if (body.addDemoRival) {
    // Convenient solo-test button: adds the other demo persona as Player 2
    const rivalId =
      existingPlayers.some((p) => p.userId === "demo-player-sam")
        ? "demo-player-alex"
        : "demo-player-sam";
    joiningUser = getUserById(rivalId);
  }

  if (!joiningUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const alreadyIn = existingPlayers.some((p) => p.userId === joiningUser!.id);
  if (!alreadyIn) {
    if (existingPlayers.length >= 2) {
      return NextResponse.json(
        { error: "This 1v1 match already has 2 players." },
        { status: 400 }
      );
    }

    db.matchPlayers.push({
      matchId: match.id,
      userId: joiningUser.id,
      displayName: joiningUser.displayName,
      avatarUrl: joiningUser.avatarUrl,
      color: existingPlayers.length === 0 ? "blue" : "coral",
      vetoesRemaining: match.vetoesPerPlayer,
      isReady: false,
      score: 0,
    });

    addMatchEvent(
      match.id,
      joiningUser.id,
      joiningUser.displayName,
      "join",
      `${joiningUser.displayName} joined the match!`
    );
    saveDb();
    broadcastMatchUpdate(match.id, "player_joined");
  }

  return NextResponse.json(buildMatchDetailPayload(match.id, sessionUserId));
}
