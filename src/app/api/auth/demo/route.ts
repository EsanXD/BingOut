import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie } from "@/lib/auth";
import { getUserById, upsertUserByProvider } from "@/lib/store";

const DemoSchema = z.object({
  persona: z.enum(["alex", "sam", "custom"]).default("alex"),
  displayName: z.string().min(2).max(32).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = DemoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid demo sign-in request" },
        { status: 400 }
      );
    }

    const { persona, displayName } = parsed.data;
    if (persona === "alex" || persona === "sam") {
      const targetId =
        persona === "alex" ? "demo-player-alex" : "demo-player-sam";
      const user = getUserById(targetId);
      if (!user) {
        return NextResponse.json(
          { error: "Demo user not found" },
          { status: 404 }
        );
      }
      await setSessionCookie(user.id);
      return NextResponse.json({ user });
    }

    const cleanName = (displayName ?? "Player").trim();
    const { user } = upsertUserByProvider({
      provider: "demo",
      providerAccountId: `guest-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "")}-${Date.now()}`,
      displayName: cleanName,
    });
    await setSessionCookie(user.id);
    return NextResponse.json({ user });
  } catch (err) {
    console.error("[auth/demo]", err);
    return NextResponse.json({ error: "Demo sign-in failed" }, { status: 500 });
  }
}
