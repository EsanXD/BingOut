import fs from "fs";
import path from "path";
import crypto from "crypto";

const DATA_DIR = path.join(process.cwd(), ".data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");

export const MAX_PROOF_BYTES = 2 * 1024 * 1024; // 2 MB hard server limit
export const DEFAULT_PROOF_TTL_DAYS = 7;
export const DEFAULT_POST_MATCH_TTL_MINS = 60; // Clean up proofs 1 hour after match finishes

const ALLOWED_MIME_EXT: Record<string, "png" | "webp" | "jpg"> = {
  "image/png": "png",
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
};

function ensureUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

/**
 * Verifies real binary magic headers so renamed non-images (GIF, SVG, scripts)
 * cannot bypass MIME checks.
 */
export function detectImageFormatFromBytes(
  buffer: Buffer
): "png" | "webp" | "jpg" | null {
  if (buffer.byteLength < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }

  return null;
}

const globalCleanup = globalThis as unknown as {
  __scLastProofPruneAt?: number;
};

/**
 * Automatically removes expired local proof screenshots older than PROOF_TTL_DAYS
 * (throttled to run at most once per hour) so local disk storage stays bounded.
 */
export function pruneExpiredLocalProofs(ttlDays?: number): number {
  const days =
    ttlDays ??
    Math.max(1, Number(process.env.PROOF_TTL_DAYS || DEFAULT_PROOF_TTL_DAYS));
  if (!fs.existsSync(UPLOADS_DIR)) return 0;

  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  let removed = 0;

  try {
    for (const file of fs.readdirSync(UPLOADS_DIR)) {
      const fullPath = path.join(UPLOADS_DIR, file);
      const stat = fs.statSync(fullPath);
      if (stat.isFile() && stat.mtimeMs < cutoffMs) {
        fs.unlinkSync(fullPath);
        removed++;
      }
    }
  } catch {
    // Non-fatal cleanup error
  }
  return removed;
}

/**
 * Deletes all proof screenshots belonging to a finished match (both local
 * `.data/uploads/` files and Supabase Storage objects if configured).
 */
export async function deleteProofFilesForMatch(
  matchId: string,
  proofUrls: string[]
): Promise<number> {
  const safeMatch = matchId.replace(/[^a-zA-Z0-9_-]/g, "");
  const filenames = new Set<string>();

  for (const url of proofUrls) {
    if (!url) continue;
    const base = path.basename(url.split("?")[0]);
    if (base && !base.includes("..")) {
      filenames.add(base);
    }
  }

  let deletedCount = 0;

  // 1. Delete matching local files
  if (fs.existsSync(UPLOADS_DIR)) {
    try {
      for (const file of fs.readdirSync(UPLOADS_DIR)) {
        if (file.startsWith(`${safeMatch}_`) || filenames.has(file)) {
          fs.unlinkSync(path.join(UPLOADS_DIR, file));
          deletedCount++;
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 2. Delete from Supabase Storage if configured
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && supabaseKey && filenames.size > 0) {
    const bucket = process.env.SUPABASE_PROOFS_BUCKET || "proofs";
    try {
      await fetch(
        `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/${bucket}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${supabaseKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ prefixes: Array.from(filenames) }),
        }
      );
      deletedCount += filenames.size;
    } catch {
      // Non-fatal
    }
  }

  return deletedCount;
}

export interface SavedProof {
  url: string;
  filename: string;
  sizeBytes: number;
  mimeType: string;
  expiresInDays: number;
}

/**
 * Stores proof screenshots (strictly PNG, WebP, or JPG, <= 2 MB).
 * Uses Supabase Storage if configured, otherwise stores locally in .data/uploads/
 * with automatic TTL pruning.
 */
export async function saveProofScreenshot(
  matchId: string,
  squareId: string,
  buffer: Buffer,
  mimeType: string
): Promise<SavedProof> {
  const declaredExt = ALLOWED_MIME_EXT[mimeType.toLowerCase()];
  if (!declaredExt) {
    throw new Error("Only PNG, WebP, and JPG images are allowed.");
  }

  if (buffer.byteLength === 0 || buffer.byteLength > MAX_PROOF_BYTES) {
    throw new Error(
      `Screenshot must be 2 MB or smaller (got ${(
        buffer.byteLength /
        (1024 * 1024)
      ).toFixed(2)} MB).`
    );
  }

  const detectedExt = detectImageFormatFromBytes(buffer);
  if (!detectedExt) {
    throw new Error(
      "File signature does not match a valid PNG, WebP, or JPG image."
    );
  }

  const normalizedMime =
    detectedExt === "png"
      ? "image/png"
      : detectedExt === "webp"
      ? "image/webp"
      : "image/jpeg";

  const safeMatch = matchId.replace(/[^a-zA-Z0-9_-]/g, "");
  const safeSquare = squareId.replace(/[^a-zA-Z0-9_-]/g, "");
  const rand = crypto.randomBytes(6).toString("hex");
  const filename = `${safeMatch}_${safeSquare}_${Date.now()}_${rand}.${detectedExt}`;
  const ttlDays = Math.max(
    1,
    Number(process.env.PROOF_TTL_DAYS || DEFAULT_PROOF_TTL_DAYS)
  );

  // Optional Supabase Storage upload if configured
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && supabaseKey) {
    const bucket = process.env.SUPABASE_PROOFS_BUCKET || "proofs";
    const uploadEndpoint = `${supabaseUrl.replace(
      /\/$/,
      ""
    )}/storage/v1/object/${bucket}/${filename}`;
    const res = await fetch(uploadEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${supabaseKey}`,
        "Content-Type": normalizedMime,
        "x-upsert": "true",
      },
      body: new Uint8Array(buffer),
    });
    if (res.ok) {
      return {
        url: `${supabaseUrl.replace(
          /\/$/,
          ""
        )}/storage/v1/object/public/${bucket}/${filename}`,
        filename,
        sizeBytes: buffer.byteLength,
        mimeType: normalizedMime,
        expiresInDays: ttlDays,
      };
    }
  }

  // Lazy TTL pruning (at most once per hour)
  const now = Date.now();
  if (
    !globalCleanup.__scLastProofPruneAt ||
    now - globalCleanup.__scLastProofPruneAt > 60 * 60 * 1000
  ) {
    globalCleanup.__scLastProofPruneAt = now;
    pruneExpiredLocalProofs(ttlDays);
  }

  ensureUploadsDir();
  const fullPath = path.join(UPLOADS_DIR, filename);
  fs.writeFileSync(fullPath, buffer);

  return {
    url: `/api/proofs/${filename}`,
    filename,
    sizeBytes: buffer.byteLength,
    mimeType: normalizedMime,
    expiresInDays: ttlDays,
  };
}

export function readLocalProofFile(
  filename: string
): { buffer: Buffer; mimeType: string } | null {
  const clean = path.basename(filename);
  if (clean !== filename || clean.includes("..")) return null;
  const fullPath = path.join(UPLOADS_DIR, clean);
  if (!fs.existsSync(fullPath)) return null;
  const ext = path.extname(clean).slice(1).toLowerCase();
  if (ext !== "webp" && ext !== "png" && ext !== "jpg" && ext !== "jpeg") {
    return null;
  }
  const mimeType =
    ext === "webp"
      ? "image/webp"
      : ext === "png"
      ? "image/png"
      : "image/jpeg";
  return {
    buffer: fs.readFileSync(fullPath),
    mimeType,
  };
}
