import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { setSessionCookie } from "@/lib/auth";
import { exchangeGoogleOAuthCode } from "@/lib/google-auth";
import { upsertUserByEmailProvider } from "@/lib/store";

export async function GET(req: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || req.nextUrl.origin;

  try {
    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    const cookieStore = await cookies();
    const expectedState = cookieStore.get("sc_google_state")?.value;
    cookieStore.delete("sc_google_state");

    if (!code || !state || !expectedState || state !== expectedState) {
      return NextResponse.redirect(`${origin}/?authError=google_state`);
    }

    const redirectUri = `${origin}/api/auth/google/callback`;
    const profile = await exchangeGoogleOAuthCode(code, redirectUri);
    if (!profile) {
      return NextResponse.redirect(`${origin}/?authError=google_exchange`);
    }

    const user = upsertUserByEmailProvider({
      provider: "google",
      providerAccountId: profile.sub,
      email: profile.email,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
    });

    await setSessionCookie(user.id);
    return NextResponse.redirect(`${origin}/library?welcome=google`);
  } catch (err) {
    console.error("[auth/google/callback]", err);
    return NextResponse.redirect(`${origin}/?authError=google_failed`);
  }
}
