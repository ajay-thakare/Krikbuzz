export const CHAT_LIMIT = 5;
export const CHAT_WINDOW_MS = 10_000;

// Sliding window, kept in memory: enough while there is one instance.
// Rejected attempts are not recorded, so spamming does not extend the block.
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  let lastSweep = 0;

  return function take(key: string, now = Date.now()) {
    // drop idle users now and then so the map does not grow forever
    if (now - lastSweep >= windowMs) {
      for (const [k, times] of hits) {
        if (now - times[times.length - 1] >= windowMs) hits.delete(k);
      }
      lastSweep = now;
    }

    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(key, recent);
      return {
        allowed: false as const,
        retryAfterMs: recent[0] + windowMs - now,
      };
    }
    recent.push(now);
    hits.set(key, recent);
    return { allowed: true as const };
  };
}

// On globalThis so that dev reloads do not reset the counters.
const g = globalThis as {
  krikbuzzChatLimiter?: ReturnType<typeof createRateLimiter>;
};
export const takeChatSlot = (g.krikbuzzChatLimiter ??= createRateLimiter(
  CHAT_LIMIT,
  CHAT_WINDOW_MS,
));
