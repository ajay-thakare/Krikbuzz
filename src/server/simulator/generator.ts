import { BALLS_PER_OVER, MAX_WICKETS } from "../matches/scoreboard";

export type ExtraKind = "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";

export type InningsState = {
  legalBalls: number; // legal balls bowled so far
  deliveries: number; // deliveries bowled in the current over (incl. extras)
  wickets: number;
  striker: number; // index into batters
  nonStriker: number;
  nextBatter: number; // index of the next batter to come in
  lastBowlerIdx: number | null;
  bowlerIdx: number;
};

export type GeneratedBall = {
  overIndex: number;
  ballInOver: number;
  runs: number;
  extras: number;
  extraType: ExtraKind;
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  batterName: string;
  bowlerName: string;
};

type Outcome = "dot" | "one" | "two" | "three" | "four" | "six" | "wicket" | "wide" | "noball" | "bye" | "legbye";

const WEIGHTS: [Outcome, number][] = [
  ["dot", 28], ["one", 28], ["two", 8], ["three", 1], ["four", 11], ["six", 6],
  ["wicket", 5], ["wide", 5], ["noball", 2], ["bye", 3], ["legbye", 3],
];
const TOTAL_WEIGHT = WEIGHTS.reduce((s, [, w]) => s + w, 0);

const WICKET_TYPES = ["bowled", "caught", "caught", "lbw", "run out", "stumped"];

export function newInningsState(): InningsState {
  return { legalBalls: 0, deliveries: 0, wickets: 0, striker: 0, nonStriker: 1, nextBatter: 2, lastBowlerIdx: null, bowlerIdx: 0 };
}

function pickOutcome(rand: () => number): Outcome {
  let r = rand() * TOTAL_WEIGHT;
  for (const [o, w] of WEIGHTS) {
    r -= w;
    if (r < 0) return o;
  }
  return "dot";
}

function pick<T>(arr: T[], rand: () => number): T {
  return arr[Math.min(arr.length - 1, Math.floor(rand() * arr.length))];
}

export function generateBall(
  state: InningsState,
  squads: { batting: { batters: string[] }; bowling: { bowlers: string[] } },
  rand: () => number,
): { ball: GeneratedBall; next: InningsState } {
  const outcome = pickOutcome(rand);

  let runs = 0, extras = 0, extraType: ExtraKind = "NONE", isLegal = true, wicket = false, wicketType: string | null = null;

  switch (outcome) {
    case "one": runs = 1; break;
    case "two": runs = 2; break;
    case "three": runs = 3; break;
    case "four": runs = 4; break;
    case "six": runs = 6; break;
    case "wicket": wicket = true; wicketType = pick(WICKET_TYPES, rand); break;
    case "wide": extras = 1; extraType = "WIDE"; isLegal = false; break;
    case "noball": {
      extras = 1; extraType = "NO_BALL"; isLegal = false;
      runs = pick([0, 0, 1, 2, 4, 6], rand); // bat runs off the free hit
      break;
    }
    case "bye": extras = 1 + Math.floor(rand() * 2); extraType = "BYE"; break;
    case "legbye": extras = 1 + Math.floor(rand() * 2); extraType = "LEG_BYE"; break;
  }

  const totalRuns = runs + extras;
  const overIndex = Math.floor(state.legalBalls / BALLS_PER_OVER);
  const ballInOver = state.deliveries + 1;

  const ball: GeneratedBall = {
    overIndex,
    ballInOver,
    runs,
    extras,
    extraType,
    totalRuns,
    isLegal,
    wicket,
    wicketType,
    batterName: squads.batting.batters[state.striker],
    bowlerName: squads.bowling.bowlers[state.bowlerIdx],
  };

  // ---- advance state ----
  const next: InningsState = { ...state };
  next.deliveries = state.deliveries + 1;
  if (isLegal) next.legalBalls = state.legalBalls + 1;
  if (wicket) {
    next.wickets = state.wickets + 1;
    next.striker = state.nextBatter;
    next.nextBatter = state.nextBatter + 1;
  }

  // odd completed runs swap the strike (bat runs only; byes and leg byes are run too)
  const ranRuns = outcome === "bye" || outcome === "legbye" ? extras : runs;
  if (ranRuns % 2 === 1) {
    [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
  }

  // end of over: swap ends, new bowler, reset the delivery counter
  if (isLegal && next.legalBalls % BALLS_PER_OVER === 0) {
    [next.striker, next.nonStriker] = [next.nonStriker, next.striker];
    next.deliveries = 0;
    next.lastBowlerIdx = state.bowlerIdx;
    const nBowlers = squads.bowling.bowlers.length;
    next.bowlerIdx = (state.bowlerIdx + 1) % nBowlers;
  }

  // guard: ran out of batters (10 wickets ends the innings before this matters)
  if (next.wickets >= MAX_WICKETS) {
    next.nextBatter = Math.min(next.nextBatter, squads.batting.batters.length - 1);
  }

  return { ball, next };
}

// Mulberry32: small, fast, seedable. For tests and reproducible demos.
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}