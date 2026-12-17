import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeUser, setSessionCookie } from "@/lib/auth";
import { verifyFirebaseIdToken } from "@/lib/google-auth";
import { upsertUserByEmailProvider } from "@/lib/store";

const FirebaseTokenSchema = z.object({
  idToken: z.string().min(20),
});

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const parsed = FirebaseTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing Firebase ID token." }, { status: 400 });
  }

  const profile = await verifyFirebaseIdToken(parsed.data.idToken);
  if (!profile) {
    return NextResponse.json(
      { error: "Invalid or expired Firebase token (or NEXT_PUBLIC_FIREBASE_API_KEY not set)." },
      { status: 401 }
    );
  }

  const user = upsertUserByEmailProvider({
    provider: "firebase",
    providerAccountId: profile.sub,
    email: profile.email,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
  });

  await setSessionCookie(user.id);
  return NextResponse.json({ user: sanitizeUser(user) });
}
