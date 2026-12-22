export type BallInput = {
  totalRuns: number;
  extras: number;
  isLegal: boolean;
  wicket: boolean;
};

export type Scoreboard = {
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
  overs: string; // "3.2"
  runRate: number; // 2 decimals
};

export const BALLS_PER_OVER = 6;
export const MAX_WICKETS = 10;

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / BALLS_PER_OVER)}.${legalBalls % BALLS_PER_OVER}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Math.round(((runs * BALLS_PER_OVER) / legalBalls) * 100) / 100;
}

function build(runs: number, wickets: number, legalBalls: number, extras: number): Scoreboard {
  return {
    runs,
    wickets,
    legalBalls,
    extras,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
  };
}

export const emptyScoreboard = (): Scoreboard => build(0, 0, 0, 0);

// Add one ball to an existing scoreboard (used by the simulator and the live UI).
export function applyBall(sb: Scoreboard, ball: BallInput): Scoreboard {
  return build(
    sb.runs + ball.totalRuns,
    sb.wickets + (ball.wicket ? 1 : 0),
    sb.legalBalls + (ball.isLegal ? 1 : 0),
    sb.extras + ball.extras,
  );
}

// Rebuild the scoreboard from scratch. This is the source of truth.
export function computeScoreboard(balls: BallInput[]): Scoreboard {
  return balls.reduce(applyBall, emptyScoreboard());
}

export function isInningsComplete(sb: Scoreboard, oversPerInnings: number): boolean {
  return sb.legalBalls >= oversPerInnings * BALLS_PER_OVER || sb.wickets >= MAX_WICKETS;
}