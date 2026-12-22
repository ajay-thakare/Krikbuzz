import { z } from "zod";
import { ApiError } from "../http/errors";
import { toBallDto } from "./ball-dto";
import prisma from "../db/prisma";

export const ballsQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(5000).optional(),
});

export async function getBallsSince(matchId: string, query: z.infer<typeof ballsQuerySchema>) {
  const match = await prisma.match.findUnique({ where: { id: matchId }, select: { id: true } });
  if (!match) throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const { since, limit } = query;
  const rows = await prisma.ball.findMany({
    where: { innings: { matchId }, seq: { gt: since } },
    orderBy: { seq: "asc" },
    take: limit ? limit + 1 : undefined, // one extra row tells us whether there is more
    include: {
      innings: { select: { inningsNumber: true } },
      commentary: { select: { content: true } },
    },
  });

  const hasMore = limit !== undefined && rows.length > limit;
  const page = hasMore ? rows.slice(0, limit) : rows;
  return { balls: page.map(toBallDto), hasMore };
}