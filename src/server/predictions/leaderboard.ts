import prisma from "../db/prisma";
import { ApiError } from "../http/errors";

export async function getLeaderboard(matchId: string, limit = 50) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match)
    throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const grouped = await prisma.prediction.groupBy({
    by: ["userId"],
    where: { matchId, points: { not: null } },
    _sum: { points: true },
    _count: { _all: true },
  });

  const users = await prisma.user.findMany({
    where: { id: { in: grouped.map((g) => g.userId) } },
    select: { id: true, name: true },
  });
  const names = new Map(users.map((u) => [u.id, u.name]));

  // exact-bucket hits, for the tie-break
  const exact = await prisma.prediction.groupBy({
    by: ["userId"],
    where: { matchId, points: 10 },
    _count: { _all: true },
  });
  const exactBy = new Map(exact.map((e) => [e.userId, e._count._all]));

  const rows = grouped
    .map((g) => ({
      userId: g.userId,
      name: names.get(g.userId) ?? "Fan",
      points: g._sum.points ?? 0,
      predictions: g._count._all,
      exact: exactBy.get(g.userId) ?? 0,
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.exact - a.exact ||
        a.name.localeCompare(b.name) ||
        a.userId.localeCompare(b.userId),
    );

  // standard competition ranking: equal points and equal exact hits share a rank
  let prev: { points: number; exact: number; rank: number } | null = null;
  const ranked = rows.slice(0, limit).map((r, i) => {
    const rank =
      prev && prev.points === r.points && prev.exact === r.exact
        ? prev.rank
        : i + 1;
    prev = { points: r.points, exact: r.exact, rank };
    return { rank, ...r };
  });

  return { matchId, leaderboard: ranked };
}
