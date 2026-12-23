export type WindowInput = {
  matchStatus: "UPCOMING" | "LIVE" | "COMPLETED";
  currentInnings: number;
  inningsCompleted: boolean;
  oversPerInnings: number;
  lastBallOver: number | null; // overIndex of the newest ball in the current innings
};

export type PredictionWindow =
  | { open: true; innings: number; over: number }
  | { open: false; innings: number; reason: "MATCH_NOT_LIVE" | "INNINGS_COMPLETE" | "NO_MORE_OVERS" };

export function predictionWindow(i: WindowInput): PredictionWindow {
  if (i.matchStatus !== "LIVE") return { open: false, innings: i.currentInnings, reason: "MATCH_NOT_LIVE" };
  if (i.inningsCompleted) return { open: false, innings: i.currentInnings, reason: "INNINGS_COMPLETE" };
  const over = (i.lastBallOver ?? -1) + 1;
  if (over >= i.oversPerInnings) return { open: false, innings: i.currentInnings, reason: "NO_MORE_OVERS" };
  return { open: true, innings: i.currentInnings, over };
}

export type Rejection = {
  reason: "MATCH_NOT_LIVE" | "INNINGS_COMPLETE" | "NO_MORE_OVERS" | "STALE_INNINGS" | "OVER_LOCKED" | "OVER_NOT_NEXT";
  message: string;
};

// null means the request is exactly the open over of the current innings.
export function checkRequest(w: PredictionWindow, req: { innings: number; over: number }): Rejection | null {
  if (!w.open) return { reason: w.reason, message: "Predictions are closed right now" };
  if (req.innings !== w.innings) {
    return { reason: "STALE_INNINGS", message: `Innings ${req.innings} is not the current innings` };
  }
  if (req.over < w.over) return { reason: "OVER_LOCKED", message: `Over ${req.over} has already started` };
  if (req.over > w.over) return { reason: "OVER_NOT_NEXT", message: `Only over ${w.over} is open for predictions` };
  return null;
}