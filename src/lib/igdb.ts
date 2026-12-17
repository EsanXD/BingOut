let cachedToken: { token: string; expiresAt: number } | null = null;

export function isIgdbConfigured(): boolean {
  return Boolean(
    process.env.TWITCH_CLIENT_ID?.trim() &&
      process.env.TWITCH_CLIENT_SECRET?.trim()
  );
}

async function getTwitchToken(): Promise<string | null> {
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const clientSecret = process.env.TWITCH_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  if (cachedToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.token;
  }

  const res = await fetch(
    `https://id.twitch.tv/oauth2/token?client_id=${encodeURIComponent(
      clientId
    )}&client_secret=${encodeURIComponent(
      clientSecret
    )}&grant_type=client_credentials`,
    { method: "POST" }
  );
  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!data.access_token) return null;
  cachedToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return cachedToken.token;
}

export interface IgdbEnrichment {
  igdbId: number;
  summary: string | null;
  coverUrl: string | null;
  genres: string[];
  gameModes: string[];
}

export async function lookupIgdbGameByTitle(
  title: string
): Promise<IgdbEnrichment | null> {
  const clientId = process.env.TWITCH_CLIENT_ID?.trim();
  const token = await getTwitchToken();
  if (!clientId || !token) return null;

  try {
    const escaped = title.replace(/"/g, '\\"');
    const res = await fetch("https://api.igdb.com/v4/games", {
      method: "POST",
      headers: {
        "Client-ID": clientId,
        Authorization: `Bearer ${token}`,
        "Content-Type": "text/plain",
      },
      body: `search "${escaped}"; fields id,name,summary,cover.image_id,genres.name,game_modes.name; limit 1;`,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      id: number;
      summary?: string;
      cover?: { image_id: string };
      genres?: Array<{ name: string }>;
      game_modes?: Array<{ name: string }>;
    }>;
    const row = rows[0];
    if (!row) return null;

    const rawModes = (row.game_modes ?? []).map((m) => m.name.toLowerCase());
    const normalizedModes = new Set<string>();
    for (const m of rawModes) {
      if (m.includes("single")) normalizedModes.add("singleplayer");
      if (m.includes("co-op")) normalizedModes.add("coop");
      if (m.includes("multiplayer") || m.includes("battle royale") || m.includes("mmo")) {
        normalizedModes.add("multiplayer");
        normalizedModes.add("pvp");
      }
    }

    return {
      igdbId: row.id,
      summary: row.summary ?? null,
      coverUrl: row.cover?.image_id
        ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${row.cover.image_id}.jpg`
        : null,
      genres: (row.genres ?? []).map((g) => g.name),
      gameModes: Array.from(normalizedModes),
    };
  } catch {
    return null;
  }
}
