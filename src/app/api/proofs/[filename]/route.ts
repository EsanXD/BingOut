import { NextRequest, NextResponse } from "next/server";
import { readLocalProofFile } from "@/lib/proof-storage";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const file = readLocalProofFile(filename);
  if (!file) {
    return NextResponse.json({ error: "Proof not found" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      "Content-Type": file.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
