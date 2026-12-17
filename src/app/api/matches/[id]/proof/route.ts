import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { saveProofScreenshot } from "@/lib/proof-storage";
import { getDb, getMatchByIdOrCode } from "@/lib/store";

export async function POST(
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

  const db = getDb();
  const isParticipant = db.matchPlayers.some(
    (p) => p.matchId === match.id && p.userId === userId
  );
  if (!isParticipant) {
    return NextResponse.json(
      { error: "Only match participants can upload screenshot proof." },
      { status: 403 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const squareId = String(formData.get("squareId") || "square");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Missing image file in form data." },
        { status: 400 }
      );
    }

    const arrayBuf = await file.arrayBuffer();
    const saved = await saveProofScreenshot(
      match.id,
      squareId,
      Buffer.from(arrayBuf),
      file.type || "image/webp"
    );

    return NextResponse.json({
      ok: true,
      url: saved.url,
      sizeBytes: saved.sizeBytes,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to upload proof image",
      },
      { status: 400 }
    );
  }
}
