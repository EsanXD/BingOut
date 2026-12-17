export function isEpicOAuthConfigured(): boolean {
  return Boolean(
    process.env.EPIC_CLIENT_ID?.trim() && process.env.EPIC_CLIENT_SECRET?.trim()
  );
}

export function buildEpicOAuthUrl(redirectUri: string, state: string): string {
  const clientId = process.env.EPIC_CLIENT_ID?.trim() ?? "";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "basic_profile",
    state,
  });
  return `https://www.epicgames.com/id/authorize?${params.toString()}`;
}

export interface EpicProfile {
  accountId: string;
  displayName: string;
}

export async function exchangeEpicOAuthCode(
  code: string,
  redirectUri: string
): Promise<EpicProfile | null> {
  const clientId = process.env.EPIC_CLIENT_ID?.trim();
  const clientSecret = process.env.EPIC_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const tokenRes = await fetch("https://api.epicgames.dev/epic/oauth/v2/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri,
    }).toString(),
  });

  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    account_id?: string;
  };
  if (!tokenData.access_token || !tokenData.account_id) return null;

  const acctRes = await fetch(
    `https://api.epicgames.dev/epic/id/v2/accounts?accountId=${encodeURIComponent(
      tokenData.account_id
    )}`,
    {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    }
  );
  if (!acctRes.ok) {
    return {
      accountId: tokenData.account_id,
      displayName: `Epic_${tokenData.account_id.slice(0, 6)}`,
    };
  }
  const accts = (await acctRes.json()) as Array<{
    accountId: string;
    displayName?: string;
  }>;
  return {
    accountId: tokenData.account_id,
    displayName: accts[0]?.displayName ?? `Epic_${tokenData.account_id.slice(0, 6)}`,
  };
}

export interface ParsedEpicGame {
  title: string;
  epicSlug?: string | null;
  playtimeMins?: number;
  isReadyInstalled?: boolean;
}

/**
 * Parses Epic Games library exports from:
 * 1. Playnite JSON export (array of { Name, Source, Playtime, IsInstalled })
 * 2. Heroic / Legendary installed.json or library.json (object map or array with title/app_name)
 * 3. Epic GDPR Account Data JSON (entitlements / catalogItemName / productName)
 * 4. CSV or plain newline-separated list of game titles
 */
export function parseEpicLibraryImport(rawInput: string): ParsedEpicGame[] {
  const trimmed = rawInput.trim();
  if (!trimmed) return [];

  const results: ParsedEpicGame[] = [];
  const seen = new Set<string>();

  const pushGame = (item: ParsedEpicGame) => {
    const cleanTitle = item.title.replace(/^["']|["']$/g, "").trim();
    if (!cleanTitle || cleanTitle.length < 2) return;
    if (/^(name|title|game|productname|entitlementname)$/i.test(cleanTitle)) return;
    const key = cleanTitle.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({
      title: cleanTitle,
      epicSlug: item.epicSlug ?? null,
      playtimeMins: item.playtimeMins ?? 0,
      isReadyInstalled: item.isReadyInstalled ?? false,
    });
  };

  // Try JSON first
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      extractGamesFromJson(parsed, pushGame);
      if (results.length > 0) return results;
    } catch {
      // Fall through to CSV/text parsing
    }
  }

  // CSV or newline-separated titles
  const lines = trimmed.split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean) continue;
    // If CSV row, grab first column (handles quoted commas)
    const csvMatch = clean.match(/^"([^"]+)"|^([^,;\t]+)/);
    const title = (csvMatch?.[1] ?? csvMatch?.[2] ?? clean).trim();
    pushGame({ title });
  }

  return results;
}

function extractGamesFromJson(
  node: unknown,
  pushGame: (item: ParsedEpicGame) => void
): void {
  if (!node) return;

  if (Array.isArray(node)) {
    for (const entry of node) {
      extractGamesFromJson(entry, pushGame);
    }
    return;
  }

  if (typeof node === "object") {
    const rec = node as Record<string, unknown>;

    // Playnite entry
    if (typeof rec.Name === "string") {
      const sourceStr =
        typeof rec.Source === "string"
          ? rec.Source
          : typeof rec.Source === "object" && rec.Source !== null
          ? String((rec.Source as Record<string, unknown>).Name ?? "")
          : "";
      // If Playnite export contains multiple stores, keep Epic or untagged rows
      if (!sourceStr || /epic/i.test(sourceStr)) {
        const playtimeSec = Number(rec.Playtime ?? 0);
        pushGame({
          title: rec.Name,
          playtimeMins: Number.isFinite(playtimeSec)
            ? Math.round(playtimeSec / 60)
            : 0,
          isReadyInstalled: Boolean(rec.IsInstalled),
        });
      }
      return;
    }

    // Heroic / Legendary entry
    if (typeof rec.title === "string") {
      pushGame({
        title: rec.title,
        epicSlug: typeof rec.app_name === "string" ? rec.app_name : null,
        isReadyInstalled: Boolean(rec.is_installed ?? rec.install_path),
      });
      return;
    }

    // Epic GDPR / Entitlements entry
    if (
      typeof rec.catalogItemName === "string" ||
      typeof rec.entitlementName === "string" ||
      typeof rec.productName === "string"
    ) {
      const title =
        (rec.catalogItemName as string) ||
        (rec.productName as string) ||
        (rec.entitlementName as string);
      pushGame({
        title,
        epicSlug: typeof rec.namespace === "string" ? rec.namespace : null,
      });
      return;
    }

    // Nested object map (e.g. Legendary installed.json keyed by app_name)
    for (const value of Object.values(rec)) {
      if (value && typeof value === "object") {
        extractGamesFromJson(value, pushGame);
      }
    }
  }
}
