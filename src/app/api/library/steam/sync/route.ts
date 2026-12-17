import { NextRequest, NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import {
  fetchSteamOwnedGames,
  resolvePublicSteamProfile,
} from "@/lib/steam";
import {
  findOrCreateCanonicalGame,
  getLinkedAccounts,
  linkSteamProfileToUser,
  saveDb,
  upsertUserGame,
} from "@/lib/store";

export async function POST(req: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in first to link a Steam profile." }, { status: 401 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    profileInput?: string;
  };

  const existingSteamLink = getLinkedAccounts(userId).find(
    (a) => a.provider === "steam"
  );
  const rawInput = body.profileInput?.trim() || existingSteamLink?.providerAccountId;

  if (!rawInput) {
    return NextResponse.json(
      {
        error:
          "Paste your public Steam profile URL (e.g. steamcommunity.com/id/yourname), vanity username, or 17-digit SteamID64.",
      },
      { status: 400 }
    );
  }

  try {
    // 1. Resolve public profile & check top-level profile visibility
    const resolved = await resolvePublicSteamProfile(rawInput);
    if (!resolved.ok) {
      if (resolved.code === "PROFILE_PRIVATE") {
        // Still save the profile link so user can click "Re-Sync" right after making it public!
        if (resolved.profile) {
          linkSteamProfileToUser({
            userId,
            steamId: resolved.profile.steamId,
            displayName: resolved.profile.displayName,
            avatarUrl: resolved.profile.avatarUrl,
          });
        }
        return NextResponse.json(
          {
            error: resolved.message,
            code: "STEAM_PRIVATE_PROFILE",
            privacySettingsUrl: "https://steamcommunity.com/my/edit/settings",
          },
          { status: 422 }
        );
      }
      return NextResponse.json(
        { error: resolved.message, code: resolved.code },
        { status: 400 }
      );
    }

    const { profile } = resolved;

    // 2. Link Steam profile (no Steam password/login ever touched!)
    linkSteamProfileToUser({
      userId,
      steamId: profile.steamId,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
    });

    // 3. Scrape/fetch public games list
    const gamesResult = await fetchSteamOwnedGames(profile.steamId);
    if (gamesResult.isLikelyPrivate) {
      return NextResponse.json(
        {
          error: `Linked Steam profile "${profile.displayName}", but your Game Details are private (or hidden). Set "Game details" to Public in Steam Privacy Settings and click Sync again.`,
          code: "STEAM_PRIVATE_PROFILE",
          profile,
          privacySettingsUrl: "https://steamcommunity.com/my/edit/settings",
        },
        { status: 422 }
      );
    }

    let importedCount = 0;
    for (const g of gamesResult.games) {
      const canonical = findOrCreateCanonicalGame({
        title: g.name,
        steamAppId: g.appId,
      });
      upsertUserGame({
        userId,
        canonicalGameId: canonical.id,
        source: "steam",
        playtimeMins: g.playtimeMins,
        isReadyInstalled: g.playtime2WeeksMins > 0 ? true : undefined,
      });
      importedCount++;
    }

    saveDb();

    return NextResponse.json({
      ok: true,
      profile,
      syncedCount: importedCount,
      sourceMethod: gamesResult.sourceMethod,
    });
  } catch (err) {
    console.error("[library/steam/sync]", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to scrape Steam library",
      },
      { status: 500 }
    );
  }
}
