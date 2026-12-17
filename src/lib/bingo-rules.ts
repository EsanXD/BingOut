import type { BoardSquare, Ruleset } from "@/types";

export interface WinEvaluation {
  winnerUserId: string | null;
  winningLine: number[] | null;
  reason: "bingo_line" | "majority" | "all_claimed" | "none";
  scores: Record<string, number>;
  threats: Array<{ userId: string; missingSquareIndex: number }>;
}

export function getAllBingoLines(gridSize: number): number[][] {
  const lines: number[][] = [];
  // Rows
  for (let r = 0; r < gridSize; r++) {
    const row: number[] = [];
    for (let c = 0; c < gridSize; c++) row.push(r * gridSize + c);
    lines.push(row);
  }
  // Columns
  for (let c = 0; c < gridSize; c++) {
    const col: number[] = [];
    for (let r = 0; r < gridSize; r++) col.push(r * gridSize + c);
    lines.push(col);
  }
  // Main diagonal
  const d1: number[] = [];
  const d2: number[] = [];
  for (let i = 0; i < gridSize; i++) {
    d1.push(i * gridSize + i);
    d2.push(i * gridSize + (gridSize - 1 - i));
  }
  lines.push(d1, d2);
  return lines;
}

export function evaluateMatchBoard(params: {
  squares: BoardSquare[];
  gridSize: number;
  ruleset: Ruleset;
  playerIds: string[];
}): WinEvaluation {
  const { squares, gridSize, ruleset, playerIds } = params;
  const total = gridSize * gridSize;
  const ordered = [...squares].sort((a, b) =>
    a.rowIndex !== b.rowIndex
      ? a.rowIndex - b.rowIndex
      : a.colIndex - b.colIndex
  );

  const scores: Record<string, number> = {};
  for (const pid of playerIds) scores[pid] = 0;

  for (const sq of ordered) {
    if (sq.claimedByUserId && sq.status === "claimed") {
      scores[sq.claimedByUserId] = (scores[sq.claimedByUserId] ?? 0) + 1;
    }
  }

  const lines = getAllBingoLines(gridSize);
  const threats: Array<{ userId: string; missingSquareIndex: number }> = [];

  // Check for Bingo line victory (applies to lockout & classic)
  if (ruleset === "lockout" || ruleset === "classic") {
    for (const line of lines) {
      for (const pid of playerIds) {
        const ownedInLine = line.filter((idx) => {
          const sq = ordered[idx];
          return sq && sq.status === "claimed" && sq.claimedByUserId === pid;
        });
        if (ownedInLine.length === gridSize) {
          return {
            winnerUserId: pid,
            winningLine: line,
            reason: "bingo_line",
            scores,
            threats,
          };
        }
        if (ownedInLine.length === gridSize - 1) {
          const missingIdx = line.find((idx) => {
            const sq = ordered[idx];
            return !(sq && sq.status === "claimed" && sq.claimedByUserId === pid);
          });
          if (missingIdx !== undefined) {
            const missingSq = ordered[missingIdx];
            // Only a live threat if the remaining square is still open (in lockout)
            if (missingSq && missingSq.status === "open") {
              threats.push({ userId: pid, missingSquareIndex: missingIdx });
            }
          }
        }
      }
    }
  }

  // Lockout / Blackout majority win condition: strictly more than half the board
  if (ruleset === "lockout" || ruleset === "blackout") {
    const majorityTarget = Math.floor(total / 2) + 1;
    for (const pid of playerIds) {
      if ((scores[pid] ?? 0) >= majorityTarget) {
        return {
          winnerUserId: pid,
          winningLine: null,
          reason: "majority",
          scores,
          threats,
        };
      }
    }
  }

  // All squares claimed fallback
  const openCount = ordered.filter((s) => s.status === "open").length;
  if (ordered.length === total && openCount === 0 && playerIds.length >= 2) {
    const sortedPlayers = [...playerIds].sort(
      (a, b) => (scores[b] ?? 0) - (scores[a] ?? 0)
    );
    if ((scores[sortedPlayers[0]] ?? 0) > (scores[sortedPlayers[1]] ?? 0)) {
      return {
        winnerUserId: sortedPlayers[0],
        winningLine: null,
        reason: "all_claimed",
        scores,
        threats,
      };
    }
  }

  return {
    winnerUserId: null,
    winningLine: null,
    reason: "none",
    scores,
    threats,
  };
}
