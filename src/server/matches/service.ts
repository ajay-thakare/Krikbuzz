import prisma from "../db/prisma";

export async function listMatches() {
  const matches = await prisma.match.findMany({
    orderBy: [{ status: "asc" }, { startsAt: "desc" }],
    include: {
      innings: {
        orderBy: { inningsNumber: "asc" },
        select: {
          inningsNumber: true,
          battingTeam: true,
          totalRuns: true,
          totalWickets: true,
          legalBalls: true,
          isCompleted: true,
        },
      },
    },
  });

  return matches.map((m) => ({
    id: m.id,
    title: m.title,
    teamA: m.teamA,
    teamB: m.teamB,
    teamAShort: m.teamAShort,
    teamBShort: m.teamBShort,
    venue: m.venue,
    matchType: m.matchType,
    oversPerInnings: m.oversPerInnings,
    status: m.status.toLowerCase(), // "upcoming" | "live" | "completed"
    currentInnings: m.currentInningsNumber,
    targetRuns: m.targetRuns,
    resultText: m.resultText,
    startsAt: m.startsAt,
    innings: m.innings.map((i) => ({
      innings: i.inningsNumber,
      battingTeam: i.battingTeam,
      runs: i.totalRuns,
      wickets: i.totalWickets,
      overs: `${Math.floor(i.legalBalls / 6)}.${i.legalBalls % 6}`, // legal balls only
      completed: i.isCompleted,
    })),
  }));
}