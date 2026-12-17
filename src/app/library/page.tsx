"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ExternalLink,
  FileUp,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { CanonicalGame, EnrichedUserGame, LinkedAccount } from "@/types";

interface CatalogItem extends CanonicalGame {
  isOwnedByCurrentUser: boolean;
}

export default function LibraryPage() {
  const [library, setLibrary] = useState<EnrichedUserGame[]>([]);
  const [linkedAccounts, setLinkedAccounts] = useState<LinkedAccount[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [storeFilter, setStoreFilter] = useState<
    "all" | "steam" | "epic" | "non_steam"
  >("all");

  const [nonSteamTitle, setNonSteamTitle] = useState("");
  const [nonSteamPlatform, setNonSteamPlatform] = useState("PC / Other");
  const [addingNonSteam, setAddingNonSteam] = useState(false);
  const [nonSteamFeedback, setNonSteamFeedback] = useState<string | null>(null);

  const [steamProfileInput, setSteamProfileInput] = useState("");
  const [syncingSteam, setSyncingSteam] = useState(false);
  const [steamFeedback, setSteamFeedback] = useState<{
    type: "ok" | "error" | "private";
    message: string;
    privacyUrl?: string;
  } | null>(null);

  const [showEpicModal, setShowEpicModal] = useState(false);
  const [epicTab, setEpicTab] = useState<"quick_pick" | "import_text">(
    "quick_pick"
  );
  const [epicSearch, setEpicSearch] = useState("");
  const [epicFreebiesOnly, setEpicFreebiesOnly] = useState(false);
  const [selectedCatalogIds, setSelectedCatalogIds] = useState<string[]>([]);
  const [customTitle, setCustomTitle] = useState("");
  const [importText, setImportText] = useState("");
  const [importingEpic, setImportingEpic] = useState(false);
  const [epicFeedback, setEpicFeedback] = useState<string | null>(null);

  const fetchLibrary = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/library", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          library: EnrichedUserGame[];
          linkedAccounts: LinkedAccount[];
          catalog: CatalogItem[];
        };
        setLibrary(data.library);
        setLinkedAccounts(data.linkedAccounts);
        setCatalog(data.catalog);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLibrary();
    const onAuthChange = () => void fetchLibrary();
    window.addEventListener("sc-auth-changed", onAuthChange);
    return () => window.removeEventListener("sc-auth-changed", onAuthChange);
  }, []);

  const steamLink = linkedAccounts.find((a) => a.provider === "steam");
  const epicLink = linkedAccounts.find((a) => a.provider === "epic");

  const handleSteamLinkAndScrape = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSyncingSteam(true);
    setSteamFeedback(null);
    try {
      const res = await fetch("/api/library/steam/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profileInput: steamProfileInput.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        syncedCount?: number;
        profile?: { displayName: string };
        error?: string;
        code?: string;
        privacySettingsUrl?: string;
      };
      if (res.ok) {
        setSteamFeedback({
          type: "ok",
          message: `Linked "${data.profile?.displayName ?? "Steam Profile"}" and imported ${data.syncedCount ?? 0} public Steam games.`,
        });
        setSteamProfileInput("");
        await fetchLibrary();
      } else if (data.code === "STEAM_PRIVATE_PROFILE") {
        setSteamFeedback({
          type: "private",
          message:
            data.error ??
            "Your Steam profile or Game Details are currently Private.",
          privacyUrl:
            data.privacySettingsUrl ??
            "https://steamcommunity.com/my/edit/settings",
        });
      } else {
        setSteamFeedback({
          type: "error",
          message: data.error ?? "Could not fetch Steam profile.",
        });
      }
    } finally {
      setSyncingSteam(false);
    }
  };

  const handleAddNonSteam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nonSteamTitle.trim().length < 2) return;
    setAddingNonSteam(true);
    setNonSteamFeedback(null);
    try {
      const res = await fetch("/api/library/non-steam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: nonSteamTitle.trim(),
          platformLabel: nonSteamPlatform,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        game?: { title: string };
        error?: string;
      };
      if (res.ok) {
        setNonSteamFeedback(
          `Added "${data.game?.title ?? nonSteamTitle}" (${nonSteamPlatform}). Friends can confirm they own it in any lobby!`
        );
        setNonSteamTitle("");
        await fetchLibrary();
      } else {
        setNonSteamFeedback(data.error ?? "Could not add game.");
      }
    } finally {
      setAddingNonSteam(false);
    }
  };

  const handleRemoveGame = async (gameId: string) => {
    setLibrary((prev) =>
      prev.filter((item) => item.canonicalGameId !== gameId)
    );
    await fetch(`/api/library/games/${gameId}`, { method: "DELETE" });
    await fetchLibrary();
  };

  const handleEpicSubmit = async () => {
    setImportingEpic(true);
    setEpicFeedback(null);
    try {
      const payload =
        epicTab === "quick_pick"
          ? {
              mode: "quick_pick",
              gameIds: selectedCatalogIds,
              customTitles: customTitle.trim() ? [customTitle.trim()] : [],
              markReady: true,
            }
          : {
              mode: "import_text",
              rawText: importText,
              markReady: false,
            };

      const res = await fetch("/api/library/epic/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        addedCount?: number;
        error?: string;
      };
      if (res.ok) {
        setEpicFeedback(
          `Added ${data.addedCount ?? 0} Epic games to your roster.`
        );
        setSelectedCatalogIds([]);
        setCustomTitle("");
        setImportText("");
        await fetchLibrary();
      } else {
        setEpicFeedback(data.error ?? "Import failed.");
      }
    } finally {
      setImportingEpic(false);
    }
  };

  const handleEpicFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
  };

  const filteredLibrary = useMemo(() => {
    return library.filter((item) => {
      if (storeFilter === "steam" && item.source !== "steam") return false;
      if (
        storeFilter === "epic" &&
        item.source !== "epic_import" &&
        item.source !== "epic_manual"
      )
        return false;
      if (storeFilter === "non_steam" && item.source !== "non_steam")
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.game.title.toLowerCase().includes(q) ||
          item.game.genres.some((g) => g.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [library, storeFilter, search]);

  const filteredCatalog = useMemo(() => {
    return catalog.filter((g) => {
      if (epicFreebiesOnly && !g.tags.includes("epic-free")) return false;
      if (epicSearch.trim()) {
        return g.title.toLowerCase().includes(epicSearch.toLowerCase());
      }
      return true;
    });
  }, [catalog, epicFreebiesOnly, epicSearch]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border-b border-[#2B2F36] pb-6 sm:flex-row sm:items-end">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4FF00]">
            02 // LIBRARY ROSTER
          </div>
          <h1 className="font-display mt-1 text-4xl font-extrabold uppercase text-[#F4F1EA] sm:text-5xl">
            Linked Accounts &amp; Games
          </h1>
          <p className="mt-1 text-sm text-[#9A9E9C]">
            Paste your public Steam profile link, import Epic titles, or add
            Non-Steam games (which friends can confirm in the match lobby).
            Every game in your library is fair game!
          </p>
        </div>
        <Link
          href="/lobby/new"
          className="inline-flex items-center justify-center bg-[#D4FF00] px-5 py-2.5 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10] shadow-[3px_3px_0_#050607] transition hover:bg-[#e1ff4d]"
        >
          New Match →
        </Link>
      </div>

      {/* Platform Connectors */}
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Steam Public Scraper Console */}
        <div className="panel-hard p-5">
          <div className="flex items-center justify-between border-b border-[#2B2F36] pb-3">
            <div className="flex items-center gap-2">
              <span className="bg-[#00D2FF] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0D0E10]">
                STEAM
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#D4FF00]">
                PUBLIC SCRAPE • NO LOGIN
              </span>
            </div>
            {steamLink && (
              <a
                href={`https://steamcommunity.com/profiles/${steamLink.providerAccountId}`}
                target="_blank"
                rel="noreferrer"
                className="font-mono text-[11px] text-[#00D2FF] hover:underline"
              >
                {steamLink.displayName} ↗
              </a>
            )}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#9A9E9C]">
            Enter your Steam profile URL, vanity handle, or 17-digit SteamID64.
            We read your public games list directly—never your credentials.
          </p>

          <form
            onSubmit={handleSteamLinkAndScrape}
            className="mt-4 flex flex-col gap-2 sm:flex-row"
          >
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#62676C]" />
              <input
                type="text"
                value={steamProfileInput}
                onChange={(e) => setSteamProfileInput(e.target.value)}
                placeholder={
                  steamLink
                    ? "Paste new profile URL or Re-Sync →"
                    : "steamcommunity.com/id/yourname"
                }
                className="w-full border border-[#2B2F36] bg-[#0D0E10] py-2 pl-9 pr-3 font-mono text-xs text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#00D2FF] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={syncingSteam || (!steamProfileInput.trim() && !steamLink)}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 bg-[#00D2FF] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0D0E10] transition hover:bg-[#38dcff] disabled:opacity-40"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncingSteam ? "animate-spin" : ""}`}
              />
              {syncingSteam
                ? "Scraping..."
                : steamProfileInput.trim()
                ? "Link & Scrape"
                : "Re-Sync"}
            </button>
          </form>

          {steamFeedback && (
            <div
              className={`mt-3 border p-3 text-xs ${
                steamFeedback.type === "ok"
                  ? "border-[#D4FF00]/60 bg-[#D4FF00]/10 text-[#F4F1EA]"
                  : steamFeedback.type === "private"
                  ? "border-[#FF4D2E] bg-[#FF4D2E]/10 text-[#F4F1EA]"
                  : "border-[#FF2A55] bg-[#FF2A55]/10 text-[#ffb3c1]"
              }`}
            >
              <div className="flex items-start gap-2">
                {steamFeedback.type !== "ok" && (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF4D2E]" />
                )}
                <div className="space-y-2">
                  <p className="font-semibold">{steamFeedback.message}</p>
                  {steamFeedback.type === "private" && (
                    <div className="space-y-1 border-t border-[#2B2F36] pt-2 text-[11px] text-[#9A9E9C]">
                      <p>
                        1. Open Steam Privacy Settings → 2. Set{" "}
                        <strong className="text-[#F4F1EA]">My profile</strong> &amp;{" "}
                        <strong className="text-[#F4F1EA]">Game details</strong>{" "}
                        to <strong className="text-[#D4FF00]">Public</strong> →
                        3. Click Re-Sync (you can re-private afterward).
                      </p>
                      <a
                        href={
                          steamFeedback.privacyUrl ??
                          "https://steamcommunity.com/my/edit/settings"
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-mono font-bold uppercase text-[#D4FF00] hover:underline"
                      >
                        Open Steam Privacy Settings
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Epic Games Console */}
        <div className="panel-hard p-5">
          <div className="flex items-center justify-between border-b border-[#2B2F36] pb-3">
            <div className="flex items-center gap-2">
              <span className="bg-[#FF4D2E] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0D0E10]">
                EPIC GAMES
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                IMPORT OR QUICK-PICK
              </span>
            </div>
            {epicLink && (
              <span className="font-mono text-[11px] text-[#D4FF00]">
                {epicLink.displayName}
              </span>
            )}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#9A9E9C]">
            Epic has no public third-party library API—import from{" "}
            <strong className="text-[#F4F1EA]">
              Playnite / Heroic / Epic GDPR JSON
            </strong>{" "}
            or pick titles from our catalog. Cross-store games match Steam
            copies automatically.
          </p>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setEpicFeedback(null);
                setEpicTab("quick_pick");
                setShowEpicModal(true);
              }}
              className="inline-flex items-center gap-1.5 bg-[#FF4D2E] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0D0E10] transition hover:bg-[#ff694e]"
            >
              <Plus className="h-3.5 w-3.5" />
              Quick-Pick Catalog
            </button>
            <button
              type="button"
              onClick={() => {
                setEpicFeedback(null);
                setEpicTab("import_text");
                setShowEpicModal(true);
              }}
              className="inline-flex items-center gap-1.5 border border-[#414752] bg-[#1C1F24] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#F4F1EA] transition hover:border-[#F4F1EA]"
            >
              <FileUp className="h-3.5 w-3.5" />
              Import JSON / CSV
            </button>
          </div>
        </div>

        {/* Non-Steam Games Console */}
        <div className="panel-hard p-5">
          <div className="flex items-center justify-between border-b border-[#2B2F36] pb-3">
            <div className="flex items-center gap-2">
              <span className="bg-[#D4FF00] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#0D0E10]">
                NON-STEAM
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                RIVAL CAN CONFIRM
              </span>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#9A9E9C]">
            Add games from Game Pass, Switch, PlayStation, Riot, Battle.net, or
            Minecraft. Your rival gets a 1-click prompt in the lobby to confirm
            they own it too.
          </p>

          <form onSubmit={handleAddNonSteam} className="mt-4 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={nonSteamTitle}
                onChange={(e) => setNonSteamTitle(e.target.value)}
                placeholder="e.g., Minecraft, Valorant, Mario Kart..."
                className="flex-1 border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 text-xs text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
              />
              <select
                value={nonSteamPlatform}
                onChange={(e) => setNonSteamPlatform(e.target.value)}
                className="border border-[#2B2F36] bg-[#0D0E10] px-2 py-2 font-mono text-[11px] text-[#F4F1EA] focus:border-[#D4FF00] focus:outline-none"
              >
                <option value="PC / Other">PC / Other</option>
                <option value="Xbox Game Pass">Game Pass</option>
                <option value="Switch">Switch</option>
                <option value="PlayStation">PlayStation</option>
                <option value="Battle.net">Battle.net</option>
                <option value="Riot">Riot</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={addingNonSteam || nonSteamTitle.trim().length < 2}
              className="inline-flex w-full items-center justify-center gap-1.5 bg-[#D4FF00] px-4 py-2 text-xs font-extrabold uppercase tracking-wider text-[#0D0E10] transition hover:bg-[#e1ff4d] disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              {addingNonSteam ? "Adding..." : "Add Non-Steam Game"}
            </button>
          </form>

          {nonSteamFeedback && (
            <div className="mt-3 border border-[#D4FF00]/50 bg-[#D4FF00]/10 p-2.5 text-xs text-[#F4F1EA]">
              {nonSteamFeedback}
            </div>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 border-y border-[#2B2F36] py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#62676C]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title or genre..."
            className="w-full border border-[#2B2F36] bg-[#15171A] py-2 pl-9 pr-3 text-sm text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
          {(
            [
              ["all", `ALL (${library.length})`],
              [
                "steam",
                `STEAM (${library.filter((l) => l.source === "steam").length})`,
              ],
              [
                "epic",
                `EPIC (${
                  library.filter(
                    (l) =>
                      l.source === "epic_import" || l.source === "epic_manual"
                  ).length
                })`,
              ],
              [
                "non_steam",
                `NON-STEAM (${
                  library.filter((l) => l.source === "non_steam").length
                })`,
              ],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStoreFilter(key)}
              className={`border px-3 py-1.5 font-bold uppercase transition ${
                storeFilter === key
                  ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                  : "border-[#2B2F36] bg-[#15171A] text-[#9A9E9C] hover:border-[#414752] hover:text-[#F4F1EA]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Game Roster Grid */}
      {loading ? (
        <div className="py-12 text-center font-mono text-xs uppercase text-[#7D828A]">
          Loading roster...
        </div>
      ) : filteredLibrary.length === 0 ? (
        <div className="border border-dashed border-[#2B2F36] bg-[#15171A]/50 p-10 text-center text-sm text-[#9A9E9C]">
          No games match this filter. Paste a public Steam profile URL above or
          add games from the Epic Quick-Pick catalog.
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLibrary.map((entry) => (
            <div
              key={entry.canonicalGameId}
              className="flex items-center gap-3 border border-[#2B2F36] bg-[#15171A] p-2.5 transition hover:border-[#414752]"
            >
              {entry.game.coverUrl ? (
                <img
                  src={entry.game.coverUrl}
                  alt={entry.game.title}
                  className="h-14 w-24 shrink-0 border border-[#2B2F36] bg-[#0D0E10] object-cover"
                />
              ) : (
                <div className="flex h-14 w-24 shrink-0 items-center justify-center border border-[#2B2F36] bg-[#0D0E10] font-mono text-xs font-bold text-[#62676C]">
                  {entry.game.title.slice(0, 3).toUpperCase()}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-[#F4F1EA]">
                  {entry.game.title}
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-[10px] uppercase">
                    <span
                      className={
                        entry.source === "steam"
                          ? "text-[#00D2FF]"
                          : entry.source === "non_steam"
                          ? "text-[#D4FF00]"
                          : "text-[#FF4D2E]"
                      }
                    >
                      {entry.source === "steam"
                        ? "STEAM"
                        : entry.source === "non_steam"
                        ? entry.platformLabel || "NON-STEAM"
                        : "EPIC"}
                    </span>
                    {entry.playtimeMins > 0 && (
                      <span className="text-[#7D828A]">
                        {Math.round(entry.playtimeMins / 60)}H
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemoveGame(entry.canonicalGameId)}
                    title="Remove from library"
                    className="p-1 text-[#62676C] transition hover:text-[#FF2A55]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Epic Importer Modal */}
      {showEpicModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[#414752] bg-[#15171A] shadow-[8px_8px_0_#050607]">
            <div className="h-1 w-full bg-[#FF4D2E]" />
            <div className="flex items-center justify-between border-b border-[#2B2F36] px-5 py-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-[#FF4D2E]">
                  EPIC LIBRARY CONNECTOR
                </div>
                <h2 className="font-display text-2xl font-extrabold uppercase text-[#F4F1EA]">
                  Add Epic Games Titles
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowEpicModal(false)}
                className="border border-[#2B2F36] p-1.5 text-[#8B9097] hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1 border-b border-[#2B2F36] bg-[#0D0E10] px-5 py-2.5 font-mono text-xs">
              <button
                type="button"
                onClick={() => setEpicTab("quick_pick")}
                className={`px-3 py-1.5 font-bold uppercase ${
                  epicTab === "quick_pick"
                    ? "bg-[#FF4D2E] text-[#0D0E10]"
                    : "text-[#8B9097] hover:text-[#F4F1EA]"
                }`}
              >
                Quick-Pick Catalog
              </button>
              <button
                type="button"
                onClick={() => setEpicTab("import_text")}
                className={`px-3 py-1.5 font-bold uppercase ${
                  epicTab === "import_text"
                    ? "bg-[#FF4D2E] text-[#0D0E10]"
                    : "text-[#8B9097] hover:text-[#F4F1EA]"
                }`}
              >
                Import Playnite / Heroic / GDPR JSON
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {epicTab === "quick_pick" ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={epicSearch}
                      onChange={(e) => setEpicSearch(e.target.value)}
                      placeholder="Search catalog..."
                      className="flex-1 border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#FF4D2E] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setEpicFreebiesOnly((v) => !v)}
                      className={`border px-3 py-2 font-mono text-xs font-bold uppercase ${
                        epicFreebiesOnly
                          ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#D4FF00]"
                          : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C]"
                      }`}
                    >
                      Epic Freebies
                    </button>
                  </div>

                  <div className="grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
                    {filteredCatalog.map((game) => {
                      const picked = selectedCatalogIds.includes(game.id);
                      return (
                        <button
                          key={game.id}
                          type="button"
                          onClick={() =>
                            setSelectedCatalogIds((prev) =>
                              prev.includes(game.id)
                                ? prev.filter((id) => id !== game.id)
                                : [...prev, game.id]
                            )
                          }
                          className={`flex items-center justify-between border px-3 py-2 text-left text-xs transition ${
                            picked
                              ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#F4F1EA]"
                              : game.isOwnedByCurrentUser
                              ? "border-[#2B2F36] bg-[#1C1F24] text-[#9A9E9C]"
                              : "border-[#2B2F36] bg-[#0D0E10] text-[#F4F1EA] hover:border-[#414752]"
                          }`}
                        >
                          <span className="truncate font-semibold">
                            {game.title}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-[10px] uppercase">
                            {picked
                              ? "PICKED ✓"
                              : game.isOwnedByCurrentUser
                              ? "OWNED"
                              : "+ ADD"}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="border border-[#2B2F36] bg-[#0D0E10] p-3">
                    <label className="block font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
                      Add any custom Epic title:
                    </label>
                    <input
                      type="text"
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g., Alan Wake 2, Sifu, Satisfactory..."
                      className="mt-1.5 w-full border border-[#2B2F36] bg-[#15171A] px-3 py-2 text-sm text-[#F4F1EA] focus:border-[#FF4D2E] focus:outline-none"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#9A9E9C]">
                    Upload or paste a Playnite JSON export, Heroic / Legendary{" "}
                    <code>installed.json</code>, Epic GDPR JSON, CSV, or one
                    title per line.
                  </p>
                  <input
                    type="file"
                    accept=".json,.csv,.txt"
                    onChange={handleEpicFileUpload}
                    className="block w-full font-mono text-xs text-[#9A9E9C] file:mr-3 file:border file:border-[#414752] file:bg-[#1C1F24] file:px-3 file:py-1.5 file:font-mono file:text-xs file:font-bold file:uppercase file:text-[#F4F1EA]"
                  />
                  <textarea
                    rows={8}
                    value={importText}
                    onChange={(e) => setImportText(e.target.value)}
                    placeholder={`Rocket League\nBorderlands 3\nDead by Daylight\nFortnite`}
                    className="w-full border border-[#2B2F36] bg-[#0D0E10] p-3 font-mono text-xs text-[#F4F1EA] placeholder:text-[#414752] focus:border-[#FF4D2E] focus:outline-none"
                  />
                </div>
              )}

              {epicFeedback && (
                <div className="border border-[#D4FF00]/50 bg-[#D4FF00]/10 p-3 font-mono text-xs text-[#D4FF00]">
                  {epicFeedback}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#2B2F36] bg-[#0D0E10] px-5 py-3">
              <button
                type="button"
                onClick={() => setShowEpicModal(false)}
                className="border border-[#2B2F36] px-4 py-2 font-mono text-xs font-bold uppercase text-[#9A9E9C] hover:text-[#F4F1EA]"
              >
                Close
              </button>
              <button
                type="button"
                disabled={
                  importingEpic ||
                  (epicTab === "quick_pick" &&
                    selectedCatalogIds.length === 0 &&
                    !customTitle.trim()) ||
                  (epicTab === "import_text" && !importText.trim())
                }
                onClick={handleEpicSubmit}
                className="bg-[#D4FF00] px-4 py-2 font-mono text-xs font-extrabold uppercase text-[#0D0E10] disabled:opacity-40"
              >
                {importingEpic ? "Importing..." : "Add to Roster →"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
