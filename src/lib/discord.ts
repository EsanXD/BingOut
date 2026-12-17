export async function sendDiscordWebhook(params: {
  webhookUrl: string | null;
  title: string;
  description: string;
  color?: number;
  imageUrl?: string | null;
}): Promise<void> {
  const url = params.webhookUrl?.trim();
  if (!url) return;
  if (
    !url.startsWith("https://discord.com/api/webhooks/") &&
    !url.startsWith("https://discordapp.com/api/webhooks/")
  ) {
    return;
  }

  try {
    const appOrigin =
      process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, "") || "";
    const resolvedImage =
      params.imageUrl && params.imageUrl.startsWith("http")
        ? params.imageUrl
        : params.imageUrl && appOrigin.startsWith("https://")
        ? `${appOrigin}${params.imageUrl}`
        : undefined;

    await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "BingOut Bot",
        embeds: [
          {
            title: params.title,
            description: params.description,
            color: params.color ?? 0x3b82f6,
            ...(resolvedImage ? { image: { url: resolvedImage } } : {}),
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
  } catch (err) {
    console.warn("[discord] Webhook dispatch failed:", err);
  }
}
