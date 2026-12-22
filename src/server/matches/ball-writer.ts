import { applyBall, isInningsComplete, emptyScoreboard } from "./scoreboard";
import { toBallDto, type BallDto } from "./ball-dto";
import prisma from "../db/prisma";
import type { GeneratedBall } from "../simulator/generator";

export type WriteResult = {
  ball: BallDto;
  inningsComplete: boolean;
  scoreboard: ReturnType<typeof applyBall>;
};

export async function writeBall(matchId: string, inningsNumber: number, gen: GeneratedBall): Promise<WriteResult> {
  return prisma.$transaction(async (tx) => {
    // Serialise writers for this match. A second writer waits here until we commit.
    const locked = await tx.$queryRaw<{ oversPerInnings: number }[]>`
      SELECT "oversPerInnings" FROM "Match" WHERE id = ${matchId} FOR UPDATE`;
    if (locked.length === 0) throw new Error(`Match "${matchId}" not found`);
    const oversPerInnings = locked[0].oversPerInnings;

    const innings = await tx.innings.findUnique({
      where: { matchId_inningsNumber: { matchId, inningsNumber } },
    });
    if (!innings) throw new Error(`Innings ${inningsNumber} of match "${matchId}" not found`);
    if (innings.isCompleted) throw new Error(`Innings ${inningsNumber} of match "${matchId}" is already complete`);

    const last = await tx.ball.aggregate({
      where: { innings: { matchId } },
      _max: { seq: true },
    });
    const seq = (last._max.seq ?? 0) + 1;

    const row = await tx.ball.create({
      data: {
        inningsId: innings.id,
        seq,
        overIndex: gen.overIndex,
        ballInOver: gen.ballInOver,
        runs: gen.runs,
        extras: gen.extras,
        extraType: gen.extraType,
        totalRuns: gen.totalRuns,
        isLegal: gen.isLegal,
        wicket: gen.wicket,
        wicketType: gen.wicketType,
        batterName: gen.batterName,
        bowlerName: gen.bowlerName,
      },
      include: { innings: { select: { inningsNumber: true } }, commentary: { select: { content: true } } },
    });

    // Update innings totals using the same scoring rules as the scoreboard module.
    const before = { ...emptyScoreboard(), runs: innings.totalRuns, wickets: innings.totalWickets, legalBalls: innings.legalBalls };
    const after = applyBall(before, gen);
    const complete = isInningsComplete(after, oversPerInnings);

    await tx.innings.update({
      where: { id: innings.id },
      data: {
        totalRuns: after.runs,
        totalWickets: after.wickets,
        legalBalls: after.legalBalls,
        isCompleted: complete,
      },
    });

    return { ball: toBallDto(row), inningsComplete: complete, scoreboard: after };
  });
}