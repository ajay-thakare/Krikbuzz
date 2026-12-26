import prisma from "../db/prisma";
import { writeBall, type WriteResult } from "../matches/ball-writer";
import { generateBall, newInningsState, type InningsState } from "./generator";
import { squadFor } from "./squads";

export const BALL_INTERVAL_MS = 3000;
export const INNINGS_BREAK_MS = 5000;

type BallListener = (matchId: string, result: WriteResult) => void;

export type SimulatorHandle = {
  stop: () => void;
  onBall: (cb: BallListener) => void;
  advance: () => Promise<boolean>; // bowl now instead of waiting for the timer
};

// server.ts starts the simulator and an API route advances it. They load this
// file separately, so the running handles are shared through globalThis.
const g = globalThis as { krikbuzzSimulators?: Map<string, SimulatorHandle> };
const running = (g.krikbuzzSimulators ??= new Map<string, SimulatorHandle>());
export const getSimulator = (matchId: string) => running.get(matchId);

function pickBatters(state: InningsState) {
  return state;
}

// Rebuild generator state for an innings from what is stored.
async function resumeState(
  inningsId: string,
  legalBalls: number,
  wickets: number,
): Promise<InningsState> {
  const last = await prisma.ball.findFirst({
    where: { inningsId },
    orderBy: { seq: "desc" },
  });
  const overBalls = last
    ? await prisma.ball.count({
        where: { inningsId, overIndex: last.overIndex },
      })
    : 0;
  const overComplete = legalBalls > 0 && legalBalls % 6 === 0 && last?.isLegal;
  const state = newInningsState();
  state.legalBalls = legalBalls;
  state.wickets = wickets;
  state.deliveries = overComplete ? 0 : overBalls;
  state.nextBatter = 2 + wickets;
  state.striker = Math.min(wickets + 1, 10);
  state.nonStriker =
    Math.min(wickets, 10) === state.striker
      ? Math.min(wickets + 2, 10)
      : Math.min(wickets, 10);
  const overIndex = Math.floor(legalBalls / 6);
  state.bowlerIdx = overIndex % 5;
  state.lastBowlerIdx = overIndex > 0 ? (overIndex - 1) % 5 : null;
  return pickBatters(state);
}

export function startSimulator(matchId: string): SimulatorHandle {
  const listeners: BallListener[] = [];
  let stopped = false;
  let timer: NodeJS.Timeout | null = null;
  let inTick = false;
  let state: InningsState | null = null;
  let stateInnings = -1;

  const schedule = (ms: number) => {
    if (stopped) return;
    timer = setTimeout(tick, ms);
  };

  async function startNextInnings(
    match: { teamA: string; teamB: string; currentInningsNumber: number },
    prevRuns: number | null,
  ) {
    const next = match.currentInningsNumber + 1;
    const oddInnings = next % 2 === 1;
    const batting = oddInnings ? match.teamA : match.teamB;
    const bowling = oddInnings ? match.teamB : match.teamA;
    await prisma.$transaction([
      prisma.innings.create({
        data: {
          matchId,
          inningsNumber: next,
          battingTeam: batting,
          bowlingTeam: bowling,
        },
      }),
      prisma.match.update({
        where: { id: matchId },
        data: {
          currentInningsNumber: next,
          targetRuns: oddInnings
            ? null
            : prevRuns !== null
              ? prevRuns + 1
              : null,
          status: "LIVE",
        },
      }),
    ]);
    console.log(`[sim] innings ${next} started: ${batting} batting`);
  }

  async function tick() {
    if (stopped || inTick) return;
    inTick = true;
    let nextDelay = BALL_INTERVAL_MS;
    try {
      const match = await prisma.match.findUnique({ where: { id: matchId } });
      if (!match)
        throw new Error(`Match "${matchId}" not found. Run npm run seed:demo`);

      let innings = await prisma.innings.findUnique({
        where: {
          matchId_inningsNumber: {
            matchId,
            inningsNumber: match.currentInningsNumber,
          },
        },
      });
      if (!innings) {
        await prisma.innings.create({
          data: {
            matchId,
            inningsNumber: match.currentInningsNumber,
            battingTeam: match.teamA,
            bowlingTeam: match.teamB,
          },
        });
        innings = await prisma.innings.findUniqueOrThrow({
          where: {
            matchId_inningsNumber: {
              matchId,
              inningsNumber: match.currentInningsNumber,
            },
          },
        });
      }

      if (innings.isCompleted) {
        await startNextInnings(match, innings.totalRuns);
        state = null;
        nextDelay = INNINGS_BREAK_MS;
        return;
      }

      if (!state || stateInnings !== innings.inningsNumber) {
        state = await resumeState(
          innings.id,
          innings.legalBalls,
          innings.totalWickets,
        );
        stateInnings = innings.inningsNumber;
      }

      const squads = {
        batting: squadFor(innings.battingTeam),
        bowling: squadFor(innings.bowlingTeam),
      };
      const { ball, next } = generateBall(state, squads, Math.random);
      const result = await writeBall(matchId, innings.inningsNumber, ball);
      state = next;

      for (const cb of listeners) {
        try {
          cb(matchId, result);
        } catch (e) {
          console.error("[sim] listener error", e);
        }
      }

      if (result.inningsComplete) {
        console.log(
          `[sim] innings ${innings.inningsNumber} complete: ${result.scoreboard.runs}/${result.scoreboard.wickets}`,
        );
        nextDelay = INNINGS_BREAK_MS;
      }
    } catch (e) {
      console.error(
        "[sim] tick failed, retrying:",
        e instanceof Error ? e.message : e,
      );
      state = null; // re-sync from the database on the next tick
    } finally {
      inTick = false;
      schedule(nextDelay);
    }
  }

  console.log(
    `[sim] starting for match "${matchId}" (1 ball / ${BALL_INTERVAL_MS / 1000}s)`,
  );
  schedule(500);

  const handle: SimulatorHandle = {
    stop: () => {
      running.delete(matchId);
      stopped = true;
      if (timer) clearTimeout(timer);
    },
    onBall: (cb) => void listeners.push(cb),
    advance: async () => {
      if (stopped || inTick) return false; // a ball is already being bowled
      if (timer) clearTimeout(timer); // tick() schedules the next one itself
      await tick();
      return true;
    },
  };
  running.set(matchId, handle);
  return handle;
}
