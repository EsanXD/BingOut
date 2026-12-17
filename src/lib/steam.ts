import type { SteamAchievementDef } from "@/types";

const STEAM_API_BASE = "https://api.steampowered.com";
const NON_GAME_PATTERN =
  /\b(soundtrack|ost|dedicated server|sdk|benchmark|wallpaper engine|demo|playtest|server tool|proton|steamworks)\b/i;

export function isSteamApiConfigured(): boolean {
  return Boolean(process.env.STEAM_WEB_API_KEY?.trim());
}

export type ParsedSteamInput =
  | { kind: "steamId64"; value: string }
  | { kind: "vanity"; value: string };

/**
 * Parses a Steam profile URL, vanity handle, or 17-digit SteamID64 without
 * requiring any Steam password or OpenID login.
 */
export function parseSteamProfileInput(raw: string): ParsedSteamInput | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  // Full URL: https://steamcommunity.com/profiles/76561198...
  const profileUrlMatch = cleaned.match(
    /steamcommunity\.com\/profiles\/(\d{17})/i
  );
  if (profileUrlMatch) {
    return { kind: "steamId64", value: profileUrlMatch[1] };
  }

  // Full URL: https://steamcommunity.com/id/vanityname
  const vanityUrlMatch = cleaned.match(
    /steamcommunity\.com\/id\/([a-zA-Z0-9_-]{2,64})/i
  );
  if (vanityUrlMatch) {
    return { kind: "vanity", value: vanityUrlMatch[1] };
  }

  // Raw 17-digit SteamID64
  if (/^\d{17}$/.test(cleaned)) {
    return { kind: "steamId64", value: cleaned };
  }

  // Plain vanity username
  if (/^[a-zA-Z0-9_-]{2,64}$/.test(cleaned)) {
    return { kind: "vanity", value: cleaned };
  }

  return null;
}

export interface SteamPlayerSummary {
  steamId: string;
  displayName: string;
  avatarUrl: string | null;
  profileUrl: string;
  privacyState: "public" | "private" | "friendsonly" | "unknown";
}

