import prisma from "../db/prisma";
import { ApiError } from "../http/errors";
import { computeScoreboard } from "./scoreboard";

export async function getSnapshot(matchId: string) {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match) throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const innings = await prisma.innings.findUnique({
    where: { matchId_inningsNumber: { matchId, inningsNumber: match.currentInningsNumber } },
    include: {
      balls: {
        orderBy: { seq: "asc" },
        select: { totalRuns: true, extras: true, isLegal: true, wicket: true },
      },
    },
  });

  const sb = computeScoreboard(innings?.balls ?? []);
  const last = await prisma.ball.aggregate({ where: { innings: { matchId } }, _max: { seq: true } });
  const n = match.currentInningsNumber;

  return {
    match: {
      id: match.id,
      title: match.title,
      teamA: match.teamA,
      teamB: match.teamB,
      teamAShort: match.teamAShort,
      teamBShort: match.teamBShort,
      venue: match.venue,
      status: match.status.toLowerCase(),
      oversPerInnings: match.oversPerInnings,
      resultText: match.resultText,
    },
    innings: {
      number: n,
      label: ((n - 1) % 2) + 1, // 1st or 2nd innings of the current cycle
      battingTeam: innings?.battingTeam ?? match.teamA,
      bowlingTeam: innings?.bowlingTeam ?? match.teamB,
      completed: innings?.isCompleted ?? false,
    },
    scoreboard: sb,
    target: match.targetRuns,
    lastSeq: last._max.seq ?? 0,
  };
}