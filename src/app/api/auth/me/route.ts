import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUserId, sanitizeUser } from "@/lib/auth";
import { getLinkedAccounts, getUserById, getUserLibrary } from "@/lib/store";
import { isSteamApiConfigured } from "@/lib/steam";
import { isEpicOAuthConfigured } from "@/lib/epic";
import { isIgdbConfigured } from "@/lib/igdb";
import {
  isFirebaseAuthConfigured,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export async function GET() {
  const userId = await getSessionUserId();
  const user = userId ? sanitizeUser(getUserById(userId)) : null;
  const linkedAccounts = user ? getLinkedAccounts(user.id) : [];
  const gameCount = user ? getUserLibrary(user.id).length : 0;

  return NextResponse.json({
    user,
    linkedAccounts,
    gameCount,
    integrations: {
      steamApi: isSteamApiConfigured(),
      epicOAuth: isEpicOAuthConfigured(),
      googleOAuth: isGoogleOAuthConfigured(),
      firebaseAuth: isFirebaseAuthConfigured(),
      igdb: isIgdbConfigured(),
      geminiAi: Boolean(process.env.GEMINI_API_KEY?.trim()),
      supabaseStorage: Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
          process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
      ),
    },
  });
}

export async function DELETE() {
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
