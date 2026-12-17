"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Trophy,
} from "lucide-react";
import type { BoardSquare, Match, MatchPlayer } from "@/types";
import { buildMatchReplayTimeline } from "@/lib/replay-commentary";

interface MatchReplayStageProps {
  match: Match;
  players: MatchPlayer[];
  squares: BoardSquare[];
  onOpenLightbox: (url: string) => void;
}

const COL_LETTERS = ["A", "B", "C", "D", "E", "F"];

export function MatchReplayStage({
  match,
  players,
  squares,
  onOpenLightbox,
}: MatchReplayStageProps) {
  const steps = useMemo(
    () => buildMatchReplayTimeline({ match, players, squares }),
    [match, players, squares]
  );

  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  const orderedSquares = useMemo(
    () =>
      [...squares].sort((a, b) =>
        a.rowIndex !== b.rowIndex
          ? a.rowIndex - b.rowIndex
          : a.colIndex - b.colIndex
      ),
    [squares]
  );

  useEffect(() => {
    if (!isPlaying || steps.length <= 1) return;
    if (stepIdx >= steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const intervalMs = Math.round(3400 / speed);
    const timer = setTimeout(() => {
      setStepIdx((prev) => Math.min(steps.length - 1, prev + 1));
    }, intervalMs);
    return () => clearTimeout(timer);
  }, [isPlaying, stepIdx, speed, steps.length]);

  if (steps.length === 0) return null;

  const activeStep = steps[Math.min(stepIdx, steps.length - 1)];
  const revealedMap = new Map<string, MatchPlayer>();
  for (let i = 0; i <= stepIdx; i++) {
    const st = steps[i];
    if (st) revealedMap.set(st.square.id, st.claimer);
  }

  const winningSet = new Set(
    stepIdx === steps.length - 1 ? match.winningLine ?? [] : []
  );

  const p1 = players[0];
  const p2 = players[1];
  const p1Score = p1 ? activeStep.scoreSnapshot[p1.userId] ?? 0 : 0;
  const p2Score = p2 ? activeStep.scoreSnapshot[p2.userId] ?? 0 : 0;

  return (
    <section className="panel-hard space-y-5 border-2 border-[#D4FF00]/60 p-5 sm:p-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B2F36] pb-4">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4FF00]">
            POST-MATCH BROADCAST // TIMESTAMP REPLAY
          </div>
          <h3 className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
            Match Highlight Reel ({stepIdx + 1} / {steps.length})
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs">
          <button
            type="button"
            onClick={() => {
              setStepIdx(0);
              setIsPlaying(true);
            }}
            className="inline-flex items-center gap-1 border border-[#2B2F36] bg-[#0D0E10] px-2.5 py-1.5 font-bold uppercase text-[#9A9E9C] hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
            title="Restart replay"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restart
          </button>

          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => {
              setIsPlaying(false);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            className="border border-[#2B2F36] bg-[#0D0E10] p-1.5 text-[#F4F1EA] hover:border-[#D4FF00] disabled:opacity-35"
            title="Previous timestamp"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (!isPlaying && stepIdx >= steps.length - 1) {
                setStepIdx(0);
                setIsPlaying(true);
              } else {
                setIsPlaying((p) => !p);
              }
            }}
            className="inline-flex items-center gap-1.5 bg-[#D4FF00] px-3.5 py-1.5 font-extrabold uppercase text-[#0D0E10] hover:bg-[#e1ff4d]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" /> Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /> Play
              </>
            )}
          </button>

          <button
            type="button"
            disabled={stepIdx >= steps.length - 1}
            onClick={() => {
              setIsPlaying(false);
              setStepIdx((i) => Math.min(steps.length - 1, i + 1));
            }}
            className="border border-[#2B2F36] bg-[#0D0E10] p-1.5 text-[#F4F1EA] hover:border-[#D4FF00] disabled:opacity-35"
            title="Next timestamp"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() =>
              setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))
            }
            className="border border-[#2B2F36] bg-[#0D0E10] px-2.5 py-1.5 font-bold text-[#D4FF00] hover:border-[#D4FF00]"
            title="Playback speed"
          >
            {speed}×
          </button>
        </div>
      </div>

      {/* Main Split: Animated Mini Board (Left) + Commentary & Proof Spotlight (Right) */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        {/* Reconstructing Mini Board */}
        <div className="space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between border border-[#2B2F36] bg-[#0D0E10] px-3.5 py-2 font-mono text-xs">
            <span className="font-bold text-[#00D2FF]">
              {p1?.displayName ?? "P1"}: {String(p1Score).padStart(2, "0")}
            </span>
            <span className="font-bold text-[#D4FF00]">
              {activeStep.elapsedLabel}
            </span>
            <span className="font-bold text-[#FF4D2E]">
              {p2?.displayName ?? "P2"}: {String(p2Score).padStart(2, "0")}
            </span>
          </div>

          <div
            className="grid gap-1.5 bg-[#0D0E10] p-2.5 border border-[#2B2F36]"
            style={{
              gridTemplateColumns: `repeat(${match.gridSize}, minmax(0, 1fr))`,
            }}
          >
            {orderedSquares.map((sq, idx) => {
              const owner = revealedMap.get(sq.id);
              const isCurrent = sq.id === activeStep.square.id;
              const isWin = winningSet.has(idx);
              const coord = `${COL_LETTERS[sq.colIndex] ?? sq.colIndex}${
                sq.rowIndex + 1
              }`;

              return (
                <div
                  key={sq.id}
                  className={`flex min-h-[54px] flex-col justify-between border p-1.5 transition-all duration-300 ${
                    owner?.color === "blue"
                      ? "border-[#00D2FF] bg-[#00D2FF]/25"
                      : owner?.color === "coral"
                      ? "border-[#FF4D2E] bg-[#FF4D2E]/25"
                      : "border-[#2B2F36] bg-[#15171A] opacity-40"
                  } ${
                    isCurrent
                      ? "scale-[1.06] z-10 outline outline-2 outline-[#D4FF00] shadow-[0_0_16px_rgba(212,255,0,0.45)]"
                      : ""
                  } ${isWin ? "ring-2 ring-[#D4FF00]" : ""}`}
                >
                  <div className="flex items-center justify-between font-mono text-[9px]">
                    <span className="text-[#9A9E9C]">{coord}</span>
                    {isCurrent && (
                      <span className="font-black text-[#D4FF00]">●</span>
                    )}
                  </div>
                  <div className="line-clamp-2 text-[10px] font-bold leading-tight text-[#F4F1EA]">
                    {sq.objectiveTitle}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Timestamp Spotlight & Funny Commentary */}
        <div className="space-y-4 lg:col-span-7">
          <div
            className={`border-2 p-5 transition-all duration-300 ${
              activeStep.isWinningClaim
                ? "border-[#D4FF00] bg-[#D4FF00]/10"
                : activeStep.claimer.color === "blue"
                ? "border-[#00D2FF] bg-[#00D2FF]/10"
                : "border-[#FF4D2E] bg-[#FF4D2E]/10"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="bg-[#D4FF00] px-2 py-0.5 font-extrabold uppercase text-[#0D0E10]">
                  {activeStep.triggerBadge}
                </span>
                <span className="border border-[#414752] bg-[#0D0E10] px-2 py-0.5 font-bold text-[#F4F1EA]">
                  {activeStep.elapsedLabel}
                </span>
                {activeStep.square.claimedAt && (
                  <span className="text-[#9A9E9C]">
                    {new Date(activeStep.square.claimedAt).toLocaleTimeString(
                      [],
                      { hour: "2-digit", minute: "2-digit", second: "2-digit" }
                    )}
                  </span>
                )}
              </div>

              <span
                className={`px-2 py-0.5 font-extrabold uppercase ${
                  activeStep.claimer.color === "blue"
                    ? "bg-[#00D2FF] text-[#0D0E10]"
                    : "bg-[#FF4D2E] text-[#0D0E10]"
                }`}
              >
                {activeStep.claimer.displayName}
              </span>
            </div>

            <div className="mt-3">
              <div className="font-mono text-[11px] uppercase tracking-wider text-[#9A9E9C]">
                {activeStep.square.isAnyGame
                  ? `ANY GAME · VIA ${
                      activeStep.square.claimedGameTitle || "WILDCARD"
                    }`
                  : activeStep.square.gameTitle}
              </div>
              <h4 className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
                {activeStep.square.objectiveTitle}
              </h4>
            </div>

            {/* Commentary Callout */}
            <blockquote className="mt-4 border-l-4 border-[#D4FF00] bg-[#0D0E10]/90 px-4 py-3 text-sm font-medium leading-relaxed text-[#F4F1EA]">
              &ldquo;{activeStep.commentary}&rdquo;
            </blockquote>

            {/* Proof Screenshot (if given) */}
            {activeStep.square.proofUrl ? (
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onOpenLightbox(activeStep.square.proofUrl!)}
                  className="group relative block w-full overflow-hidden border border-[#414752] bg-black"
                >
                  <img
                    src={activeStep.square.proofUrl}
                    alt={activeStep.square.objectiveTitle}
                    className="max-h-56 w-full object-contain transition group-hover:scale-[1.01]"
                  />
                  <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 bg-black/80 px-2 py-1 font-mono text-[10px] uppercase text-[#D4FF00]">
                    <Camera className="h-3 w-3" /> Click to Expand
                  </span>
                </button>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2 font-mono text-[11px] uppercase text-[#9A9E9C]">
                {activeStep.isWinningClaim ? (
                  <Trophy className="h-3.5 w-3.5 text-[#D4FF00]" />
                ) : null}
                <span>Claimed without screenshot (Honor System)</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Clickable Chronological Timestamp Scrubber */}
      <div className="space-y-1.5 border-t border-[#2B2F36] pt-4">
        <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[#7D828A]">
          <span>MATCH TIMELINE SCRUBBER</span>
          <span>CLICK ANY TIMESTAMP TO JUMP</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {steps.map((st, idx) => {
            const active = idx === stepIdx;
            return (
              <button
                key={st.square.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setStepIdx(idx);
                }}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] font-bold uppercase transition ${
                  active
                    ? "border-[#D4FF00] bg-[#D4FF00] text-[#0D0E10]"
                    : st.claimer.color === "blue"
                    ? "border-[#00D2FF]/50 bg-[#00D2FF]/10 text-[#00D2FF] hover:border-[#00D2FF]"
                    : "border-[#FF4D2E]/50 bg-[#FF4D2E]/10 text-[#FF4D2E] hover:border-[#FF4D2E]"
                }`}
              >
                <span>{st.elapsedLabel}</span>
                <span className="opacity-75">·</span>
                <span className="max-w-[90px] truncate">
                  {st.square.objectiveTitle}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
