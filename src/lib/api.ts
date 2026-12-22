export type BallDto = {
  type: "ball";
  seq: number;
  id: string;
  innings: number;
  over: number;
  ball: number;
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

export type Scoreboard = { runs: number; wickets: number; legalBalls: number; extras: number; overs: string; runRate: number };

export type Snapshot = {
  match: { id: string; title: string; teamA: string; teamB: string; teamAShort: string; teamBShort: string; venue: string; status: string; oversPerInnings: number; resultText: string | null };
  innings: { number: number; label: number; battingTeam: string; bowlingTeam: string; completed: boolean };
  scoreboard: Scoreboard;
  target: number | null;
  lastSeq: number;
};

export type MatchSummary = {
  id: string; title: string; teamA: string; teamB: string; teamAShort: string; teamBShort: string;
  venue: string; status: string; oversPerInnings: number;
  innings: { innings: number; battingTeam: string; runs: number; wickets: number; overs: string; completed: boolean }[];
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  matches: () => getJson<{ matches: MatchSummary[] }>("/api/matches"),
  snapshot: (id: string) => getJson<Snapshot>(`/api/matches/${id}/scoreboard`),
  balls: (id: string, since: number) => getJson<{ balls: BallDto[] }>(`/api/matches/${id}/balls?since=${since}`),
};