function extractXmlTag(xml: string, tag: string): string | null {
  const re = new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?<\\/${tag}>`, "i");
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

/**
 * Resolves any public Steam profile URL, vanity handle, or SteamID64 into
 * a verified SteamID64, display name, avatar, and privacy status.
 */
export async function resolvePublicSteamProfile(
  rawInput: string
): Promise<
  | { ok: true; profile: SteamPlayerSummary }
  | {
      ok: false;
      code: "INVALID_INPUT" | "PROFILE_NOT_FOUND" | "PROFILE_PRIVATE";
      message: string;
      profile?: SteamPlayerSummary;
    }
> {
  const parsed = parseSteamProfileInput(rawInput);
  if (!parsed) {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message:
        "Enter a valid Steam profile URL (steamcommunity.com/id/... or /profiles/...), vanity username, or 17-digit SteamID64.",
    };
  }

  const xmlUrl =
    parsed.kind === "steamId64"
      ? `https://steamcommunity.com/profiles/${encodeURIComponent(parsed.value)}/?xml=1`
      : `https://steamcommunity.com/id/${encodeURIComponent(parsed.value)}/?xml=1`;

  try {
    const res = await fetch(xmlUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; BingOut/1.0)",
      },
      cache: "no-store",
    });

    if (res.ok) {
      const xml = await res.text();
      const errorMsg = extractXmlTag(xml, "error");
      if (errorMsg) {
        return {
          ok: false,
          code: "PROFILE_NOT_FOUND",
          message: `Steam profile not found (${errorMsg}). Double-check the URL or username.`,
        };
      }

      const steamId64 = extractXmlTag(xml, "steamID64");
      const displayName = decodeHtmlEntities(
        extractXmlTag(xml, "steamID") || parsed.value
      );
      const avatarUrl = extractXmlTag(xml, "avatarFull");
      const rawPrivacy = (
        extractXmlTag(xml, "privacyState") || "unknown"
      ).toLowerCase();

      if (steamId64 && /^\d{17}$/.test(steamId64)) {
        const privacyState =
          rawPrivacy === "public"
            ? "public"
            : rawPrivacy === "friendsonly"
            ? "friendsonly"
            : rawPrivacy === "private"
            ? "private"
            : "unknown";

        const profile: SteamPlayerSummary = {
          steamId: steamId64,
          displayName,
          avatarUrl,
          profileUrl: `https://steamcommunity.com/profiles/${steamId64}`,
          privacyState,
        };

        if (privacyState !== "public") {
          return {
            ok: false,
            code: "PROFILE_PRIVATE",
            profile,
            message: `Your Steam profile "${displayName}" is currently set to ${privacyState}. Set both "My profile" and "Game details" to Public so we can read your games.`,
          };
        }

        return { ok: true, profile };
      }
    }
  } catch (err) {
    console.warn("[steam] XML profile fetch error, trying Web API fallback:", err);
  }

  // Fallback to Steam Web API if XML endpoint had a transient issue and key is configured
  const apiKey = process.env.STEAM_WEB_API_KEY?.trim();
  if (apiKey) {
    let steamId64 = parsed.kind === "steamId64" ? parsed.value : null;
    if (!steamId64) {
      const vanRes = await fetch(
        `${STEAM_API_BASE}/ISteamUser/ResolveVanityURL/v0001/?key=${encodeURIComponent(
          apiKey
        )}&vanityurl=${encodeURIComponent(parsed.value)}`,
        { cache: "no-store" }
      );
      if (vanRes.ok) {
        const vanJson = (await vanRes.json()) as {
          response?: { success?: number; steamid?: string };
        };
        if (vanJson.response?.success === 1 && vanJson.response.steamid) {
          steamId64 = vanJson.response.steamid;
        }
      }
    }

    if (steamId64) {
      const sumRes = await fetch(
        `${STEAM_API_BASE}/ISteamUser/GetPlayerSummaries/v0002/?key=${encodeURIComponent(
          apiKey
        )}&steamids=${encodeURIComponent(steamId64)}`,
        { cache: "no-store" }
      );
      if (sumRes.ok) {
        const sumJson = (await sumRes.json()) as {
          response?: {
            players?: Array<{
              steamid: string;
              personaname: string;
              avatarfull?: string;
              profileurl?: string;
              communityvisibilitystate?: number;
            }>;
          };
        };
        const p = sumJson.response?.players?.[0];
        if (p) {
          const isPublic = p.communityvisibilitystate === 3;
          const profile: SteamPlayerSummary = {
            steamId: p.steamid,
            displayName: p.personaname,
            avatarUrl: p.avatarfull ?? null,
            profileUrl:
              p.profileurl ??
              `https://steamcommunity.com/profiles/${p.steamid}`,
            privacyState: isPublic ? "public" : "private",
          };
          if (!isPublic) {
            return {
              ok: false,
              code: "PROFILE_PRIVATE",
              profile,
              message: `Your Steam profile "${p.personaname}" is private. Set both "My profile" and "Game details" to Public to scrape your library.`,
            };
          }
          return { ok: true, profile };
        }
      }
    }
  }

  return {
    ok: false,
    code: "PROFILE_NOT_FOUND",
    message:
      "Could not find that Steam profile. Make sure the profile URL, vanity handle, or SteamID64 is spelled correctly.",
  };
}

export interface SteamOwnedGame {
  appId: number;
  name: string;
  playtimeMins: number;
  playtime2WeeksMins: number;
}

export interface SteamOwnedGamesResult {
  games: SteamOwnedGame[];
  isLikelyPrivate: boolean;
  sourceMethod: "steam_web_api" | "public_xml" | "public_html" | "none";
}

/**
 * Parses Steam's public `/games/?tab=all&xml=1` feed into structured games.
 */
export function parseSteamGamesXml(xml: string): SteamOwnedGame[] {
  const games: SteamOwnedGame[] = [];
  const gameBlocks = xml.match(/<game>[\s\S]*?<\/game>/gi) ?? [];
  for (const block of gameBlocks) {
    const appIdStr = extractXmlTag(block, "appID");
    const rawName = extractXmlTag(block, "name");
    if (!appIdStr || !rawName) continue;
    const appId = Number(appIdStr);
    const name = decodeHtmlEntities(rawName);
    if (!Number.isFinite(appId) || NON_GAME_PATTERN.test(name)) continue;

    const hoursTotalStr = (extractXmlTag(block, "hoursOnRecord") ?? "0").replace(
      /,/g,
      ""
    );
    const hours2wStr = (extractXmlTag(block, "hoursLast2Weeks") ?? "0").replace(
      /,/g,
      ""
    );
    const hoursTotal = Number.parseFloat(hoursTotalStr) || 0;
    const hours2w = Number.parseFloat(hours2wStr) || 0;

    games.push({
      appId,
      name,
      playtimeMins: Math.round(hoursTotal * 60),
      playtime2WeeksMins: Math.round(hours2w * 60),
    });
  }
  return games;
}

