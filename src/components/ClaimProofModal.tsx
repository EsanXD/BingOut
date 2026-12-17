"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  Flag,
  Handshake,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import type { BoardSquare, MatchPlayer, ProofMode, Ruleset } from "@/types";
import { compressImageToWebp } from "@/lib/image-compress";
import { formatElapsed } from "@/lib/replay-commentary";

interface ClaimProofModalProps {
  matchId: string;
  matchStartedAt: string | null;
  ruleset: Ruleset;
  proofMode: ProofMode;
  square: BoardSquare;
  players: MatchPlayer[];
  usedAnyGameTitles: string[]; // Games currentUser already used on OTHER Any-Game squares
  currentUserId: string | null;
  matchStatus: string;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function ClaimProofModal({
  matchId,
  matchStartedAt,
  ruleset,
  proofMode,
  square,
  players,
  usedAnyGameTitles,
  currentUserId,
  matchStatus,
  onClose,
  onUpdated,
}: ClaimProofModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [proofUrl, setProofUrl] = useState<string | null>(square.proofUrl);
  const [claimedGameTitle, setClaimedGameTitle] = useState(
    square.claimedGameTitle ?? ""
  );
  const [uploading, setUploading] = useState(false);
  const [uploadInfo, setUploadInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState("");
  const [showDisputeInput, setShowDisputeInput] = useState(false);

  const owner = players.find((p) => p.userId === square.claimedByUserId);
  const isOwner = Boolean(
    currentUserId && square.claimedByUserId === currentUserId
  );
  const isLockedByRival = Boolean(
    square.claimedByUserId &&
      square.claimedByUserId !== currentUserId &&
      (ruleset === "lockout" || ruleset === "blackout")
  );
  const isParticipant = players.some((p) => p.userId === currentUserId);
  const needsProof = proofMode === "screenshot";
  const needsGameName = square.isAnyGame;
  const normalizedUsedSet = new Set(
    usedAnyGameTitles.map((t) =>
      t
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
    )
  );
  const normalizedTyped = claimedGameTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const isDuplicateGame =
    needsGameName &&
    normalizedTyped.length > 0 &&
    normalizedUsedSet.has(normalizedTyped);

  const uploadImageFile = useCallback(
    async (rawFile: File | Blob) => {
      const allowedTypes = new Set(["image/png", "image/webp", "image/jpeg"]);
      if (rawFile.type && !allowedTypes.has(rawFile.type.toLowerCase())) {
        setError("Only PNG, WebP, and JPG screenshots are allowed.");
        return;
      }
      if (rawFile.size > 12 * 1024 * 1024) {
        setError("Original file is too large (max 12 MB before compression).");
        return;
      }

      setUploading(true);
      setError(null);
      try {
        const webpFile = await compressImageToWebp(rawFile);
        if (webpFile.size > 2 * 1024 * 1024) {
          setError("Compressed screenshot still exceeds the 2 MB limit.");
          return;
        }
        const formData = new FormData();
        formData.append("file", webpFile);
        formData.append("squareId", square.id);

        const res = await fetch(`/api/matches/${matchId}/proof`, {
          method: "POST",
          body: formData,
        });
        const data = (await res.json()) as {
          url?: string;
          sizeBytes?: number;
          error?: string;
        };
        if (!res.ok || !data.url) {
          setError(data.error ?? "Failed to upload screenshot.");
          return;
        }
        setProofUrl(data.url);
        const kb = Math.max(1, Math.round((data.sizeBytes ?? 0) / 1024));
        setUploadInfo(`WEBP COMPRESSED (${kb} KB)`);
      } catch {
        setError("Error processing screenshot.");
      } finally {
        setUploading(false);
      }
    },
    [matchId, square.id]
  );

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (isLockedByRival || !isParticipant) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (
          item.type === "image/png" ||
          item.type === "image/webp" ||
          item.type === "image/jpeg"
        ) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void uploadImageFile(blob);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [isLockedByRival, isParticipant, uploadImageFile]);

  const sendAction = async (
    action: "claim" | "unclaim" | "dispute" | "resolve"
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/matches/${matchId}/squares/${square.id}/claim`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            proofUrl,
            claimedGameTitle: square.isAnyGame ? claimedGameTitle : undefined,
            disputeNote: action === "dispute" ? disputeNote : undefined,
          }),
        }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Action failed.");
        return;
      }
      await onUpdated();
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden border border-[#414752] bg-[#15171A] shadow-[8px_8px_0_#050607]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className={`h-1 w-full ${
            owner?.color === "blue"
              ? "bg-[#00D2FF]"
              : owner?.color === "coral"
              ? "bg-[#FF4D2E]"
              : "bg-[#D4FF00]"
          }`}
        />

        {/* Header */}
        <div className="border-b border-[#2B2F36] bg-[#0D0E10] p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-bold uppercase">
                <span
                  className={
                    square.isAnyGame
                      ? "bg-[#D4FF00] px-1.5 py-0.5 text-[#0D0E10]"
                      : "text-[#00D2FF]"
                  }
                >
                  {square.isAnyGame ? "ANY GAME · NO REPEATS" : square.gameTitle}
                </span>
                <span className="text-[#414752]">//</span>
                <span
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 ${
                    needsProof
                      ? "bg-[#D4FF00] text-[#0D0E10]"
                      : "bg-[#1C1F24] text-[#00D2FF]"
                  }`}
                >
                  {needsProof ? (
                    <>
                      <Camera className="h-3 w-3" />
                      SCREENSHOT REQUIRED
                    </>
                  ) : (
                    <>
                      <Handshake className="h-3 w-3" />
                      HONOR SYSTEM
                    </>
                  )}
                </span>
              </div>

              <h2 className="font-display text-3xl font-extrabold uppercase leading-none text-[#F4F1EA]">
                {square.objectiveTitle}
              </h2>
              <p className="text-sm text-[#9A9E9C]">
                {square.objectiveDescription}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="border border-[#2B2F36] p-1.5 text-[#8B9097] hover:border-[#F4F1EA] hover:text-[#F4F1EA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {square.steamAppId && (
            <div className="mt-3">
              <a
                href={`steam://run/${square.steamAppId}`}
                className="inline-flex items-center gap-1.5 border border-[#00D2FF]/50 bg-[#00D2FF]/10 px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#00D2FF] hover:bg-[#00D2FF] hover:text-[#0D0E10]"
              >
                Launch via Steam
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          <div className="border-l-2 border-[#D4FF00] bg-[#0D0E10] px-3.5 py-3">
            <div className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#D4FF00]">
              EVIDENCE BRIEF
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#F4F1EA]">
              {square.proofHint}
            </p>
          </div>

          {square.status === "disputed" && (
            <div className="border border-[#FF2A55] bg-[#FF2A55]/15 p-3.5 text-xs text-[#ffb3c1]">
              <div className="flex items-center gap-2 font-mono font-bold uppercase text-[#FF2A55]">
                <AlertTriangle className="h-4 w-4" />
                DISPUTE ACTIVE
              </div>
              <p className="mt-1">{square.disputeNote}</p>
            </div>
          )}

          {owner && (
            <div
              className={`flex items-center justify-between border px-3.5 py-2.5 font-mono text-xs ${
                owner.color === "blue"
                  ? "border-[#00D2FF] bg-[#00D2FF]/10 text-[#00D2FF]"
                  : "border-[#FF4D2E] bg-[#FF4D2E]/10 text-[#FF4D2E]"
              }`}
            >
              <span className="font-bold uppercase">
                LOCKED BY {owner.displayName}
                {square.claimedGameTitle
                  ? ` VIA ${square.claimedGameTitle}`
                  : ""}
                {proofMode === "honor" && !square.proofUrl ? " (HONOR)" : ""}
              </span>
              {square.claimedAt && (
                <span>
                  {matchStartedAt
                    ? `${formatElapsed(
                        Math.max(
                          0,
                          Math.round(
                            (new Date(square.claimedAt).getTime() -
                              new Date(matchStartedAt).getTime()) /
                              1000
                          )
                        )
                      )} · `
                    : ""}
                  {new Date(square.claimedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              )}
            </div>
          )}

          {proofUrl && (
            <div className="space-y-2">
              <div className="flex items-center justify-between font-mono text-[10px] uppercase text-[#9A9E9C]">
                <span className="font-bold text-[#D4FF00]">
                  ATTACHED SCREENSHOT PROOF
                </span>
                {uploadInfo && <span>{uploadInfo}</span>}
              </div>
              <div className="overflow-hidden border border-[#414752] bg-black">
                <img
                  src={proofUrl}
                  alt="Proof screenshot"
                  className="max-h-72 w-full object-contain"
                />
              </div>
            </div>
          )}

          {matchStatus === "active" &&
            isParticipant &&
            !isLockedByRival &&
            !isOwner &&
            needsGameName && (
              <div className="space-y-2 border border-[#D4FF00]/60 bg-[#0D0E10] p-3.5">
                <label className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[#D4FF00]">
                  WHICH GAME DID YOU COMPLETE THIS IN? (REQUIRED · NO REPEATS)
                </label>
                <input
                  type="text"
                  value={claimedGameTitle}
                  onChange={(e) => setClaimedGameTitle(e.target.value)}
                  placeholder="e.g., Minecraft, Elden Ring, Stardew Valley..."
                  className="w-full border border-[#2B2F36] bg-[#15171A] px-3 py-2 text-sm text-[#F4F1EA] placeholder:text-[#555A62] focus:border-[#D4FF00] focus:outline-none"
                />
                {isDuplicateGame && (
                  <p className="font-mono text-[11px] font-bold text-[#FF2A55]">
                    You already used &quot;{claimedGameTitle}&quot; on another
                    Any-Game square! Pick a different game.
                  </p>
                )}
                {usedAnyGameTitles.length > 0 && (
                  <div className="font-mono text-[10px] text-[#9A9E9C]">
                    ALREADY USED:{" "}
                    <span className="text-[#FF4D2E]">
                      {usedAnyGameTitles.join(", ")}
                    </span>
                  </div>
                )}
              </div>
            )}

          {matchStatus === "active" &&
            isParticipant &&
            !isLockedByRival &&
            !isOwner && (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) {
                    void uploadImageFile(file);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`cursor-pointer border-2 border-dashed p-6 text-center transition ${
                  proofUrl
                    ? "border-[#D4FF00]/60 bg-[#D4FF00]/5"
                    : needsProof
                    ? "border-[#D4FF00]/70 bg-[#0D0E10] hover:bg-[#D4FF00]/5"
                    : "border-[#2B2F36] bg-[#0D0E10] hover:border-[#414752]"
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadImageFile(file);
                  }}
                />

                <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center border border-[#2B2F36] bg-[#15171A] text-[#D4FF00]">
                  {uploading ? (
                    <Upload className="h-5 w-5 animate-bounce" />
                  ) : (
                    <ClipboardPaste className="h-5 w-5" />
                  )}
                </div>

                <div className="font-mono text-xs font-bold uppercase tracking-wider text-[#F4F1EA]">
                  {uploading
                    ? "COMPRESSING & UPLOADING..."
                    : proofUrl
                    ? "REPLACE SCREENSHOT (CTRL+V OR CLICK)"
                    : needsProof
                    ? "PASTE SCREENSHOT (CTRL+V) OR DROP IMAGE"
                    : "OPTIONAL: PASTE OR UPLOAD SCREENSHOT"}
                </div>
                <p className="mt-1 text-xs text-[#7D828A]">
                  PNG, WebP, or JPG only · Max 2 MB (auto-deleted 1 hr after
                  match ends, or 7 days max).
                </p>
              </div>
            )}

          {showDisputeInput && (
            <div className="space-y-2 border border-[#FF2A55] bg-[#FF2A55]/10 p-3">
              <label className="font-mono text-[10px] font-bold uppercase text-[#ffb3c1]">
                Reason for dispute
              </label>
              <input
                type="text"
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="e.g., Missing scoreboard or wrong game"
                className="w-full border border-[#2B2F36] bg-[#0D0E10] px-3 py-2 text-xs text-[#F4F1EA] focus:border-[#FF2A55] focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowDisputeInput(false)}
                  className="px-3 py-1.5 font-mono text-xs uppercase text-[#9A9E9C] hover:text-[#F4F1EA]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => sendAction("dispute")}
                  className="bg-[#FF2A55] px-3 py-1.5 font-mono text-xs font-bold uppercase text-white"
                >
                  Submit Dispute
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="border border-[#FF2A55] bg-[#FF2A55]/15 px-3 py-2 text-xs text-[#ffb3c1]">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B2F36] bg-[#0D0E10] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="border border-[#2B2F36] px-4 py-2 font-mono text-xs font-bold uppercase text-[#9A9E9C] hover:text-[#F4F1EA]"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            {isOwner && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => sendAction("unclaim")}
                className="inline-flex items-center gap-1.5 border border-[#FF2A55] bg-[#FF2A55]/15 px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-[#FF2A55] transition hover:bg-[#FF2A55] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {submitting ? "UNCLAIMING..." : "Accidental Claim? Unclaim"}
              </button>
            )}

            {square.status === "disputed" && isParticipant && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => sendAction("resolve")}
                className="inline-flex items-center gap-1.5 bg-[#D4FF00] px-3.5 py-2 font-mono text-xs font-extrabold uppercase text-[#0D0E10]"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve &amp; Resolve
              </button>
            )}

            {isLockedByRival &&
              square.status === "claimed" &&
              isParticipant &&
              !showDisputeInput && (
                <button
                  type="button"
                  onClick={() => setShowDisputeInput(true)}
                  className="inline-flex items-center gap-1.5 border border-[#FF4D2E] bg-[#FF4D2E]/10 px-3.5 py-2 font-mono text-xs font-bold uppercase text-[#FF4D2E] hover:bg-[#FF4D2E] hover:text-[#0D0E10]"
                >
                  <Flag className="h-3.5 w-3.5" />
                  Dispute
                </button>
              )}

            {matchStatus === "active" &&
              isParticipant &&
              !isLockedByRival &&
              !isOwner && (
                <button
                  type="button"
                  disabled={
                    submitting ||
                    uploading ||
                    (needsProof && !proofUrl) ||
                    (needsGameName &&
                      (claimedGameTitle.trim().length < 2 || isDuplicateGame))
                  }
                  onClick={() => sendAction("claim")}
                  className="inline-flex items-center gap-1.5 bg-[#D4FF00] px-4 py-2 font-mono text-xs font-extrabold uppercase tracking-wider text-[#0D0E10] shadow-[3px_3px_0_#050607] transition hover:bg-[#e1ff4d] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting
                    ? "LOCKING..."
                    : needsGameName && claimedGameTitle.trim().length < 2
                    ? "ENTER GAME TITLE FIRST"
                    : isDuplicateGame
                    ? "PICK A DIFFERENT GAME"
                    : needsProof && !proofUrl
                    ? "ATTACH SCREENSHOT FIRST"
                    : "LOCK SQUARE →"}
                </button>
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
