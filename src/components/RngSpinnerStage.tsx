"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  FastForward,
  Flame,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";
import type {
  CanonicalGame,
  MatchPlayer,
  RngRollResult,
  RngSpinSlot,
  SharedGame,
} from "@/types";

interface RngSpinnerStageProps {
  roll: RngRollResult;
  sharedGames: SharedGame[];
  players: MatchPlayer[];
  gameVotesByUser: Record<string, string[]>;
  currentUserId: string | null;
  busy: boolean;
  onToggleReady: () => void;
}

const CARD_WIDTH = 176;
const CARD_GAP = 10;
const CARD_STEP = CARD_WIDTH + CARD_GAP;

function playSynthTick(muted: boolean, freq = 620, duration = 0.025) {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    setTimeout(() => void ctx.close(), 120);
  } catch {
    // Ignore autoplay restrictions
  }
}

function playRevealChord(muted: boolean, isNearMiss: boolean) {
  if (muted || typeof window === "undefined") return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = isNearMiss
      ? [523.25, 659.25, 783.99, 1046.5]
      : [440, 554.37, 659.25];
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const start = ctx.currentTime + idx * 0.06;
      osc.frequency.setValueAtTime(f, start);
      gain.gain.setValueAtTime(0.07, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.46);
    });
    setTimeout(() => void ctx.close(), 800);
  } catch {
    // ignore
  }
}

