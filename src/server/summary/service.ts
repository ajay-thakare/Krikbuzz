import prisma from "../db/prisma";
import { writeHighlights } from "./highlights";

export type InningsSummary = {
  innings: number;
  battingTeam: string;
  highlights: string[];
  source: "AI" | "FALLBACK";
};

// Kept in memory and shared with server.ts. After a restart it is simply rebuilt.
const g = globalThis as {
  krikbuzzSummaries?: Map<string, Promise<InningsSummary>>;
};
const cache = (g.krikbuzzSummaries ??= new Map<
  string,
  Promise<InningsSummary>
>());

// Summary of the latest finished innings, null if none has finished yet, or
// undefined for an unknown match. server.ts imports this file, so it must not
// import anything from Next.js (such as http/errors).
export async function latestSummary(
  matchId: string,
): Promise<InningsSummary | null | undefined> {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match) return undefined;

  const innings = await prisma.innings.findFirst({
    where: { matchId, isCompleted: true },
    orderBy: { inningsNumber: "desc" },
  });
  if (!innings) return null;

  const key = `${matchId}:${innings.inningsNumber}`;
  let summary = cache.get(key);
  if (!summary) {
    // cache the promise, so fans arriving together share one AI call
    summary = (async () => {
      const balls = await prisma.ball.findMany({
        where: { inningsId: innings.id },
        orderBy: { seq: "asc" },
      });
      const written = await writeHighlights({ ...innings, balls });
      return {
        innings: innings.inningsNumber,
        battingTeam: innings.battingTeam,
        ...written,
      };
    })();
    cache.set(key, summary);
    summary.catch(() => cache.delete(key));
    if (cache.size > 20) cache.delete(cache.keys().next().value!);
  }
  return summary;
}
