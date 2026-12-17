"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Match, MatchPlayer, PublicUser } from "@/types";

interface MatchSummaryItem {
  match: Match;
  players: MatchPlayer[];
  claimedCount: number;
  totalSquares: number;
}

const PREVIEW_SQUARES = [
  { coord: "A1", game: "HELLDIVERS 2", title: "Accidental Democracy", owner: "blue" },
  { coord: "B1", game: "ROCKET LEAGUE", title: "1v1 Overtime Win", owner: "coral" },
  { coord: "C1", game: "TERRARIA", title: "Open a Gold Chest", owner: "blue" },
  { coord: "A2", game: "PORTAL 2", title: "Co-op Betrayal", owner: null },
  { coord: "B2", game: "RISK OF RAIN 2", title: "Clear Teleporter", owner: "blue" },
  { coord: "C2", game: "HADES", title: "Pet Cerberus", owner: "coral" },
  { coord: "A3", game: "DEEP ROCK", title: "We're Rich!", owner: null },
  { coord: "B3", game: "LETHAL COMPANY", title: "Shovel Betrayal", owner: "coral" },
  { coord: "C3", game: "BORDERLANDS 3", title: "Tip Moxxi", owner: "blue" },
];

export default function HomePage() {
  const router = useRouter();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [matches, setMatches] = useState<MatchSummaryItem[]>([]);
  const [joinCode, setJoinCode] = useState("");
  const [loadingDemo, setLoadingDemo] = useState<string | null>(null);

  const loadData = async () => {
    const meRes = await fetch("/api/auth/me", { cache: "no-store" });
    if (meRes.ok) {
      const meData = (await meRes.json()) as { user: PublicUser | null };
      setUser(meData.user);
      if (meData.user) {
        const mRes = await fetch("/api/matches", { cache: "no-store" });
        if (mRes.ok) {
          const mData = (await mRes.json()) as { matches: MatchSummaryItem[] };
          setMatches(mData.matches);
        }
      } else {
        setMatches([]);
      }
    }
  };

  useEffect(() => {
    void loadData();
    const onAuthChange = () => void loadData();
    window.addEventListener("sc-auth-changed", onAuthChange);
    return () => window.removeEventListener("sc-auth-changed", onAuthChange);
  }, []);

  const signInDemo = async (persona: "alex" | "sam") => {
    setLoadingDemo(persona);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      if (res.ok) {
        window.dispatchEvent(new Event("sc-auth-changed"));
        await loadData();
      }
    } finally {
      setLoadingDemo(null);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (clean.length >= 4) {
      router.push(`/match/${clean}`);
    }
  };

  return (
    <div className="space-y-14">
      {/* Editorial Broadcast Hero */}
      <section className="grid gap-10 border-b border-[#2B2F36] pb-12 lg:grid-cols-12 lg:items-start">
        <div className="space-y-6 lg:col-span-7">
          <div className="inline-flex items-center gap-2 border border-[#2B2F36] bg-[#15171A] px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-[#D4FF00]">
            <span>● HEAD-TO-HEAD</span>
            <span className="text-[#414752]">/</span>
            <span className="text-[#9A9E9C]">NO STEAM LOGIN REQUIRED</span>
          </div>

          <h1 className="font-display text-6xl font-extrabold uppercase leading-[0.9] tracking-tight text-[#F4F1EA] sm:text-7xl lg:text-[84px]">
            RACE YOUR{" "}
            <span className="text-[#D4FF00]">SHARED BACKLOG.</span>
            <br />
            LOCK OUT YOUR RIVAL.
          </h1>

          <p className="max-w-xl text-base leading-relaxed text-[#9A9E9C]">
            Paste your public <strong className="text-[#F4F1EA]">Steam</strong>{" "}
            profile link and <strong className="text-[#F4F1EA]">Epic Games</strong>{" "}
            list to match overlapping titles. Vote on games, spin the case reel,
            and battle across a{" "}
            <strong className="text-[#F4F1EA]">1-hour blitz</strong>,{" "}
            <strong className="text-[#F4F1EA]">2–3 hour session</strong>, or{" "}
            <strong className="text-[#F4F1EA]">weekly showdown</strong>.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            {user ? (
              <>
                <Link
                  href="/lobby/new"
                  className="bg-[#D4FF00] px-6 py-3 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10] shadow-[4px_4px_0_#050607] transition hover:-translate-y-0.5 hover:bg-[#e1ff4d]"
                >
                  Create Match →
                </Link>
                <Link
                  href="/library"
                  className="border border-[#414752] bg-[#15171A] px-5 py-3 text-xs font-bold uppercase tracking-widest text-[#F4F1EA] transition hover:border-[#F4F1EA]"
                >
                  My Library
                </Link>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new Event("sc-open-auth-modal"))
                  }
                  className="bg-[#D4FF00] px-6 py-3 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10] shadow-[4px_4px_0_#050607] transition hover:-translate-y-0.5 hover:bg-[#e1ff4d]"
                >
                  Sign In / Sign Up →
                </button>
                <button
                  type="button"
                  disabled={loadingDemo !== null}
                  onClick={() => signInDemo("alex")}
                  className="border border-[#00D2FF]/60 bg-[#15171A] px-4 py-3 font-mono text-xs font-bold uppercase text-[#00D2FF] transition hover:bg-[#00D2FF] hover:text-[#0D0E10]"
                >
                  {loadingDemo === "alex" ? "LOADING..." : "DEMO P1: ALEX"}
                </button>
                <button
                  type="button"
                  disabled={loadingDemo !== null}
                  onClick={() => signInDemo("sam")}
                  className="border border-[#FF4D2E]/60 bg-[#15171A] px-4 py-3 font-mono text-xs font-bold uppercase text-[#FF4D2E] transition hover:bg-[#FF4D2E] hover:text-[#0D0E10]"
                >
                  {loadingDemo === "sam" ? "LOADING..." : "DEMO P2: SAM"}
                </button>
              </>
            )}
          </div>

          {/* Join Match Code Console */}
          <form
            onSubmit={handleJoinSubmit}
            className="flex max-w-md items-stretch pt-2"
          >
            <div className="flex items-center border border-r-0 border-[#2B2F36] bg-[#15171A] px-3 font-mono text-[10px] uppercase tracking-widest text-[#7D828A]">
              CODE
            </div>
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="K7X9MP"
              maxLength={8}
              className="flex-1 border border-[#2B2F36] bg-[#0D0E10] px-3.5 py-2.5 font-mono text-sm uppercase tracking-[0.2em] text-[#F4F1EA] placeholder:text-[#414752] focus:border-[#D4FF00] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 border border-l-0 border-[#2B2F36] bg-[#1C1F24] px-4 text-xs font-bold uppercase tracking-wider text-[#F4F1EA] transition hover:bg-[#D4FF00] hover:text-[#0D0E10]"
            >
              Join
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {/* Tactical Broadcast Preview Board */}
        <div className="lg:col-span-5">
          <div className="panel-hard bg-scanlines p-4">
            <div className="mb-3 flex items-center justify-between border-b border-[#2B2F36] pb-2.5 font-mono text-[11px]">
              <span className="font-bold uppercase tracking-widest text-[#F4F1EA]">
                FEED // 3×3 LOCKOUT
              </span>
              <div className="flex items-center gap-3">
                <span className="font-bold text-[#00D2FF]">ALEX 04</span>
                <span className="text-[#414752]">:</span>
                <span className="font-bold text-[#FF4D2E]">SAM 03</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {PREVIEW_SQUARES.map((sq, idx) => {
                const isWin = idx === 0 || idx === 4 || idx === 8;
                return (
                  <div
                    key={sq.coord}
                    className={`relative flex min-h-[92px] flex-col justify-between border p-2.5 ${
                      sq.owner === "blue"
                        ? "border-[#00D2FF] bg-[#00D2FF]/15"
                        : sq.owner === "coral"
                        ? "border-[#FF4D2E] bg-[#FF4D2E]/15"
                        : "border-[#2B2F36] bg-[#0D0E10]"
                    } ${isWin ? "outline outline-2 outline-[#D4FF00] -outline-offset-2" : ""}`}
                  >
                    <div className="flex items-center justify-between font-mono text-[9px] text-[#7D828A]">
                      <span>{sq.coord}</span>
                      {isWin && (
                        <span className="font-bold text-[#D4FF00]">WIN</span>
                      )}
                    </div>
                    <div>
                      <div className="truncate font-mono text-[9px] uppercase text-[#9A9E9C]">
                        {sq.game}
                      </div>
                      <div className="mt-0.5 text-xs font-bold leading-tight text-[#F4F1EA]">
                        {sq.title}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-[#7D828A]">
              <span>LINE A1–B2–C3 LOCKED</span>
              <span className="text-[#D4FF00]">100% SHARED TITLES</span>
            </div>
          </div>
        </div>
      </section>

      {/* Numbered Architectural Rules Strip (No generic floating cards!) */}
      <section className="grid gap-8 border-b border-[#2B2F36] pb-12 sm:grid-cols-3">
        <div className="space-y-2 border-l-2 border-[#D4FF00] pl-4">
          <div className="font-mono text-xs font-bold text-[#D4FF00]">01 // TRUST</div>
          <h3 className="font-display text-2xl font-bold uppercase text-[#F4F1EA]">
            Public Profile Scrape
          </h3>
          <p className="text-sm leading-relaxed text-[#9A9E9C]">
            Sign in with Email or Google—never hand over your Steam password.
            Paste your public Steam URL plus Epic imports to build your shared
            pool.
          </p>
        </div>

        <div className="space-y-2 border-l-2 border-[#00D2FF] pl-4">
          <div className="font-mono text-xs font-bold text-[#00D2FF]">02 // DRAFT</div>
          <h3 className="font-display text-2xl font-bold uppercase text-[#F4F1EA]">
            Vote, Spin &amp; Veto
          </h3>
          <p className="text-sm leading-relaxed text-[#9A9E9C]">
            Mutual agreement auto-picks your game; split votes trigger a CS:GO
            case opening spin with 1-in-4 razor-edge near-misses and board
            vetoes.
          </p>
        </div>

        <div className="space-y-2 border-l-2 border-[#FF4D2E] pl-4">
          <div className="font-mono text-xs font-bold text-[#FF4D2E]">03 // PROOF</div>
          <h3 className="font-display text-2xl font-bold uppercase text-[#F4F1EA]">
            Screenshot or Honor
          </h3>
          <p className="text-sm leading-relaxed text-[#9A9E9C]">
            Play strict with instant{" "}
            <kbd className="border border-[#2B2F36] bg-[#15171A] px-1.5 py-0.5 font-mono text-[11px] text-[#F4F1EA]">
              Ctrl+V
            </kbd>{" "}
            screenshot uploads or relaxed on the Honor System—with live rival
            disputes and Discord webhooks.
          </p>
        </div>
      </section>

      {/* Active & Recent Matches */}
      {user && (
        <section className="space-y-4">
          <div className="flex items-end justify-between border-b border-[#2B2F36] pb-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#7D828A]">
                MATCH LOG
              </div>
              <h2 className="font-display text-3xl font-extrabold uppercase text-[#F4F1EA]">
                Your Active &amp; Past Rooms
              </h2>
            </div>
            <Link
              href="/lobby/new"
              className="font-mono text-xs font-bold uppercase tracking-wider text-[#D4FF00] hover:underline"
            >
              + Create Match
            </Link>
          </div>

          {matches.length === 0 ? (
            <div className="border border-dashed border-[#2B2F36] bg-[#15171A]/50 p-10 text-center">
              <p className="text-sm text-[#9A9E9C]">
                No matches yet. Spin up a room and invite a friend (or test solo
                with the built-in Demo Rival).
              </p>
              <Link
                href="/lobby/new"
                className="mt-4 inline-block bg-[#D4FF00] px-5 py-2.5 text-xs font-extrabold uppercase tracking-widest text-[#0D0E10]"
              >
                Create First Match →
              </Link>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matches.map(({ match, players, claimedCount, totalSquares }) => (
                <Link
                  key={match.id}
                  href={`/match/${match.inviteCode}`}
                  className="panel-hard group flex flex-col justify-between p-4 transition hover:border-[#D4FF00]"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-base font-bold tracking-[0.18em] text-[#D4FF00]">
                        {match.inviteCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          match.status === "active"
                            ? "bg-[#D4FF00] text-[#0D0E10]"
                            : match.status === "completed"
                            ? "border border-[#414752] text-[#F4F1EA]"
                            : "bg-[#1C1F24] text-[#9A9E9C]"
                        }`}
                      >
                        {match.status}
                      </span>
                    </div>
                    <div className="font-display mt-2 text-xl font-bold uppercase text-[#F4F1EA]">
                      {match.gridSize}×{match.gridSize} {match.ruleset} ·{" "}
                      {match.durationPreset}
                    </div>
                    <div className="mt-1 font-mono text-xs text-[#9A9E9C]">
                      {players
                        .map((p) => `${p.displayName} (${p.score})`)
                        .join(" vs ")}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-[#2B2F36] pt-2.5 font-mono text-[11px] text-[#7D828A]">
                    <span>
                      {totalSquares > 0
                        ? `${claimedCount}/${totalSquares} LOCKED`
                        : "IN LOBBY"}
                    </span>
                    <span className="font-bold text-[#F4F1EA] transition group-hover:text-[#D4FF00]">
                      ENTER →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
