import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getSessionUserId, setSessionCookie } from "@/lib/auth";
import { exchangeEpicOAuthCode } from "@/lib/epic";
import { upsertUserByProvider } from "@/lib/store";

export async function GET(req: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    req.nextUrl.origin;

  try {
    const code = req.nextUrl.searchParams.get("code");
    const state = req.nextUrl.searchParams.get("state");
    const cookieStore = await cookies();
    const expectedState = cookieStore.get("sc_epic_state")?.value;
    cookieStore.delete("sc_epic_state");

    if (!code || !state || !expectedState || state !== expectedState) {
      return NextResponse.redirect(`${origin}/library?authError=epic_state`);
    }

    const redirectUri = `${origin}/api/auth/epic/callback`;
    const profile = await exchangeEpicOAuthCode(code, redirectUri);
    if (!profile) {
      return NextResponse.redirect(`${origin}/library?authError=epic_exchange`);
    }

    const existingUserId = await getSessionUserId();
    const { user } = upsertUserByProvider({
      provider: "epic",
      providerAccountId: profile.accountId,
      displayName: profile.displayName,
      linkToExistingUserId: existingUserId,
    });

    await setSessionCookie(user.id);
    return NextResponse.redirect(`${origin}/library?connected=epic`);
  } catch (err) {
    console.error("[auth/epic/callback]", err);
    return NextResponse.redirect(`${origin}/library?authError=epic_failed`);
  }
}