/**
 * Parses embedded `rgGames` JSON from Steam's public `/games/?tab=all` HTML page.
 */
export function parseSteamGamesHtml(html: string): SteamOwnedGame[] {
  const results: SteamOwnedGame[] = [];

  // Pattern 1: data-profile-gameslist="{&quot;rgGames&quot;:[...]}"
  const attrMatch = html.match(/data-profile-gameslist="([^"]+)"/i);
  if (attrMatch) {
    try {
      const decoded = decodeHtmlEntities(attrMatch[1]);
      const parsed = JSON.parse(decoded) as {
        rgGames?: Array<{
          appid: number;
          name?: string;
          playtime_forever?: number;
          playtime_2weeks?: number;
        }>;
      };
      for (const g of parsed.rgGames ?? []) {
        if (!g.appid || !g.name || NON_GAME_PATTERN.test(g.name)) continue;
        results.push({
          appId: g.appid,
          name: g.name,
          playtimeMins: Number(g.playtime_forever ?? 0),
          playtime2WeeksMins: Number(g.playtime_2weeks ?? 0),
        });
      }
      if (results.length > 0) return results;
    } catch {
      // fall through
    }
  }

  // Pattern 2: var rgGames = [{...}];
  const varMatch = html.match(/var\s+rgGames\s*=\s*(\[[\s\S]*?\]);/);
  if (varMatch) {
    try {
      const arr = JSON.parse(varMatch[1]) as Array<{
        appid: number;
        name?: string;
        hours_forever?: string;
        hours?: string;
      }>;
      for (const g of arr) {
        if (!g.appid || !g.name || NON_GAME_PATTERN.test(g.name)) continue;
        const hrs =
          Number.parseFloat((g.hours_forever ?? "0").replace(/,/g, "")) || 0;
        const hrs2w =
          Number.parseFloat((g.hours ?? "0").replace(/,/g, "")) || 0;
        results.push({
          appId: g.appid,
          name: g.name,
          playtimeMins: Math.round(hrs * 60),
          playtime2WeeksMins: Math.round(hrs2w * 60),
        });
      }
    } catch {
      // ignore
    }
  }

  return results;
}

/**
 * Fetches all public games owned by a SteamID64:
 * 1. Uses Steam Web API (`GetOwnedGames`) if `STEAM_WEB_API_KEY` is configured.
 * 2. Otherwise scrapes Steam's public profile games XML (`?tab=all&xml=1`) & HTML page.
 * Returns `isLikelyPrivate: true` if Game Details are hidden/private.
 */
