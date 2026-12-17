import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUserId } from "@/lib/auth";
import { getDb, removeUserGame, saveDb } from "@/lib/store";

const PatchGameSchema = z.object({
  isReadyInstalled: z.boolean(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const { id } = await context.params;
  const body = await req.json().catch(() => null);
  const parsed = PatchGameSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getDb();
  const entry = db.userGames.find(
    (ug) => ug.userId === userId && ug.canonicalGameId === id
  );
  if (!entry) {
    return NextResponse.json({ error: "Game not in your library" }, { status: 404 });
  }

  entry.isReadyInstalled = parsed.data.isReadyInstalled;
  saveDb();
  return NextResponse.json({ ok: true, isReadyInstalled: entry.isReadyInstalled });
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const { id } = await context.params;
  const removed = removeUserGame(userId, id);
  if (!removed) {
    return NextResponse.json({ error: "Game not in your library" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