export function RngSpinnerStage({
  roll,
  sharedGames,
  players,
  gameVotesByUser,
  currentUserId,
  busy,
  onToggleReady,
}: RngSpinnerStageProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportWidth, setViewportWidth] = useState(820);
  const [muted, setMuted] = useState(false);

  const [activeSlotIdx, setActiveSlotIdx] = useState(0);
  const [revealedCount, setRevealedCount] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [translateX, setTranslateX] = useState(0);
  const [transitionMs, setTransitionMs] = useState(0);
  const [replayNonce, setReplayNonce] = useState(0);

  const gameMap = useMemo(() => {
    const map = new Map<string, CanonicalGame>();
    for (const sg of sharedGames) map.set(sg.game.id, sg.game);
    return map;
  }, [sharedGames]);

  const p1 = players[0];
  const p2 = players[1];
  const p1Votes = useMemo(
    () => new Set(p1 ? (gameVotesByUser[p1.userId] ?? []) : []),
    [p1, gameVotesByUser]
  );
  const p2Votes = useMemo(
    () => new Set(p2 ? (gameVotesByUser[p2.userId] ?? []) : []),
    [p2, gameVotesByUser]
  );

  useEffect(() => {
    const measure = () => {
      if (viewportRef.current) {
        setViewportWidth(viewportRef.current.clientWidth);
      }
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const currentSlot: RngSpinSlot =
    roll.slots[Math.min(activeSlotIdx, roll.slots.length - 1)];

  const getVoteAccent = useCallback(
    (gameId: string) => {
      const v1 = p1Votes.has(gameId);
      const v2 = p2Votes.has(gameId);
      if (v1 && v2) {
        return {
          bar: "bg-[#D4FF00]",
          border: "border-[#D4FF00]",
          label: "AGREED",
          labelCls: "bg-[#D4FF00] text-[#0D0E10]",
        };
      }
      if (v1) {
        return {
          bar: "bg-[#00D2FF]",
          border: "border-[#00D2FF]/70",
          label: p1?.displayName ?? "P1 PICK",
          labelCls: "bg-[#00D2FF] text-[#0D0E10]",
        };
      }
      if (v2) {
        return {
          bar: "bg-[#FF4D2E]",
          border: "border-[#FF4D2E]/70",
          label: p2?.displayName ?? "P2 PICK",
          labelCls: "bg-[#FF4D2E] text-[#0D0E10]",
        };
      }
      return {
        bar: "bg-[#414752]",
        border: "border-[#2B2F36]",
        label: "SHARED",
        labelCls: "bg-[#1C1F24] text-[#9A9E9C]",
      };
    },
    [p1, p2, p1Votes, p2Votes]
  );

  useEffect(() => {
    if (revealedCount >= roll.slots.length) return;
    const slot = roll.slots[activeSlotIdx];
    if (!slot) return;

    const spinDuration = roll.mode === "single" ? 5400 : 2800;
    const center = viewportWidth / 2;
    const startOffset = center - CARD_WIDTH / 2 - CARD_STEP * 1.5;
    const finalOffset =
      center -
      (slot.winningReelIndex * CARD_STEP +
        CARD_WIDTH / 2 +
        slot.stopOffsetFraction * CARD_WIDTH);

    setTransitionMs(0);
    setTranslateX(startOffset);
    setIsSpinning(true);

    const tickTimeouts: ReturnType<typeof setTimeout>[] = [];
    const totalTicks = roll.mode === "single" ? 28 : 16;
    for (let i = 0; i < totalTicks; i++) {
      const progress = Math.pow(i / totalTicks, 2.35);
      const delay = Math.round(progress * (spinDuration - 180));
      tickTimeouts.push(
        setTimeout(() => {
          playSynthTick(muted, 540 + (i % 3) * 70, 0.022);
        }, delay)
      );
    }

    let raf1 = 0;
    let raf2 = 0;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setTransitionMs(spinDuration);
        setTranslateX(finalOffset);
      });
    });

    const finishTimer = setTimeout(() => {
      setIsSpinning(false);
      playRevealChord(muted, slot.isNearMiss);
      setRevealedCount((prev) => Math.max(prev, activeSlotIdx + 1));

      if (activeSlotIdx + 1 < roll.slots.length) {
        const nextTimer = setTimeout(
          () => {
            setActiveSlotIdx((idx) => idx + 1);
          },
          slot.isNearMiss ? 1350 : 900
        );
        tickTimeouts.push(nextTimer);
      }
    }, spinDuration + 80);

    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      clearTimeout(finishTimer);
      tickTimeouts.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll.id, activeSlotIdx, replayNonce]);

  const handleReplay = () => {
    setActiveSlotIdx(0);
    setRevealedCount(0);
    setReplayNonce((n) => n + 1);
  };

  const handleSkipAnimation = () => {
    const lastIdx = roll.slots.length - 1;
    const lastSlot = roll.slots[lastIdx];
    const center = viewportWidth / 2;
    const finalOffset =
      center -
      (lastSlot.winningReelIndex * CARD_STEP +
        CARD_WIDTH / 2 +
        lastSlot.stopOffsetFraction * CARD_WIDTH);
    setActiveSlotIdx(lastIdx);
    setTransitionMs(0);
    setTranslateX(finalOffset);
    setIsSpinning(false);
    setRevealedCount(roll.slots.length);
  };

  const autoSelectedIds = roll.autoSelectedGameIds ?? [];
  const totalPlaylistSlots = autoSelectedIds.length + roll.slots.length;
  const allRevealed = revealedCount >= roll.slots.length;
  const meInMatch = players.find((p) => p.userId === currentUserId);
  const currentSlotRevealed = revealedCount > activeSlotIdx;
  const winnerGame = gameMap.get(currentSlot.winnerGameId);
  const runnerUpGame = currentSlot.runnerUpGameId
    ? gameMap.get(currentSlot.runnerUpGameId)
    : null;

  return (
    <div className="panel-hard space-y-6 p-5 sm:p-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2B2F36] pb-4">
        <div>
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4FF00]">
            {roll.mode === "single"
              ? "RNG CASE OPENING // SINGLE GAME DRAW"
              : `RNG PLAYLIST DRAFT // ${totalPlaylistSlots} SLOTS`}
          </div>
          <h2 className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
            {isSpinning
              ? roll.mode === "single"
                ? "SPINNING THE CASE..."
                : `SPINNING SLOT 0${
                    autoSelectedIds.length + activeSlotIdx + 1
                  } / 0${totalPlaylistSlots}...`
              : allRevealed
              ? roll.mode === "single"
                ? `LOCKED: ${winnerGame?.title ?? "WINNER"}`
                : `PLAYLIST LOCKED (${totalPlaylistSlots} GAMES)`
              : `SLOT 0${autoSelectedIds.length + activeSlotIdx + 1}: ${
                  winnerGame?.title ?? ""
                }`}
          </h2>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="border border-[#2B2F36] bg-[#0D0E10] p-2 text-[#9A9E9C] transition hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
            title={muted ? "Unmute spin audio" : "Mute spin audio"}
          >
            {muted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          {!allRevealed ? (
            <button
              type="button"
              onClick={handleSkipAnimation}
              className="inline-flex items-center gap-1.5 border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 font-bold uppercase text-[#9A9E9C] hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Skip
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReplay}
              className="inline-flex items-center gap-1.5 border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 font-bold uppercase text-[#F4F1EA] hover:border-[#D4FF00] hover:text-[#D4FF00]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Replay
            </button>
          )}
        </div>
      </div>

      {/* Mini-Playlist Draft Slots */}
      {roll.mode === "playlist" && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {autoSelectedIds.map((gid, idx) => {
            const g = gameMap.get(gid);
            return (
              <div
                key={`auto-${gid}`}
                className="border border-[#D4FF00] bg-[#D4FF00]/10 p-2"
              >
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase">
                  <span className="text-[#D4FF00]">0{idx + 1}</span>
                  <span className="bg-[#D4FF00] px-1 py-0.5 text-[9px] font-black text-[#0D0E10]">
                    AGREED ✓
                  </span>
                </div>
                {g?.coverUrl ? (
                  <img
                    src={g.coverUrl}
                    alt={g.title}
                    className="h-16 w-full border border-[#2B2F36] object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-full items-center justify-center bg-[#0D0E10] font-mono text-xs font-bold text-[#7D828A]">
                    {g?.title.slice(0, 3).toUpperCase() ?? "GAME"}
                  </div>
                )}
                <div className="mt-1.5 truncate text-xs font-bold text-[#F4F1EA]">
                  {g?.title ?? gid}
                </div>
              </div>
            );
          })}

          {roll.slots.map((slot, idx) => {
            const displaySlotNum = autoSelectedIds.length + idx + 1;
            const unlocked = idx < revealedCount;
            const isCurrent = idx === activeSlotIdx && !allRevealed;
            const g = gameMap.get(slot.winnerGameId);
            return (
              <div
                key={slot.slotIndex}
                className={`border p-2 transition-all duration-300 ${
                  unlocked
                    ? "border-[#F4F1EA] bg-[#1C1F24]"
                    : isCurrent
                    ? "animate-pulse border-[#D4FF00] bg-[#D4FF00]/10"
                    : "border-[#2B2F36] bg-[#0D0E10] opacity-55"
                }`}
              >
                <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-bold uppercase">
                  <span
                    className={
                      unlocked
                        ? "text-[#F4F1EA]"
                        : isCurrent
                        ? "text-[#D4FF00]"
                        : "text-[#62676C]"
                    }
                  >
                    0{displaySlotNum}
                  </span>
                  {unlocked && slot.isNearMiss && (
                    <span className="bg-[#FF2A55] px-1 py-0.5 text-[9px] font-black text-white">
                      NEAR MISS
                    </span>
                  )}
                </div>

                {unlocked && g ? (
                  <div>
                    {g.coverUrl ? (
                      <img
                        src={g.coverUrl}
                        alt={g.title}
                        className="h-16 w-full border border-[#2B2F36] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-full items-center justify-center bg-[#0D0E10] font-mono text-xs font-bold text-[#7D828A]">
                        {g.title.slice(0, 3).toUpperCase()}
                      </div>
                    )}
                    <div className="mt-1.5 truncate text-xs font-bold text-[#F4F1EA]">
                      {g.title}
                    </div>
                  </div>
                ) : (
                  <div className="flex h-[84px] items-center justify-center border border-dashed border-[#2B2F36] font-mono text-[11px] font-bold uppercase text-[#62676C]">
                    {isCurrent ? "SPINNING" : "LOCKED"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* CS:GO Case Opening Horizontal Reel Viewport */}
      <div className="relative overflow-hidden border-2 border-[#414752] bg-[#08090B] py-6 shadow-inner">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-20 w-24 bg-gradient-to-r from-[#08090B] to-transparent" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 w-24 bg-gradient-to-l from-[#08090B] to-transparent" />

        {/* Center Acid Volt Selector Needle */}
        <div className="pointer-events-none absolute inset-y-0 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center justify-between">
          <div className="h-0 w-0 border-x-[8px] border-t-[10px] border-x-transparent border-t-[#D4FF00] drop-shadow-[0_0_8px_rgba(212,255,0,0.9)]" />
          <div className="w-[3px] flex-1 bg-[#D4FF00] shadow-[0_0_18px_rgba(212,255,0,0.95)]" />
          <div className="h-0 w-0 border-x-[8px] border-b-[10px] border-x-transparent border-b-[#D4FF00] drop-shadow-[0_0_8px_rgba(212,255,0,0.9)]" />
        </div>

        <div ref={viewportRef} className="relative w-full overflow-hidden">
          <div
            className="flex items-center"
            style={{
              gap: `${CARD_GAP}px`,
              transform: `translate3d(${translateX}px, 0, 0)`,
              transition:
                transitionMs > 0
                  ? `transform ${transitionMs}ms cubic-bezier(0.08, 0.88, 0.14, 1)`
                  : "none",
              willChange: "transform",
            }}
          >
            {currentSlot.reelGameIds.map((gid, idx) => {
              const g = gameMap.get(gid);
              const accent = getVoteAccent(gid);
              const isWinnerCard =
                !isSpinning &&
                currentSlotRevealed &&
                idx === currentSlot.winningReelIndex;

              return (
                <div
                  key={`${currentSlot.slotIndex}-${idx}`}
                  style={{ width: `${CARD_WIDTH}px` }}
                  className={`relative shrink-0 overflow-hidden border bg-[#15171A] transition-all duration-200 ${
                    isWinnerCard
                      ? "scale-[1.03] border-[#D4FF00] shadow-[0_0_24px_rgba(212,255,0,0.28)]"
                      : accent.border
                  }`}
                >
                  <div className="relative h-28 w-full bg-[#0D0E10]">
                    {g?.coverUrl ? (
                      <img
                        src={g.coverUrl}
                        alt={g.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center font-mono text-sm font-bold text-[#62676C]">
                        {g?.title?.slice(0, 3).toUpperCase() ?? "GAME"}
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-transparent" />
                    <span
                      className={`absolute left-2 top-2 px-1.5 py-0.5 font-mono text-[9px] font-extrabold uppercase ${accent.labelCls}`}
                    >
                      {accent.label}
                    </span>
                  </div>
                  <div className={`h-1 w-full ${accent.bar}`} />
                  <div className="px-2.5 py-2">
                    <div className="truncate text-xs font-bold text-[#F4F1EA]">
                      {g?.title ?? gid}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Reveal / Near-Miss Banner */}
      {currentSlotRevealed && winnerGame && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 border p-4 ${
            currentSlot.isNearMiss
              ? "border-[#FF2A55] bg-[#FF2A55]/15"
              : "border-[#D4FF00]/60 bg-[#D4FF00]/10"
          }`}
        >
          <div className="flex items-center gap-4">
            {winnerGame.coverUrl && (
              <img
                src={winnerGame.coverUrl}
                alt={winnerGame.title}
                className="h-14 w-24 border border-[#414752] object-cover"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono">
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#D4FF00]">
                  {roll.mode === "single"
                    ? "WINNING GAME"
                    : `SLOT 0${autoSelectedIds.length + activeSlotIdx + 1} WINNER`}
                </span>
                {currentSlot.isNearMiss && (
                  <span className="inline-flex items-center gap-1 bg-[#FF2A55] px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                    <Flame className="h-3 w-3" />
                    RAZOR-EDGE NEAR MISS
                  </span>
                )}
              </div>
              <div className="font-display mt-0.5 text-3xl font-extrabold uppercase text-[#F4F1EA]">
                {winnerGame.title}
              </div>
              {currentSlot.isNearMiss && runnerUpGame && (
                <p className="text-xs text-[#ffb3c1]">
                  Pixels away from landing on{" "}
                  <strong className="text-white">{runnerUpGame.title}</strong>!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mutual Ready Footer */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#2B2F36] bg-[#0D0E10] p-4">
        <div className="space-y-1.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#F4F1EA]">
            BOTH PLAYERS MUST READY UP TO GENERATE THE BOARD
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {players.map((p) => (
              <span
                key={p.userId}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-bold uppercase ${
                  p.isReady
                    ? "border-[#D4FF00] bg-[#D4FF00]/15 text-[#D4FF00]"
                    : "border-[#2B2F36] bg-[#15171A] text-[#7D828A]"
                }`}
              >
                {p.isReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" />
                )}
                {p.displayName}: {p.isReady ? "READY" : "WAITING"}
              </span>
            ))}
          </div>
        </div>

        {meInMatch && (
          <button
            type="button"
            disabled={busy}
            onClick={onToggleReady}
            className={`inline-flex items-center gap-2 px-5 py-2.5 font-mono text-xs font-extrabold uppercase tracking-wider transition disabled:opacity-40 ${
              meInMatch.isReady
                ? "border border-[#FF4D2E] bg-[#FF4D2E]/15 text-[#FF4D2E] hover:bg-[#FF4D2E]/25"
                : "bg-[#D4FF00] text-[#0D0E10] shadow-[3px_3px_0_#050607] hover:bg-[#e1ff4d]"
            }`}
          >
            {meInMatch.isReady ? (
              <>
                <XCircle className="h-4 w-4" />
                {busy ? "UPDATING..." : "UNREADY"}
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                {busy ? "BUILDING..." : "READY TO BUILD BOARD →"}
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