export async function fetchSteamOwnedGames(
  steamId: string
): Promise<SteamOwnedGamesResult> {
  const apiKey = process.env.STEAM_WEB_API_KEY?.trim();

  // Method 1: Official Steam Web API (when key is set)
  if (apiKey) {
    try {
      const url = `${STEAM_API_BASE}/IPlayerService/GetOwnedGames/v0001/?key=${encodeURIComponent(
        apiKey
      )}&steamid=${encodeURIComponent(
        steamId
      )}&include_appinfo=1&include_played_free_games=1&format=json`;
      const res = await fetch(url, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          response?: {
            games?: Array<{
              appid: number;
              name?: string;
              playtime_forever?: number;
              playtime_2weeks?: number;
            }>;
          };
        };
        const gamesRaw = data.response?.games;
        if (gamesRaw && gamesRaw.length > 0) {
          const games: SteamOwnedGame[] = gamesRaw
            .filter((g) => g.name && !NON_GAME_PATTERN.test(g.name))
            .map((g) => ({
              appId: g.appid,
              name: g.name!,
              playtimeMins: g.playtime_forever ?? 0,
              playtime2WeeksMins: g.playtime_2weeks ?? 0,
            }));
          return { games, isLikelyPrivate: false, sourceMethod: "steam_web_api" };
        }
        return { games: [], isLikelyPrivate: true, sourceMethod: "steam_web_api" };
      }
    } catch (err) {
      console.warn("[steam] Web API GetOwnedGames failed, trying public scraper:", err);
    }
  }

  // Method 2: Public Steam Games XML feed (no API key required!)
  try {
    const xmlRes = await fetch(
      `https://steamcommunity.com/profiles/${encodeURIComponent(
        steamId
      )}/games/?tab=all&xml=1`,
      {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; BingOut/1.0)" },
        cache: "no-store",
      }
    );
    if (xmlRes.ok) {
      const xml = await xmlRes.text();
      const parsedGames = parseSteamGamesXml(xml);
      if (parsedGames.length > 0) {
        return {
          games: parsedGames,
          isLikelyPrivate: false,
          sourceMethod: "public_xml",
        };
      }
    }
  } catch (err) {
    console.warn("[steam] Public XML games fetch failed:", err);
  }

  // Method 3: Public Steam Games HTML page scrape (`data-profile-gameslist` / `rgGames`)
  try {
    const htmlRes = await fetch(
      `https://steamcommunity.com/profiles/${encodeURIComponent(
        steamId
      )}/games/?tab=all`,
      {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        },
        cache: "no-store",
      }
    );
    if (htmlRes.ok) {
      const html = await htmlRes.text();
      const parsedGames = parseSteamGamesHtml(html);
      if (parsedGames.length > 0) {
        return {
          games: parsedGames,
          isLikelyPrivate: false,
          sourceMethod: "public_html",
        };
      }
    }
  } catch (err) {
    console.warn("[steam] Public HTML games scrape failed:", err);
  }

  return { games: [], isLikelyPrivate: true, sourceMethod: "none" };
}

export async function fetchSteamGameAchievements(
  appId: number
): Promise<SteamAchievementDef[]> {
  const apiKey = process.env.STEAM_WEB_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const [schemaRes, pctRes] = await Promise.all([
      fetch(
        `${STEAM_API_BASE}/ISteamUserStats/GetSchemaForGame/v2/?key=${encodeURIComponent(
          apiKey
        )}&appid=${appId}`,
        { cache: "no-store" }
      ),
      fetch(
        `${STEAM_API_BASE}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v0002/?gameid=${appId}&format=json`,
        { cache: "no-store" }
      ),
    ]);

    if (!schemaRes.ok) return [];
    const schemaJson = (await schemaRes.json()) as {
      game?: {
        availableGameStats?: {
          achievements?: Array<{
            name: string;
            displayName: string;
            description?: string;
          }>;
        };
      };
    };

    const pctMap = new Map<string, number>();
    if (pctRes.ok) {
      const pctJson = (await pctRes.json()) as {
        achievementpercentages?: {
          achievements?: Array<{ name: string; percent: number | string }>;
        };
      };
      for (const a of pctJson.achievementpercentages?.achievements ?? []) {
        pctMap.set(a.name, Number(a.percent) || 0);
      }
    }

    const list = schemaJson.game?.availableGameStats?.achievements ?? [];
    return list
      .filter((a) => a.displayName && a.description)
      .map((a) => ({
        apiName: a.name,
        displayName: a.displayName,
        description: a.description!,
        globalPercent: Math.round((pctMap.get(a.name) ?? 25) * 10) / 10,
      }));
  } catch {
    return [];
  }
}

export async function fetchPlayerUnlockedSteamAchievements(
  steamId: string,
  appId: number
): Promise<Array<{ apiName: string; unlockTime: number }>> {
  const apiKey = process.env.STEAM_WEB_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const url = `${STEAM_API_BASE}/ISteamUserStats/GetPlayerAchievements/v0001/?appid=${appId}&key=${encodeURIComponent(
      apiKey
    )}&steamid=${encodeURIComponent(steamId)}`;
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      playerstats?: {
        achievements?: Array<{
          apiname: string;
          achieved: number;
          unlocktime: number;
        }>;
      };
    };
    return (data.playerstats?.achievements ?? [])
      .filter((a) => a.achieved === 1)
      .map((a) => ({ apiName: a.apiname, unlockTime: a.unlocktime }));
  } catch {
    return [];
  }
}
