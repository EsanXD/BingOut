import { EventEmitter } from "events";

export interface MatchUpdateSignal {
  matchId: string;
  reason: string;
  timestamp: number;
}

const globalForRealtime = globalThis as unknown as {
  __scMatchEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForRealtime.__scMatchEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForRealtime.__scMatchEmitter = emitter;
  }
  return globalForRealtime.__scMatchEmitter;
}

export function broadcastMatchUpdate(matchId: string, reason: string): void {
  const signal: MatchUpdateSignal = {
    matchId,
    reason,
    timestamp: Date.now(),
  };
  getEmitter().emit(`match:${matchId}`, signal);
}

export function subscribeToMatch(
  matchId: string,
  listener: (signal: MatchUpdateSignal) => void
): () => void {
  const emitter = getEmitter();
  const channel = `match:${matchId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
