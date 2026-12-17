"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Handshake,
  Pause,
  Play,
  RefreshCw,
  Swords,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import type { BoardSquare, MatchDetailPayload } from "@/types";
import { ClaimProofModal } from "@/components/ClaimProofModal";
import { MatchReplayStage } from "@/components/MatchReplayStage";
import { RngSpinnerStage } from "@/components/RngSpinnerStage";
import { formatElapsed } from "@/lib/replay-commentary";

const COL_LETTERS = ["A", "B", "C", "D", "E", "F"];

function formatRemaining(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hhmmss = [hrs, mins, secs]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return days > 0 ? `${days}D ${hhmmss}` : hhmmss;
}

export default function MatchPage() {
  const params = useParams<{ id: string }>();
  const matchIdOrCode = params?.id;

  const [data, setData] = useState<MatchDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [activeSquare, setActiveSquare] = useState<BoardSquare | null>(null);
  const [gameFilter, setGameFilter] = useState<string>("all");
  const [lightboxProofUrl, setLightboxProofUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchMatch = useCallback(async () => {
    if (!matchIdOrCode) return;
    try {
      const res = await fetch(`/api/matches/${matchIdOrCode}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(errBody.error ?? "Match not found.");
        return;
      }
      const payload = (await res.json()) as MatchDetailPayload;
      setData(payload);
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [matchIdOrCode]);

  useEffect(() => {
    void fetchMatch();
    const onAuthChange = () => void fetchMatch();
    window.addEventListener("sc-auth-changed", onAuthChange);
    return () => window.removeEventListener("sc-auth-changed", onAuthChange);
  }, [fetchMatch]);

  useEffect(() => {
    if (!data?.match.id) return;
    const es = new EventSource(`/api/matches/${data.match.id}/events`);
    es.addEventListener("connected", () => setSseConnected(true));
    es.addEventListener("update", () => {
      void fetchMatch();
    });
    es.onerror = () => setSseConnected(false);
    return () => {
      es.close();
      setSseConnected(false);
    };
  }, [data?.match.id, fetchMatch]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const match = data?.match;
  const players = data?.players ?? [];
  const squares = data?.squares ?? [];
  const sharedGames = data?.sharedGames ?? [];
  const rivalNonSteamGames = data?.rivalNonSteamGames ?? [];
  const events = data?.events ?? [];
  const currentUserId = data?.currentUserId ?? null;

  const meInMatch = players.find((p) => p.userId === currentUserId);
  const rivalInMatch = players.find((p) => p.userId !== currentUserId);
  const player1 = players[0];
  const player2 = players[1];

  const votesByUser = match?.gameVotesByUser ?? {};
  const myVotes = currentUserId ? (votesByUser[currentUserId] ?? []) : [];
  const rivalVotes = rivalInMatch
    ? (votesByUser[rivalInMatch.userId] ?? [])
    : [];

  const isAllAnyGame = (match?.anyGameRatioPct ?? 0) === 100;
  const requiredVoteCount = isAllAnyGame
    ? 0
    : match?.gameSpread === "single"
    ? 1
    : match?.gameSpread === "playlist"
    ? Math.min(5, sharedGames.length)
    : 0;

  const isSingleAgreed =
    !isAllAnyGame &&
    match?.gameSpread === "single" &&
    myVotes.length === 1 &&
    rivalVotes.length === 1 &&
    myVotes[0] === rivalVotes[0];

  const canReadyInLobby =
    players.length >= 2 &&
    Boolean(meInMatch) &&
    (isAllAnyGame ||
      (sharedGames.length > 0 &&
        (match?.gameSpread === "chaos" ||
          myVotes.length === requiredVoteCount)));

  const boardGames = useMemo(() => {
    const map = new Map<string, string>();
    for (const sq of squares) {
      map.set(sq.canonicalGameId ?? "__ANY_GAME__", sq.gameTitle);
    }
    return Array.from(map.entries());
  }, [squares]);

  const myUsedAnyGameTitles = useMemo(() => {
    if (!currentUserId) return [];
    return squares
      .filter(
        (s) =>
          s.isAnyGame &&
          s.claimedByUserId === currentUserId &&
          s.status !== "open" &&
          s.claimedGameTitle &&
          s.id !== activeSquare?.id
      )
      .map((s) => s.claimedGameTitle!);
  }, [squares, currentUserId, activeSquare?.id]);

  const copyInviteLink = async () => {
    if (!match) return;
    const url = `${window.location.origin}/match/${match.inviteCode}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleJoin = async (addDemoRival = false) => {
    if (!match) return;
    setBusyAction(addDemoRival ? "demo-rival" : "join");
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addDemoRival }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not join match.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmRivalNonSteam = async (canonicalGameId: string) => {
    if (!match) return;
    setBusyAction(`confirm-${canonicalGameId}`);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/confirm-game`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ canonicalGameId }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not confirm non-Steam game.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleVote = async (gameId: string) => {
    if (!match) return;
    setBusyAction(`vote-${gameId}`);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gameId }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not update vote.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearMyVotes = async () => {
    if (!match) return;
    setBusyAction("clear-votes");
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearAll: true }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (res.ok) setData(body);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRematch = async () => {
    if (!match) return;
    setBusyAction("rematch");
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/generate`, {
        method: "POST",
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not start rematch.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleVeto = async (squareId: string) => {
    if (!match) return;
    setBusyAction(`veto-${squareId}`);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/veto`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ squareId }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Veto failed.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleReadyAction = async (
    action: "toggle_ready" | "pause" | "resume"
  ) => {
    if (!match) return;
    setBusyAction(action);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${match.id}/ready`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await res.json()) as MatchDetailPayload & { error?: string };
      if (!res.ok) {
        setError(body.error ?? "Could not update ready state.");
      } else {
        setData(body);
      }
    } finally {
      setBusyAction(null);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center font-mono text-xs uppercase tracking-widest text-[#7D828A]">
        Connecting to match room...
      </div>
    );
  }

  if (!match) {
    return (
      <div className="border border-[#FF2A55] bg-[#FF2A55]/10 p-8 text-center text-sm text-[#ffb3c1]">
        {error ?? "Match not found."}
      </div>
    );
  }

  const remainingMs = match.endsAt
    ? new Date(match.endsAt).getTime() - nowMs
    : match.durationSeconds * 1000;
  const winner = players.find((p) => p.userId === match.winnerUserId);
  const winningSet = new Set(match.winningLine ?? []);
  const proofGallery = squares.filter((s) => s.proofUrl);

  const stageSteps = [
    { key: "lobby", code: "01", label: "VOTE" },
    ...(match.gameSpread !== "chaos"
      ? [{ key: "rolling", code: "02", label: "RNG SPIN" }]
      : []),
    ...(match.vetoesPerPlayer > 0
      ? [
          {
            key: "veto",
            code: match.gameSpread !== "chaos" ? "03" : "02",
            label: "BAN PHASE",
          },
        ]
      : []),
    {
      key: "active",
      code: `0${
        1 +
        (match.gameSpread !== "chaos" ? 1 : 0) +
        (match.vetoesPerPlayer > 0 ? 1 : 0) +
        1
      }`,
      label: "LIVE RACE",
    },
  ];

  const activeStageIndex = stageSteps.findIndex((s) =>
    match.status === "paused" || match.status === "completed"
      ? s.key === "active"
      : s.key === match.status
  );

  return (
    <div className="space-y-6">
      {/* Broadcast Telemetry Header */}
      <div className="panel-hard flex flex-wrap items-center justify-between gap-4 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-[#D4FF00] px-3 py-1 font-mono text-sm font-extrabold tracking-[0.2em] text-[#0D0E10]">
            {match.inviteCode}
          </div>
          <button
            type="button"
            onClick={copyInviteLink}
            className="inline-flex items-center gap-1.5 border border-[#2B2F36] bg-[#0D0E10] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#F4F1EA] hover:border-[#D4FF00]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#D4FF00]" />
                COPIED
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                INVITE LINK
              </>
            )}
          </button>

          <span className="border-l border-[#2B2F36] pl-3 font-mono text-[11px] uppercase text-[#9A9E9C]">
            {match.gridSize}×{match.gridSize} {match.ruleset} ·{" "}
            {match.durationPreset} · {match.gameSpread} ·{" "}
            {match.proofMode === "honor" ? "HONOR" : "PROOF REQ"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 font-mono text-[11px] uppercase ${
              sseConnected ? "text-[#D4FF00]" : "text-[#62676C]"
            }`}
          >
            <span
              className={`h-2 w-2 ${
                sseConnected ? "animate-pulse bg-[#D4FF00]" : "bg-[#414752]"
              }`}
            />
            {sseConnected ? "LIVE" : "SYNCING"}
          </span>

          {(match.status === "active" || match.status === "paused") && (
            <>
              <div className="border border-[#414752] bg-[#0D0E10] px-3.5 py-1 font-mono text-sm font-bold tabular-nums text-[#F4F1EA]">
                {match.status === "paused"
                  ? "PAUSED"
                  : formatRemaining(remainingMs)}
              </div>

              {meInMatch && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() =>
                    handleReadyAction(
                      match.status === "paused" ? "resume" : "pause"
                    )
                  }
                  className="inline-flex items-center gap-1 border border-[#2B2F36] bg-[#1C1F24] px-3 py-1 font-mono text-[11px] font-bold uppercase text-[#F4F1EA] hover:border-[#D4FF00]"
                >
                  {match.status === "paused" ? (
                    <>
                      <Play className="h-3 w-3" /> RESUME
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3" /> PAUSE
                    </>
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Numbered Stage Stepper */}
      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center">
        {stageSteps.map((step, i) => {
          const done = i < activeStageIndex;
          const current = i === activeStageIndex;
          return (
            <div
              key={step.key}
              className={`flex items-center gap-2 border px-3 py-1.5 font-mono text-[11px] font-bold uppercase ${
                current
                  ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#D4FF00]"
                  : done
                  ? "border-[#2B2F36] bg-[#15171A] text-[#F4F1EA]"
                  : "border-[#2B2F36] bg-[#0D0E10] text-[#555A62]"
              }`}
            >
              <span className="opacity-60">{step.code}</span>
              <span>{step.label}</span>
              {done && <Check className="h-3 w-3 text-[#D4FF00]" />}
            </div>
          );
        })}
      </div>

      {error && (
        <div className="border border-[#FF2A55] bg-[#FF2A55]/15 px-4 py-3 text-sm text-[#ffb3c1]">
          {error}
        </div>
      )}

      {/* Broadcast Scoreboard HUD */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Player 1 */}
        <div className="panel-hard flex items-center justify-between border-l-4 border-l-[#00D2FF] px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="bg-[#00D2FF] px-2.5 py-1 font-mono text-xs font-black text-[#0D0E10]">
              P1
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#F4F1EA]">
                <span>{player1?.displayName ?? "WAITING FOR HOST"}</span>
                {player1?.userId === currentUserId && (
                  <span className="bg-[#1C1F24] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#00D2FF]">
                    YOU
                  </span>
                )}
              </div>
              <div className="font-mono text-[11px] text-[#9A9E9C]">
                {match.status === "lobby" ||
                match.status === "rolling" ||
                match.status === "veto" ? (
                  <span className={player1?.isReady ? "text-[#D4FF00]" : ""}>
                    {player1?.isReady ? "READY ✓" : "NOT READY"}
                    {match.status === "veto"
                      ? ` · ${player1?.vetoesRemaining ?? 0} BANS`
                      : match.status === "lobby" && requiredVoteCount > 0
                      ? ` · VOTES ${(votesByUser[player1?.userId ?? ""] ?? []).length}/${requiredVoteCount}`
                      : ""}
                  </span>
                ) : (
                  "CYAN TEAM"
                )}
              </div>
            </div>
          </div>
          <div className="font-display text-4xl font-extrabold tabular-nums text-[#00D2FF]">
            {String(player1?.score ?? 0).padStart(2, "0")}
          </div>
        </div>

        {/* Player 2 */}
        <div className="panel-hard flex items-center justify-between border-l-4 border-l-[#FF4D2E] px-4 py-3">
          {player2 ? (
            <>
              <div className="flex items-center gap-3">
                <div className="bg-[#FF4D2E] px-2.5 py-1 font-mono text-xs font-black text-[#0D0E10]">
                  P2
                </div>
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#F4F1EA]">
                    <span>{player2.displayName}</span>
                    {player2.userId === currentUserId && (
                      <span className="bg-[#1C1F24] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#FF4D2E]">
                        YOU
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-[#9A9E9C]">
                    {match.status === "lobby" ||
                    match.status === "rolling" ||
                    match.status === "veto" ? (
                      <span className={player2.isReady ? "text-[#D4FF00]" : ""}>
                        {player2.isReady ? "READY ✓" : "NOT READY"}
                        {match.status === "veto"
                          ? ` · ${player2.vetoesRemaining} BANS`
                          : match.status === "lobby" && requiredVoteCount > 0
                          ? ` · VOTES ${(votesByUser[player2.userId] ?? []).length}/${requiredVoteCount}`
                          : ""}
                      </span>
                    ) : (
                      "VERMILION TEAM"
                    )}
                  </div>
                </div>
              </div>
              <div className="font-display text-4xl font-extrabold tabular-nums text-[#FF4D2E]">
                {String(player2.score).padStart(2, "0")}
              </div>
            </>
          ) : (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-xs uppercase text-[#9A9E9C]">
                <Users className="h-4 w-4 text-[#FF4D2E]" />
                WAITING FOR RIVAL...
              </div>
              <div className="flex items-center gap-2">
                {!meInMatch && currentUserId && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleJoin(false)}
                    className="inline-flex items-center gap-1.5 bg-[#FF4D2E] px-3 py-1.5 font-mono text-xs font-extrabold uppercase text-[#0D0E10]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    JOIN AS P2
                  </button>
                )}
                {meInMatch && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleJoin(true)}
                    className="inline-flex items-center gap-1.5 border border-[#FF4D2E] bg-[#FF4D2E]/15 px-3 py-1.5 font-mono text-xs font-bold uppercase text-[#FF4D2E] hover:bg-[#FF4D2E] hover:text-[#0D0E10]"
                  >
                    <Swords className="h-3.5 w-3.5" />
                    {busyAction === "demo-rival"
                      ? "ADDING..."
                      : "ADD DEMO RIVAL"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* =================================================================== */}
      {/* STAGE 1: LOBBY VOTING                                               */}
      {/* =================================================================== */}
      {match.status === "lobby" && (
        <div className="panel-hard space-y-5 p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-[#2B2F36] pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4FF00]">
                STAGE 01 // SHARED LIBRARY BALLOT
              </div>
              <h2 className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
                {isAllAnyGame
                  ? "100% ANY-GAME MATCH"
                  : players.length < 2
                  ? `HOST LIBRARY PREVIEW (${sharedGames.length} GAMES)`
                  : match.gameSpread === "single"
                  ? "PICK 1 SHARED GAME"
                  : match.gameSpread === "playlist"
                  ? `VOTE ON ${requiredVoteCount} SHARED GAMES`
                  : `FULL CHAOS — ${sharedGames.length} SHARED GAMES`}
              </h2>
              <p className="mt-0.5 text-xs text-[#9A9E9C]">
                {isAllAnyGame
                  ? "Every square can be completed in ANY game of your choosing (no repeating games!). Both players Ready Up to generate the board."
                  : match.gameSpread === "single"
                  ? isSingleAgreed
                    ? "Mutual match! Ready up to lock this game immediately (no RNG spin needed)."
                    : "Pick 1 shared game each. Agree on the same game to auto-pick; split picks trigger the CS:GO Case Opening spin."
                  : match.gameSpread === "playlist"
                  ? `Vote for ${requiredVoteCount} shared titles. Mutual picks auto-lock into the playlist; RNG fills the remaining slots.`
                  : "All shared titles enter the board pool. Both players must Ready Up to generate."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {players.length >= 2 && meInMatch && requiredVoteCount > 0 && (
                <>
                  <span
                    className={`border px-3 py-2 font-mono text-xs font-bold uppercase ${
                      myVotes.length === requiredVoteCount
                        ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#D4FF00]"
                        : "border-[#2B2F36] bg-[#0D0E10] text-[#9A9E9C]"
                    }`}
                  >
                    VOTES {myVotes.length}/{requiredVoteCount}
                  </span>
                  {myVotes.length > 0 && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleClearMyVotes}
                      className="border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 font-mono text-xs font-bold uppercase text-[#9A9E9C] hover:text-[#F4F1EA]"
                    >
                      Clear
                    </button>
                  )}
                </>
              )}

              {meInMatch && (
                <button
                  type="button"
                  disabled={
                    busyAction !== null ||
                    (!meInMatch.isReady && !canReadyInLobby)
                  }
                  onClick={() => handleReadyAction("toggle_ready")}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    meInMatch.isReady
                      ? "border border-[#FF4D2E] bg-[#FF4D2E]/15 text-[#FF4D2E] hover:bg-[#FF4D2E]/25"
                      : "bg-[#D4FF00] text-[#0D0E10] shadow-[3px_3px_0_#050607] hover:bg-[#e1ff4d]"
                  }`}
                >
                  {meInMatch.isReady ? (
                    <>
                      <XCircle className="h-4 w-4" />
                      {busyAction === "toggle_ready"
                        ? "UPDATING..."
                        : "UNREADY (WAITING)"}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      {busyAction === "toggle_ready"
                        ? "READYING..."
                        : isSingleAgreed
                        ? "READY · AUTO-PICK →"
                        : match.gameSpread === "single"
                        ? "READY TO SPIN CASE →"
                        : match.gameSpread === "playlist"
                        ? "READY FOR DRAFT →"
                        : "READY TO BUILD →"}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Rival's Non-Steam Games — Manual Confirmation Strip */}
          {rivalNonSteamGames.length > 0 && meInMatch && (
            <div className="border border-[#D4FF00]/50 bg-[#D4FF00]/5 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#D4FF00]">
                    NON-STEAM GAMES FROM {rivalNonSteamGames[0].ownerDisplayName}
                  </div>
                  <p className="mt-0.5 text-xs text-[#9A9E9C]">
                    Own any of these? Click{" "}
                    <strong className="text-[#F4F1EA]">I Own This Too</strong>{" "}
                    to add it to your shared match pool.
                  </p>
                </div>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {rivalNonSteamGames.map((item) => (
                  <div
                    key={item.game.id}
                    className="flex items-center justify-between gap-2 border border-[#2B2F36] bg-[#0D0E10] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#F4F1EA]">
                        {item.game.title}
                      </div>
                      <div className="font-mono text-[10px] uppercase text-[#9A9E9C]">
                        {item.platformLabel ?? "Non-Steam"}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction === `confirm-${item.game.id}`}
                      onClick={() => handleConfirmRivalNonSteam(item.game.id)}
                      className="shrink-0 bg-[#D4FF00] px-2.5 py-1.5 font-mono text-[10px] font-extrabold uppercase text-[#0D0E10] hover:bg-[#e1ff4d] disabled:opacity-40"
                    >
                      {busyAction === `confirm-${item.game.id}`
                        ? "ADDING..."
                        : "✓ I OWN THIS"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {sharedGames.length === 0 ? (
            <div className="border border-dashed border-[#2B2F36] p-8 text-center text-sm text-[#9A9E9C]">
              No shared games yet. Link your public Steam profile or add Epic
              games in <strong>Library</strong>.
            </div>
          ) : (
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {sharedGames.map((sg) => {
                const votedByMe = myVotes.includes(sg.game.id);
                const votedByRival = rivalVotes.includes(sg.game.id);
                const bothVoted = votedByMe && votedByRival;
                const votingEnabled =
                  players.length >= 2 &&
                  Boolean(meInMatch) &&
                  match.gameSpread !== "chaos";

                return (
                  <button
                    key={sg.game.id}
                    type="button"
                    disabled={
                      !votingEnabled || busyAction === `vote-${sg.game.id}`
                    }
                    onClick={() => handleToggleVote(sg.game.id)}
                    className={`flex items-center gap-3 border p-2.5 text-left transition ${
                      bothVoted
                        ? "border-[#D4FF00] bg-[#D4FF00]/12"
                        : votedByMe
                        ? "border-[#00D2FF] bg-[#00D2FF]/12"
                        : votedByRival
                        ? "border-[#FF4D2E]/70 bg-[#FF4D2E]/10"
                        : "border-[#2B2F36] bg-[#0D0E10] hover:border-[#414752]"
                    } ${!votingEnabled ? "cursor-default" : ""}`}
                  >
                    {sg.game.coverUrl ? (
                      <img
                        src={sg.game.coverUrl}
                        alt={sg.game.title}
                        className="h-11 w-20 shrink-0 border border-[#2B2F36] bg-[#15171A] object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-20 shrink-0 items-center justify-center border border-[#2B2F36] bg-[#15171A] font-mono text-[10px] font-bold text-[#62676C]">
                        GAME
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-bold text-[#F4F1EA]">
                        {sg.game.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-[9px] uppercase">
                        {bothVoted && (
                          <span className="bg-[#D4FF00] px-1.5 py-0.5 font-black text-[#0D0E10]">
                            AGREED · AUTO-PICK
                          </span>
                        )}
                        {votedByMe && !bothVoted && (
                          <span className="bg-[#00D2FF] px-1.5 py-0.5 font-bold text-[#0D0E10]">
                            YOUR PICK
                          </span>
                        )}
                        {votedByRival && !bothVoted && (
                          <span className="bg-[#FF4D2E] px-1.5 py-0.5 font-bold text-[#0D0E10]">
                            RIVAL PICK
                          </span>
                        )}
                        <span className="text-[#7D828A]">
                          {sg.isCrossStore
                            ? "STEAM ↔ EPIC"
                            : sg.player1Source === "steam"
                            ? "STEAM"
                            : "EPIC"}
                        </span>
                      </div>
                    </div>

                    {votingEnabled && (
                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
                          bothVoted
                            ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                            : votedByMe
                            ? "border-[#00D2FF] bg-[#00D2FF] text-[#0D0E10]"
                            : "border-[#2B2F36]"
                        }`}
                      >
                        {votedByMe && <Check className="h-3.5 w-3.5" />}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 2: RNG CASE OPENING / PLAYLIST DRAFT                          */}
      {/* =================================================================== */}
      {match.status === "rolling" && match.rngRoll && (
        <RngSpinnerStage
          roll={match.rngRoll}
          sharedGames={sharedGames}
          players={players}
          gameVotesByUser={votesByUser}
          currentUserId={currentUserId}
          busy={busyAction !== null}
          onToggleReady={() => void handleReadyAction("toggle_ready")}
        />
      )}

      {/* =================================================================== */}
      {/* STAGE 3: PRE-MATCH VETO (BAN) PHASE — HAZARD STRIPED                */}
      {/* =================================================================== */}
      {match.status === "veto" && (
        <div className="bg-hazard-red flex flex-wrap items-center justify-between gap-4 border-2 border-[#FF2A55] p-4 shadow-[4px_4px_0_#050607]">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center bg-[#FF2A55] text-white">
              <Ban className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-2xl font-extrabold uppercase leading-none text-[#F4F1EA]">
                  Pre-Match Veto (Ban) Phase
                </h2>
                <span className="bg-[#FF2A55] px-2 py-0.5 font-mono text-[10px] font-black uppercase text-white">
                  CLICK = BAN &amp; REPLACE
                </span>
              </div>
              <p className="mt-1 text-xs text-[#f4d7dd]">
                Clicking any tile <strong>BANS and swaps it out</strong> (it
                does <em>not</em> select or claim it). You have{" "}
                <strong className="font-mono text-white">
                  {meInMatch?.vetoesRemaining ?? 0} BANS LEFT
                </strong>
                . Leave tiles untouched to keep them, then both players Ready
                Up!
              </p>
            </div>
          </div>

          {meInMatch && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => handleReadyAction("toggle_ready")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider transition disabled:opacity-40 ${
                meInMatch.isReady
                  ? "border border-[#FF4D2E] bg-[#0D0E10] text-[#FF4D2E]"
                  : "bg-[#D4FF00] text-[#0D0E10] shadow-[3px_3px_0_#050607] hover:bg-[#e1ff4d]"
              }`}
            >
              {meInMatch.isReady ? (
                <>
                  <XCircle className="h-4 w-4" />
                  UNREADY (WAITING)
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  KEEP BOARD &amp; READY UP →
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* WINNER BANNER                                                       */}
      {/* =================================================================== */}
      {match.status === "completed" && (
        <div className="panel-hard flex flex-wrap items-center justify-between gap-4 border-2 border-[#D4FF00] p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center bg-[#D4FF00] text-[#0D0E10]">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4FF00]">
                FINAL RESULT // MATCH COMPLETE
              </div>
              <h2 className="font-display text-3xl font-extrabold uppercase text-[#F4F1EA]">
                {winner
                  ? `${winner.displayName} WINS BINGOUT`
                  : "MATCH COMPLETE"}
              </h2>
              <p className="font-mono text-xs text-[#9A9E9C]">
                {players.map((p) => `${p.displayName} ${p.score}`).join(" — ")}
                {proofGallery.length > 0 &&
                  ` · ${proofGallery.length} PROOF SCREENSHOTS`}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={handleRematch}
            className="inline-flex items-center gap-2 bg-[#D4FF00] px-5 py-2.5 font-mono text-xs font-extrabold uppercase text-[#0D0E10] shadow-[3px_3px_0_#050607] hover:bg-[#e1ff4d]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            REMATCH →
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* POST-MATCH ANIMATED TIMESTAMP REPLAY + COMMENTARY                   */}
      {/* =================================================================== */}
      {match.status === "completed" && squares.length > 0 && (
        <MatchReplayStage
          match={match}
          players={players}
          squares={squares}
          onOpenLightbox={(url) => setLightboxProofUrl(url)}
        />
      )}

      {/* =================================================================== */}
      {/* COORDINATE-STAMPED BINGO BOARD + TELEMETRY FEED                     */}
      {/* =================================================================== */}
      {squares.length > 0 &&
        match.status !== "lobby" &&
        match.status !== "rolling" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Board */}
            <div className="space-y-3 lg:col-span-8">
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => setGameFilter("all")}
                  className={`border px-2.5 py-1 font-bold uppercase ${
                    gameFilter === "all"
                      ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                      : "border-[#2B2F36] bg-[#15171A] text-[#9A9E9C] hover:text-[#F4F1EA]"
                  }`}
                >
                  ALL ({boardGames.length})
                </button>
                {boardGames.map(([gid, title]) => (
                  <button
                    key={gid}
                    type="button"
                    onClick={() => setGameFilter(gid)}
                    className={`border px-2.5 py-1 font-bold uppercase ${
                      gameFilter === gid
                        ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                        : "border-[#2B2F36] bg-[#15171A] text-[#9A9E9C] hover:text-[#F4F1EA]"
                    }`}
                  >
                    {title}
                  </button>
                ))}
              </div>

              <div
                className="grid gap-2"
                style={{
                  gridTemplateColumns: `repeat(${match.gridSize}, minmax(0, 1fr))`,
                }}
              >
                {squares.map((sq, idx) => {
                  const coord = `${COL_LETTERS[sq.colIndex] ?? sq.colIndex}${
                    sq.rowIndex + 1
                  }`;
                  const owner = players.find(
                    (p) => p.userId === sq.claimedByUserId
                  );
                  const isDimmed =
                    gameFilter !== "all" &&
                    (sq.canonicalGameId ?? "__ANY_GAME__") !== gameFilter;
                  const isWinningCell = winningSet.has(idx);
                  const isVetoMode = match.status === "veto";
                  const canVetoHere =
                    isVetoMode &&
                    Boolean(meInMatch) &&
                    (meInMatch?.vetoesRemaining ?? 0) > 0;

                  return (
                    <button
                      key={sq.id}
                      type="button"
                      disabled={
                        busyAction === `veto-${sq.id}` ||
                        (isVetoMode && !canVetoHere)
                      }
                      title={
                        isVetoMode
                          ? canVetoHere
                            ? `BAN & REPLACE "${sq.objectiveTitle}"`
                            : "No bans left"
                          : `${coord} — ${sq.objectiveTitle}`
                      }
                      onClick={() => {
                        if (isVetoMode) {
                          if (canVetoHere) void handleVeto(sq.id);
                        } else {
                          setActiveSquare(sq);
                        }
                      }}
                      className={`group relative flex min-h-[126px] flex-col justify-between overflow-hidden border p-3 text-left transition ${
                        isVetoMode
                          ? canVetoHere
                            ? "border-dashed border-[#414752] bg-[#15171A] hover:border-solid hover:border-[#FF2A55] hover:bg-[#2a1118]"
                            : "cursor-default border-[#2B2F36] bg-[#15171A]/75"
                          : sq.status === "disputed"
                          ? "border-[#FF2A55] bg-[#FF2A55]/15"
                          : owner?.color === "blue"
                          ? "border-[#00D2FF] bg-[#00D2FF]/18"
                          : owner?.color === "coral"
                          ? "border-[#FF4D2E] bg-[#FF4D2E]/18"
                          : "border-[#2B2F36] bg-[#15171A] hover:border-[#D4FF00] hover:bg-[#1C1F24]"
                      } ${
                        isWinningCell
                          ? "outline outline-2 outline-[#D4FF00] -outline-offset-2"
                          : ""
                      } ${isDimmed ? "opacity-25" : "opacity-100"}`}
                    >
                      {sq.gameCoverUrl && !owner && (
                        <div
                          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-[0.07] transition group-hover:opacity-[0.14]"
                          style={{ backgroundImage: `url(${sq.gameCoverUrl})` }}
                        />
                      )}

                      {canVetoHere && (
                        <div className="bg-hazard-red pointer-events-none absolute inset-0 z-20 flex items-center justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                          <span className="inline-flex items-center gap-1.5 bg-[#FF2A55] px-2.5 py-1.5 font-mono text-[11px] font-black uppercase text-white shadow-[3px_3px_0_#050607]">
                            <Ban className="h-3.5 w-3.5" />
                            BAN &amp; SWAP
                          </span>
                        </div>
                      )}

                      <div className="relative z-10 flex items-center justify-between gap-1 font-mono text-[10px]">
                        <span className="text-[#62676C]">{coord}</span>
                        {sq.isAnyGame ? (
                          <span className="bg-[#D4FF00] px-1.5 py-0.5 text-[9px] font-black uppercase text-[#0D0E10]">
                            ANY GAME
                          </span>
                        ) : (
                          <span className="truncate uppercase text-[#00D2FF]">
                            {sq.gameTitle}
                          </span>
                        )}
                      </div>

                      <div className="relative z-10 my-2">
                        <div
                          className={`text-sm font-bold leading-snug text-[#F4F1EA] sm:text-[15px] ${
                            canVetoHere
                              ? "group-hover:text-[#ffb3c1] group-hover:line-through"
                              : ""
                          }`}
                        >
                          {sq.objectiveTitle}
                        </div>
                        {sq.isAnyGame && sq.claimedGameTitle && (
                          <div className="mt-1 font-mono text-[10px] font-bold uppercase text-[#D4FF00]">
                            VIA: {sq.claimedGameTitle}
                          </div>
                        )}
                      </div>

                      <div className="relative z-10 flex items-center justify-between gap-1 pt-1 font-mono text-[9px] uppercase">
                        {isVetoMode ? (
                          canVetoHere ? (
                            <span className="inline-flex items-center gap-1 bg-[#FF2A55]/20 px-1.5 py-0.5 font-bold text-[#FF2A55]">
                              <Ban className="h-2.5 w-2.5" />
                              {busyAction === `veto-${sq.id}`
                                ? "BANNING..."
                                : "BAN"}
                            </span>
                          ) : (
                            <span className="text-[#62676C]">0 BANS</span>
                          )
                        ) : sq.status === "disputed" ? (
                          <span className="inline-flex items-center gap-1 bg-[#FF2A55] px-1.5 py-0.5 font-bold text-white">
                            <AlertTriangle className="h-2.5 w-2.5" /> DISPUTED
                          </span>
                        ) : owner ? (
                          <span
                            className={`truncate px-1.5 py-0.5 font-extrabold ${
                              owner.color === "blue"
                                ? "bg-[#00D2FF] text-[#0D0E10]"
                                : "bg-[#FF4D2E] text-[#0D0E10]"
                            }`}
                          >
                            {owner.displayName}
                          </span>
                        ) : match.proofMode === "honor" ? (
                          <span className="inline-flex items-center gap-1 text-[#00D2FF]">
                            <Handshake className="h-2.5 w-2.5" /> HONOR
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#D4FF00]">
                            <Camera className="h-2.5 w-2.5" /> PROOF
                          </span>
                        )}

                        {owner && sq.claimedAt && match.startedAt ? (
                          <span className="font-mono text-[9px] text-[#9A9E9C]">
                            {formatElapsed(
                              Math.max(
                                0,
                                Math.round(
                                  (new Date(sq.claimedAt).getTime() -
                                    new Date(match.startedAt).getTime()) /
                                    1000
                                )
                              )
                            )}
                          </span>
                        ) : (
                          <span className="text-[#62676C]">
                            {"■".repeat(sq.difficulty)}
                            {"□".repeat(3 - sq.difficulty)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Activity Telemetry Feed */}
            <aside className="panel-hard flex flex-col lg:col-span-4">
              <div className="flex items-center justify-between border-b border-[#2B2F36] bg-[#0D0E10] px-4 py-3 font-mono text-[11px] font-bold uppercase tracking-widest text-[#F4F1EA]">
                <span>TELEMETRY // FEED</span>
                <span className="text-[#D4FF00]">{events.length}</span>
              </div>

              <div className="max-h-[560px] flex-1 divide-y divide-[#2B2F36] overflow-y-auto">
                {events.length === 0 ? (
                  <p className="p-4 font-mono text-xs text-[#62676C]">
                    No events yet.
                  </p>
                ) : (
                  events.map((ev) => (
                    <div key={ev.id} className="p-3.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <p className="leading-relaxed text-[#F4F1EA]">
                          {ev.message}
                        </p>
                        <span className="shrink-0 font-mono text-[10px] text-[#62676C]">
                          {new Date(ev.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      {ev.proofUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxProofUrl(ev.proofUrl!)}
                          className="mt-2 block w-full overflow-hidden border border-[#2B2F36] hover:border-[#D4FF00]"
                        >
                          <img
                            src={ev.proofUrl}
                            alt="Proof thumbnail"
                            className="max-h-32 w-full object-cover"
                          />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </aside>
          </div>
        )}

      {/* Proof Highlight Gallery */}
      {match.status === "completed" && proofGallery.length > 0 && (
        <section className="panel-hard space-y-3 p-5">
          <div className="font-mono text-xs font-bold uppercase tracking-widest text-[#D4FF00]">
            MATCH PROOF GALLERY
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {proofGallery.map((sq) => (
              <button
                key={sq.id}
                type="button"
                onClick={() => setLightboxProofUrl(sq.proofUrl!)}
                className="overflow-hidden border border-[#2B2F36] bg-[#0D0E10] text-left transition hover:border-[#D4FF00]"
              >
                <img
                  src={sq.proofUrl!}
                  alt={sq.objectiveTitle}
                  className="h-32 w-full object-cover"
                />
                <div className="p-2.5">
                  <div className="truncate font-mono text-[10px] uppercase text-[#00D2FF]">
                    {sq.gameTitle}
                  </div>
                  <div className="truncate text-xs font-bold text-[#F4F1EA]">
                    {sq.objectiveTitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {activeSquare && (
        <ClaimProofModal
          matchId={match.id}
          matchStartedAt={match.startedAt}
          ruleset={match.ruleset}
          proofMode={match.proofMode ?? "screenshot"}
          square={activeSquare}
          players={players}
          usedAnyGameTitles={myUsedAnyGameTitles}
          currentUserId={currentUserId}
          matchStatus={match.status}
          onClose={() => setActiveSquare(null)}
          onUpdated={fetchMatch}
        />
      )}

      {lightboxProofUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-[2px]"
          onClick={() => setLightboxProofUrl(null)}
        >
          <img
            src={lightboxProofUrl}
            alt="Full screenshot proof"
            className="max-h-[90vh] max-w-[92vw] border border-[#414752] object-contain"
          />
        </div>
      )}
    </div>
  );
}
