import prisma from "../db/prisma";
import { ApiError } from "../http/errors";
import { answer, type Game } from "./answer";
import { routeQuestion } from "./route-question";

// "The match" is the current pair of innings: the demo loops forever.
async function loadGame(matchId: string): Promise<Game> {
  const match = await prisma.match.findUnique({ where: { id: matchId } });
  if (!match)
    throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);

  const current = match.currentInningsNumber;
  const first = current % 2 === 1 ? current : current - 1; // odd innings start a game
  const innings = await prisma.innings.findMany({
    where: { matchId, inningsNumber: { in: [first, first + 1] } },
    orderBy: { inningsNumber: "asc" },
    include: { balls: { orderBy: { seq: "asc" } } },
  });
  return {
    teams: [match.teamA, match.teamB],
    oversPerInnings: match.oversPerInnings,
    innings,
  };
}

export async function askMatch(
  matchId: string,
  question: string,
): Promise<string> {
  const game = await loadGame(matchId);
  return answer(game, await routeQuestion(question, game));
}
