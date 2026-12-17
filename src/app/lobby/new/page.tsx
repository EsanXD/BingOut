"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DurationPreset, GameSpread, ProofMode, Ruleset } from "@/types";

export default function NewLobbyPage() {
  const router = useRouter();
  const [durationPreset, setDurationPreset] = useState<DurationPreset>("1h");
  const [ruleset, setRuleset] = useState<Ruleset>("lockout");
  const [gameSpread, setGameSpread] = useState<GameSpread>("playlist");
  const [gridSize, setGridSize] = useState<3 | 5 | 6>(3);
  const [vetoesPerPlayer, setVetoesPerPlayer] = useState(2);
  const [proofMode, setProofMode] = useState<ProofMode>("screenshot");
  const [anyGameRatioPct, setAnyGameRatioPct] = useState(25);
  const [includeAsyncPvp, setIncludeAsyncPvp] = useState(false);
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectDurationPreset = (preset: DurationPreset) => {
    setDurationPreset(preset);
    if (preset === "1h") {
      setGridSize(3);
      setRuleset("lockout");
    } else if (preset === "2-3h") {
      setGridSize(5);
      setRuleset("lockout");
    } else {
      setGridSize(5);
      setRuleset("blackout");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          durationPreset,
          ruleset,
          gameSpread,
          gridSize,
          vetoesPerPlayer,
          proofMode,
          anyGameRatioPct,
          includeAsyncPvp,
          discordWebhookUrl: discordWebhookUrl.trim() || null,
        }),
      });
      const data = (await res.json()) as {
        match?: { inviteCode: string };
        error?: string;
      };
      if (!res.ok || !data.match) {
        setError(
          data.error ??
            "Sign in first (or click Demo in the top bar) to create a match."
        );
        return;
      }
      router.push(`/match/${data.match.inviteCode}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="border-b border-[#2B2F36] pb-5">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4FF00]">
          03 // MATCH CONFIGURATOR
        </div>
        <h1 className="font-display mt-1 text-4xl font-extrabold uppercase text-[#F4F1EA] sm:text-5xl">
          Build a New Match Room
        </h1>
        <p className="mt-1 text-sm text-[#9A9E9C]">
          Configure pacing, draft mode, board geometry, and verification rules.
          Next, invite your rival to vote on shared games and spin the reel.
        </p>
      </div>

      <form onSubmit={handleCreate} className="space-y-6">
        {/* 01 Duration */}
        <section className="space-y-3">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
            01 // CHALLENGE LENGTH
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                id: "1h" as const,
                tag: "60 MIN",
                title: "Quick Blitz",
                desc: "Default 3×3 grid. Fast micro-objectives, friendly fire chaos, single PvP rounds.",
              },
              {
                id: "2-3h" as const,
                tag: "2–3 HRS",
                title: "Session Showdown",
                desc: "Default 5×5 grid. Boss fights, loot milestones, best-of-3 duels, short clears.",
              },
              {
                id: "weekly" as const,
                tag: "7 DAYS",
                title: "Weekly Pop-In / Out",
                desc: "Async-friendly week-long race with Discord webhook proof alerts.",
              },
            ].map((item) => {
              const active = durationPreset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectDurationPreset(item.id)}
                  className={`flex flex-col items-start border p-4 text-left transition ${
                    active
                      ? "border-[#D4FF00] bg-[#D4FF00]/10 shadow-[4px_4px_0_#050607]"
                      : "border-[#2B2F36] bg-[#15171A] hover:border-[#414752]"
                  }`}
                >
                  <span
                    className={`px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                      active
                        ? "bg-[#D4FF00] text-[#0D0E10]"
                        : "bg-[#1C1F24] text-[#9A9E9C]"
                    }`}
                  >
                    {item.tag}
                  </span>
                  <div className="font-display mt-2 text-2xl font-bold uppercase text-[#F4F1EA]">
                    {item.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9A9E9C]">
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* 02 & 03 Game Spread + Ruleset */}
        <div className="grid gap-5 md:grid-cols-2">
          <section className="panel-hard space-y-3 p-5">
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
              02 // GAME DRAFT MODE
            </div>
            <div className="space-y-2">
              {[
                {
                  id: "single" as const,
                  label: "Single-Game Focus (1 Game)",
                  hint: "Pick 1 game each. Mutual pick auto-locks; split votes trigger a CS:GO Case Opening spin.",
                },
                {
                  id: "playlist" as const,
                  label: "Mini-Playlist (Up to 5 Games)",
                  hint: "Vote for 5 games each. Agreed picks auto-lock; RNG Draft Carousel fills the rest.",
                },
                {
                  id: "chaos" as const,
                  label: "Full Library Chaos",
                  hint: "Pulls across every shared title in your combined overlap.",
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setGameSpread(opt.id)}
                  className={`w-full border p-3 text-left transition ${
                    gameSpread === opt.id
                      ? "border-[#00D2FF] bg-[#00D2FF]/10"
                      : "border-[#2B2F36] bg-[#0D0E10] hover:border-[#414752]"
                  }`}
                >
                  <div className="text-sm font-bold text-[#F4F1EA]">
                    {opt.label}
                  </div>
                  <div className="mt-0.5 text-xs text-[#9A9E9C]">
                    {opt.hint}
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="panel-hard space-y-4 p-5">
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
              03 // RULESET &amp; GRID
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(["lockout", "blackout", "classic"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRuleset(r)}
                  className={`border py-2 font-mono text-xs font-bold uppercase transition ${
                    ruleset === r
                      ? "border-[#FF4D2E] bg-[#FF4D2E] text-[#0D0E10]"
                      : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C] hover:text-[#F4F1EA]"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <p className="text-xs leading-relaxed text-[#9A9E9C]">
              {ruleset === "lockout"
                ? "LOCKOUT: Claimed squares lock out your rival permanently. First to a Bingo line or board majority wins."
                : ruleset === "blackout"
                ? "BLACKOUT: Squares lock on claim; highest score when the timer expires or board clears wins."
                : "CLASSIC: First player to complete any row, column, or diagonal wins."}
            </p>

            <div>
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-wider text-[#7D828A]">
                BOARD DIMENSIONS
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {([3, 5, 6] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setGridSize(size)}
                    className={`border py-2 font-mono text-xs font-bold transition ${
                      gridSize === size
                        ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#D4FF00]"
                        : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C]"
                    }`}
                  >
                    {size}×{size} ({size * size})
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* 04 Verification & Vetoes */}
        <section className="panel-hard grid gap-6 p-5 md:grid-cols-2">
          <div className="space-y-2.5">
            <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
              04 // PROOF VERIFICATION
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setProofMode("screenshot")}
                className={`border p-3 text-left transition ${
                  proofMode === "screenshot"
                    ? "border-[#D4FF00] bg-[#D4FF00]/10 text-[#F4F1EA]"
                    : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C] hover:text-[#F4F1EA]"
                }`}
              >
                <div className="font-mono text-xs font-bold uppercase text-[#D4FF00]">
                  Screenshot Proof
                </div>
                <div className="mt-1 text-[11px] leading-snug text-[#9A9E9C]">
                  Every square requires a Ctrl+V or uploaded screenshot.
                </div>
              </button>

              <button
                type="button"
                onClick={() => setProofMode("honor")}
                className={`border p-3 text-left transition ${
                  proofMode === "honor"
                    ? "border-[#00D2FF] bg-[#00D2FF]/10 text-[#F4F1EA]"
                    : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C] hover:text-[#F4F1EA]"
                }`}
              >
                <div className="font-mono text-xs font-bold uppercase text-[#00D2FF]">
                  Honor System
                </div>
                <div className="mt-1 text-[11px] leading-snug text-[#9A9E9C]">
                  1-click claims on trust (screenshots still optional).
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
              <span>PRE-MATCH CHALLENGE BANS</span>
              <span className="text-[#FF2A55]">{vetoesPerPlayer} EACH</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              step={1}
              value={vetoesPerPlayer}
              onChange={(e) => setVetoesPerPlayer(Number(e.target.value))}
              className="w-full accent-[#FF2A55]"
            />
            <p className="text-xs text-[#9A9E9C]">
              Let each player ban &amp; swap unwanted challenges before the live
              clock starts.
            </p>
          </div>

          {/* Any Game (No Game Attached) Wildcard Mix */}
          <div className="space-y-2.5 border-t border-[#2B2F36] pt-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs font-bold uppercase tracking-widest text-[#9A9E9C]">
              <span>05 // &quot;ANY GAME&quot; SQUARES (NO GAME ATTACHED)</span>
              <span className="text-[#D4FF00]">{anyGameRatioPct}% OF BOARD</span>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                { pct: 0, label: "0% OFF" },
                { pct: 25, label: "25% MIX" },
                { pct: 50, label: "50% HALF" },
                { pct: 100, label: "100% ANY" },
              ].map((opt) => (
                <button
                  key={opt.pct}
                  type="button"
                  onClick={() => setAnyGameRatioPct(opt.pct)}
                  className={`border py-2 font-mono text-xs font-bold uppercase transition ${
                    anyGameRatioPct === opt.pct
                      ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                      : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C] hover:text-[#F4F1EA]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-[#9A9E9C]">
              Complete &quot;ANY GAME&quot; challenges in any game of your
              choice—but you <strong>cannot use the same game twice</strong>!
            </p>
          </div>

          {durationPreset === "weekly" && (
            <label className="flex items-center gap-2.5 border-t border-[#2B2F36] pt-4 text-xs text-[#F4F1EA] md:col-span-2">
              <input
                type="checkbox"
                checked={includeAsyncPvp}
                onChange={(e) => setIncludeAsyncPvp(e.target.checked)}
                className="h-4 w-4 accent-[#D4FF00]"
              />
              <span>
                Include synchronous head-to-head PvP duel squares in Weekly mode
              </span>
            </label>
          )}

          <div className="border-t border-[#2B2F36] pt-4 md:col-span-2">
            <label className="block font-mono text-[10px] uppercase tracking-wider text-[#9A9E9C]">
              Optional Discord Webhook URL (Live Proof &amp; Bingo Alerts)
            </label>
            <input
              type="url"
              value={discordWebhookUrl}
              onChange={(e) => setDiscordWebhookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/..."
              className="mt-1.5 w-full border border-[#2B2F36] bg-[#0D0E10] px-3.5 py-2 font-mono text-xs text-[#F4F1EA] placeholder:text-[#414752] focus:border-[#D4FF00] focus:outline-none"
            />
          </div>
        </section>

        {error && (
          <div className="border border-[#FF2A55] bg-[#FF2A55]/10 px-4 py-3 text-sm text-[#ffb3c1]">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="bg-[#D4FF00] px-7 py-3.5 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10] shadow-[4px_4px_0_#050607] transition hover:-translate-y-0.5 hover:bg-[#e1ff4d] disabled:opacity-50"
          >
            {submitting ? "INITIALIZING ROOM..." : "CREATE MATCH LOBBY →"}
          </button>
        </div>
      </form>
    </div>
  );
}
