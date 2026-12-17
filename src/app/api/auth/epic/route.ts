import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildEpicOAuthUrl, isEpicOAuthConfigured } from "@/lib/epic";

export async function GET(req: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") ||
    req.nextUrl.origin;

  if (!isEpicOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/library?authError=epic_unconfigured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("sc_epic_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const redirectUri = `${origin}/api/auth/epic/callback`;
  return NextResponse.redirect(buildEpicOAuthUrl(redirectUri, state));
}
