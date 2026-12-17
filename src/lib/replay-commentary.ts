import type { BoardSquare, Match, MatchPlayer } from "@/types";

export interface ReplayStep {
  stepIndex: number;
  square: BoardSquare;
  squareGridIndex: number;
  claimer: MatchPlayer;
  rival: MatchPlayer | null;
  elapsedSeconds: number;
  elapsedLabel: string;
  deltaSeconds: number | null;
  scoreSnapshot: Record<string, number>;
  triggerBadge: string;
  commentary: string;
  isWinningClaim: boolean;
}

export function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `+${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(
      2,
      "0"
    )}`;
  }
  return `+${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/** Deterministic-per-square-id picker so commentary stays fresh across matches without flickering on re-renders */
function pickLine(lines: string[], seedStr: string): string {
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return lines[hash % lines.length];
}

function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    String(vars[key] ?? "")
  );
}

const LINES = {
  speedrunOpener: [
    "Did {player} pre-load a save file?! {elapsed} in and \"{obj}\" is ALREADY locked!",
    "The timer barely started ({elapsed}) and {player} already sniped \"{obj}\" in {game}.",
    "Speedrun alert! {player} came out swinging at {elapsed} with \"{obj}\"!",
    "Someone check {player}'s caffeine intake—first tile locked in just {elapsed}!",
  ],
  firstBlood: [
    "FIRST BLOOD! {player} didn't let the lobby cool down before taking \"{obj}\".",
    "Out of the gate like a feral raccoon—{player} draws first blood in {game}!",
    "{player} puts the first point on the board with \"{obj}\" at {elapsed}!",
    "Opening strike goes to {player}! {rival} is officially on the clock.",
  ],
  winningClose: [
    "ABSOLUTE CINEMA! {player} seals a razor-thin {scoreStr} nail-biter with \"{obj}\"!",
    "HEARTBREAKER! {player} slams the door shut in a {scoreStr} thriller—{rival} was inches away!",
    "CLUTCH GENE ACTIVATED! {player} steals the crown ({scoreStr}) with \"{obj}\"!",
    "Not even close? No, THAT was terrifyingly close ({scoreStr}). {player} takes it!",
  ],
  winningBlowout: [
    "STOP THE MATCH! {player} caps off a ruthless {scoreStr} clinic with \"{obj}\"!",
    "MERCY RULE! {player} finishes a dominant {scoreStr} victory in {game}.",
    "{player} turned this into a highlight reel ({scoreStr}). Better luck next lobby, {rival}!",
    "Complete board control. {player} puts an exclamation point on a {scoreStr} win!",
  ],
  winningBingo: [
    "BINGO!! {player} connects the winning line at {elapsed} with \"{obj}\"!",
    "LINE COMPLETE! {player} locks \"{obj}\" and takes the whole match ({scoreStr})!",
    "CHECKMATE! {player} completes the Bingo line in {game}—gg go next!",
  ],
  streak: [
    "HOLD ON—{player} is on a {streak}-square heater! Somebody check if {rival} is AFK.",
    "{player} is speedrunning this board ({streak} in a row) while {rival} is still in the menus.",
    "UNANSWERED {streak}× STREAK! {player} is cooking with jet fuel right now!",
    "{player} refuses to share the board: {streak} straight claims after \"{obj}\"!",
    "Call a timeout! {player} just rattled off {streak} consecutive tiles!",
  ],
  fastTrade: [
    "OH! {delta} SECONDS LATER! {player} fires right back with \"{obj}\"—pure panic energy!",
    "BLINK AND YOU MISSED IT! {player} claps back in {delta}s with \"{obj}\"!",
    "Instant counter-punch! {delta}s after {rival}'s move, {player} locks \"{obj}\"!",
    "Zero chill in this lobby—{player} answers within {delta} seconds!",
  ],
  leadChange: [
    "PLOT TWIST! {player} snatches the lead ({scoreStr}) right out of {rival}'s hands!",
    "Call an ambulance... NOT FOR {player}! Lead change to {scoreStr}!",
    "Momentum flip! {player} jumps ahead ({scoreStr}) with \"{obj}\"!",
    "And just like that, {player} is in the driver's seat at {scoreStr}!",
  ],
  tiedUp: [
    "DEAD EVEN at {scoreStr}! The sweat levels in this room are officially hazardous.",
    "All tied up ({scoreStr})! {player} drags this race right back to square one.",
    "Neck and neck at {scoreStr} after \"{obj}\"—one slip decides it!",
  ],
  friendlyFire: [
    "Zero hesitation. {player} threw morals out the window to \"{obj}\" in {game}.",
    "Trust issues unlocked: {player} happily sacrificed an ally for bingo points.",
    "Friendly fire isn't friendly, but it IS worth 1 point for {player}!",
    "\"It was an accident,\" claims {player} while immediately screenshotting \"{obj}\".",
  ],
  funnyDeath: [
    "Gravity remains undefeated. {player} proudly threw themselves into \"{obj}\".",
    "Most gamers try to stay alive. {player} speedran the respawn screen for points.",
    "Peak tactical gaming: {player} intentionally perished in {game} and celebrated.",
    "A noble sacrifice—{player} ate dirt in {game} to lock \"{obj}\"!",
  ],
  wholesome: [
    "Wholesome break in the middle of war: {player} stopped everything to \"{obj}\".",
    "10/10 priorities. {player} paused the bloodbath just to \"{obj}\" in {game}.",
    "Cozy speedrun strats! {player} claims \"{obj}\" with pure good vibes.",
  ],
  pvp: [
    "EMOTIONAL DAMAGE! {player} looked {rival} dead in the eye and took \"{obj}\".",
    "That match just became permanent group-chat lore. Point to {player}!",
    "Direct hit! {player} asserts dominance in {game} with \"{obj}\"!",
    "No hiding behind single-player here—{player} took \"{obj}\" head-on!",
  ],
  anyGame: [
    "Big brain wildcard! {player} pulled {usedGame} out of their pocket for \"{obj}\"!",
    "Creative routing: {player} casually booted up {usedGame} just to snipe \"{obj}\".",
    "No game attached? No problem—{player} flexed {usedGame} to claim \"{obj}\"!",
    "Deep backlog strats! {player} burned their {usedGame} pick on \"{obj}\".",
  ],
  hardSquare: [
    "RESPECT! {player} actually knocked out a 3-pip hard tile: \"{obj}\"!",
    "No easy tiles needed—{player} flexes with a Hard claim (\"{obj}\") in {game}!",
    "Heavy hitter! {player} conquers \"{obj}\" in {game} at {elapsed}.",
  ],
  loot: [
    "Shiny object detected! {player}'s loot-goblin instincts paid off with \"{obj}\".",
    "{player} can't resist free loot—\"{obj}\" locked in {game}!",
    "Pure dopamine: {player} cashed in \"{obj}\" in {game}.",
  ],
  general: [
    "Clean execution by {player}—\"{obj}\" locked in {game} at {elapsed}.",
    "{player} crosses off \"{obj}\" in {game} and keeps the pressure on!",
    "Smooth pickup! {player} claims \"{obj}\" ({game}) without breaking stride.",
    "Another tile off the board—{player} locks \"{obj}\" in {game}!",
    "{player} puts \"{obj}\" in the bag ({game}) at {elapsed}.",
  ],
};

export function buildMatchReplayTimeline(params: {
  match: Match;
  players: MatchPlayer[];
  squares: BoardSquare[];
}): ReplayStep[] {
  const { match, players, squares } = params;
  const orderedBoard = [...squares].sort((a, b) =>
    a.rowIndex !== b.rowIndex
      ? a.rowIndex - b.rowIndex
      : a.colIndex - b.colIndex
  );
  const gridIndexById = new Map(orderedBoard.map((sq, idx) => [sq.id, idx]));

  const claimedSquares = squares
    .filter((s) => s.claimedByUserId && s.status === "claimed")
    .sort((a, b) =>
      (a.claimedAt ?? "").localeCompare(b.claimedAt ?? "")
    );

  if (claimedSquares.length === 0) return [];

  const startedMs = match.startedAt
    ? new Date(match.startedAt).getTime()
    : claimedSquares[0].claimedAt
    ? new Date(claimedSquares[0].claimedAt).getTime()
    : Date.now();

  const runningScores: Record<string, number> = {};
  for (const p of players) runningScores[p.userId] = 0;

  let prevClaimerId: string | null = null;
  let currentStreak = 0;
  let prevClaimMs: number | null = null;

  const steps: ReplayStep[] = [];

  claimedSquares.forEach((sq, idx) => {
    const claimer =
      players.find((p) => p.userId === sq.claimedByUserId) ?? players[0];
    const rival =
      players.find((p) => p.userId !== claimer?.userId) ?? null;

    if (!claimer) return;

    const claimMs = sq.claimedAt
      ? new Date(sq.claimedAt).getTime()
      : startedMs + (idx + 1) * 60_000;
    const elapsedSeconds = Math.max(0, Math.round((claimMs - startedMs) / 1000));
    const deltaSeconds =
      prevClaimMs !== null
        ? Math.max(0, Math.round((claimMs - prevClaimMs) / 1000))
        : null;

    const prevMyScore = runningScores[claimer.userId] ?? 0;
    const prevRivalScore = rival ? (runningScores[rival.userId] ?? 0) : 0;

    runningScores[claimer.userId] = prevMyScore + 1;
    const myScore = runningScores[claimer.userId];
    const rivalScore = prevRivalScore;

    if (prevClaimerId === claimer.userId) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }

    const isLastClaim = idx === claimedSquares.length - 1;
    const isWinningClaim =
      isLastClaim &&
      match.status === "completed" &&
      match.winnerUserId === claimer.userId;

    const scoreStr = rival
      ? `${myScore}–${rivalScore}`
      : `${myScore} pts`;
    const gameDisplay = sq.isAnyGame
      ? sq.claimedGameTitle || "Any Game"
      : sq.gameTitle;

    const vars = {
      player: claimer.displayName,
      rival: rival?.displayName ?? "their rival",
      obj: sq.objectiveTitle,
      game: gameDisplay,
      usedGame: sq.claimedGameTitle || "a wildcard game",
      elapsed: formatElapsed(elapsedSeconds),
      delta: deltaSeconds ?? 0,
      streak: currentStreak,
      scoreStr,
    };

    const lowerTitle = `${sq.objectiveTitle} ${sq.objectiveDescription}`.toLowerCase();
    const isFriendlyFire = /\b(ally|teammate|stratagem|c4|shovel|goo|friendly fire|betray)\b/.test(
      lowerTitle
    );
    const isFunnyDeath = /\b(die|fall|boulder|grave|2 minutes|self-damage)\b/.test(
      lowerTitle
    );
    const isWholesome = /\b(pet|cerberus|animal|emote|customize)\b/.test(
      lowerTitle
    );

    let triggerBadge = "LOCKED";
    let linePool = LINES.general;

    if (isWinningClaim) {
      const margin = Math.abs(myScore - rivalScore);
      if (match.winningLine && match.winningLine.length > 0 && margin <= 1) {
        triggerBadge = "🏆 NAIL-BITER BINGO";
        linePool = LINES.winningClose;
      } else if (match.winningLine && match.winningLine.length > 0) {
        triggerBadge = "🏆 WINNING BINGO";
        linePool = LINES.winningBingo;
      } else if (margin <= 1) {
        triggerBadge = "🏆 PHOTO FINISH";
        linePool = LINES.winningClose;
      } else if (margin >= 3) {
        triggerBadge = "🏆 DOMINANT FINISH";
        linePool = LINES.winningBlowout;
      } else {
        triggerBadge = "🏆 MATCH WINNER";
        linePool = LINES.winningBingo;
      }
    } else if (idx === 0) {
      if (elapsedSeconds <= 90) {
        triggerBadge = "⚡ SPEEDRUN OPENER";
        linePool = LINES.speedrunOpener;
      } else {
        triggerBadge = "🩸 FIRST BLOOD";
        linePool = LINES.firstBlood;
      }
    } else if (
      deltaSeconds !== null &&
      deltaSeconds <= 45 &&
      prevClaimerId !== claimer.userId
    ) {
      triggerBadge = `⚡ ${deltaSeconds}s CLAPBACK`;
      linePool = LINES.fastTrade;
    } else if (currentStreak >= 3) {
      triggerBadge = `🔥 ${currentStreak}× HEATER`;
      linePool = LINES.streak;
    } else if (prevMyScore <= prevRivalScore && myScore > rivalScore) {
      triggerBadge = "🔄 LEAD CHANGE";
      linePool = LINES.leadChange;
    } else if (prevMyScore < prevRivalScore && myScore === rivalScore) {
      triggerBadge = "⚖️ TIED UP";
      linePool = LINES.tiedUp;
    } else if (isFriendlyFire) {
      triggerBadge = "💣 BETRAYAL";
      linePool = LINES.friendlyFire;
    } else if (isFunnyDeath) {
      triggerBadge = "💀 GRAVITY WINS";
      linePool = LINES.funnyDeath;
    } else if (isWholesome) {
      triggerBadge = "🐾 WHOLESOME";
      linePool = LINES.wholesome;
    } else if (sq.isAnyGame) {
      triggerBadge = "🃏 WILDCARD PICK";
      linePool = LINES.anyGame;
    } else if (sq.category === "pvp") {
      triggerBadge = "⚔️ HEAD-TO-HEAD";
      linePool = LINES.pvp;
    } else if (sq.difficulty === 3) {
      triggerBadge = "💎 HARD TILE";
      linePool = LINES.hardSquare;
    } else if (currentStreak === 2) {
      triggerBadge = "🔥 BACK-TO-BACK";
      linePool = LINES.streak;
    } else if (sq.category === "loot") {
      triggerBadge = "💰 LOOT GOBLIN";
      linePool = LINES.loot;
    }

    const commentary = fill(pickLine(linePool, `${sq.id}:${idx}:${triggerBadge}`), vars);

    steps.push({
      stepIndex: idx,
      square: sq,
      squareGridIndex: gridIndexById.get(sq.id) ?? 0,
      claimer,
      rival,
      elapsedSeconds,
      elapsedLabel: formatElapsed(elapsedSeconds),
      deltaSeconds,
      scoreSnapshot: { ...runningScores },
      triggerBadge,
      commentary,
      isWinningClaim,
    });

    prevClaimerId = claimer.userId;
    prevClaimMs = claimMs;
  });

  return steps;
}
