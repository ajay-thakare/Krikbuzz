import { z } from "zod";
import { ApiError } from "../http/errors";
import type { AuthUser } from "../auth/guard";
import { checkRequest, predictionWindow } from "./window";
import prisma from "../db/prisma";
import { FROM_DB, TO_DB } from "./scoring";

export const predictionSchema = z.object({
  innings: z.number().int().min(1),
  over: z.number().int().min(0),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

type MatchLock = {
  status: string;
  oversPerInnings: number;
  currentInningsNumber: number;
};

export async function createPrediction(
  user: AuthUser,
  matchId: string,
  input: z.infer<typeof predictionSchema>,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      // FOR SHARE conflicts with the ball writer's FOR UPDATE: a prediction and a ball can never interleave.
      const rows = await tx.$queryRaw<MatchLock[]>`
        SELECT "status"::text AS status, "oversPerInnings", "currentInningsNumber"
        FROM "Match" WHERE id = ${matchId} FOR SHARE`;
      if (rows.length === 0)
        throw new ApiError(
          404,
          "MATCH_NOT_FOUND",
          `Match "${matchId}" not found`,
        );
      const m = rows[0];

      const innings = await tx.innings.findUnique({
        where: {
          matchId_inningsNumber: {
            matchId,
            inningsNumber: m.currentInningsNumber,
          },
        },
      });
      if (!innings) {
        throw new ApiError(
          409,
          "PREDICTION_CLOSED",
          "Predictions are closed right now",
          {
            reason: "INNINGS_COMPLETE",
            currentInnings: m.currentInningsNumber,
            nextOver: null,
          },
        );
      }

      const lastBall = await tx.ball.findFirst({
        where: { inningsId: innings.id },
        orderBy: { seq: "desc" },
        select: { overIndex: true },
      });

      const window = predictionWindow({
        matchStatus: m.status as "UPCOMING" | "LIVE" | "COMPLETED",
        currentInnings: m.currentInningsNumber,
        inningsCompleted: innings.isCompleted,
        oversPerInnings: m.oversPerInnings,
        lastBallOver: lastBall?.overIndex ?? null,
      });
      const rejection = checkRequest(window, input);
      if (rejection) {
        throw new ApiError(409, "PREDICTION_CLOSED", rejection.message, {
          reason: rejection.reason,
          currentInnings: window.innings,
          nextOver: window.open ? window.over : null,
        });
      }

      const existing = await tx.prediction.findUnique({
        where: {
          userId_inningsId_overIndex: {
            userId: user.id,
            inningsId: innings.id,
            overIndex: input.over,
          },
        },
        select: { id: true },
      });
      if (existing)
        throw new ApiError(
          409,
          "PREDICTION_EXISTS",
          "You already predicted this over",
        );

      return tx.prediction.create({
        data: {
          userId: user.id,
          matchId,
          inningsId: innings.id,
          overIndex: input.over,
          bucket: TO_DB[input.bucket],
        },
      });
    });
  } catch (e) {
    // two requests from the same fan racing: the unique index decides
    if ((e as { code?: string }).code === "P2002") {
      throw new ApiError(
        409,
        "PREDICTION_EXISTS",
        "You already predicted this over",
      );
    }
    throw e;
  }
}

export function toPredictionDto(
  p: {
    id: string;
    matchId: string;
    overIndex: number;
    bucket: keyof typeof FROM_DB;
    points: number | null;
    createdAt: Date;
  },
  innings: number,
) {
  return {
    id: p.id,
    matchId: p.matchId,
    innings,
    over: p.overIndex,
    bucket: FROM_DB[p.bucket],
    points: p.points,
    createdAt: p.createdAt.toISOString(),
  };
}

export async function getWindow(matchId: string) {
  const m = await prisma.match.findUnique({ where: { id: matchId } });
  if (!m)
    throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const innings = await prisma.innings.findUnique({
    where: {
      matchId_inningsNumber: { matchId, inningsNumber: m.currentInningsNumber },
    },
  });
  if (!innings)
    return {
      open: false as const,
      innings: m.currentInningsNumber,
      reason: "INNINGS_COMPLETE" as const,
    };

  const lastBall = await prisma.ball.findFirst({
    where: { inningsId: innings.id },
    orderBy: { seq: "desc" },
    select: { overIndex: true },
  });

  return predictionWindow({
    matchStatus: m.status,
    currentInnings: m.currentInningsNumber,
    inningsCompleted: innings.isCompleted,
    oversPerInnings: m.oversPerInnings,
    lastBallOver: lastBall?.overIndex ?? null,
  });
}

export async function listMyPredictions(
  userId: string,
  matchId: string,
  limit = 50,
) {
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match)
    throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const rows = await prisma.prediction.findMany({
    where: { userId, matchId },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { innings: { select: { inningsNumber: true } } },
  });
  return rows.map((r) => toPredictionDto(r, r.innings.inningsNumber));
}
