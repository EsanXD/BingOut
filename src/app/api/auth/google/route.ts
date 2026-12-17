import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  buildGoogleOAuthUrl,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export async function GET(req: NextRequest) {
  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || req.nextUrl.origin;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/?authError=google_unconfigured`);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("sc_google_state", state, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });

  const redirectUri = `${origin}/api/auth/google/callback`;
  return NextResponse.redirect(buildGoogleOAuthUrl(redirectUri, state));
}
