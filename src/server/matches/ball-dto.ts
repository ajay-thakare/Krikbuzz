export type BallDbRow = {
  id: string;
  seq: number;
  overIndex: number;
  ballInOver: number;
  runs: number;
  extras: number;
  extraType: "NONE" | "WIDE" | "NO_BALL" | "BYE" | "LEG_BYE";
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  batterName: string;
  bowlerName: string;
  createdAt: Date;
  innings: { inningsNumber: number };
  commentary?: { content: string } | null;
};

export type BallDto = {
  type: "ball";
  seq: number;
  id: string;
  innings: number;
  over: number; // 0-based
  ball: number; // 1-based delivery in the over
  runs: number;
  extras: number;
  extraType: "none" | "wide" | "no_ball" | "bye" | "leg_bye";
  totalRuns: number;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  batter: string;
  bowler: string;
  commentary: string | null;
  createdAt: string;
};

export function toBallDto(b: BallDbRow): BallDto {
  return {
    type: "ball",
    seq: b.seq,
    id: b.id,
    innings: b.innings.inningsNumber,
    over: b.overIndex,
    ball: b.ballInOver,
    runs: b.runs,
    extras: b.extras,
    extraType: b.extraType.toLowerCase() as BallDto["extraType"],
    totalRuns: b.totalRuns,
    isLegal: b.isLegal,
    wicket: b.wicket,
    wicketType: b.wicketType,
    batter: b.batterName,
    bowler: b.bowlerName,
    commentary: b.commentary?.content ?? null,
    createdAt: b.createdAt.toISOString(),
  };
}