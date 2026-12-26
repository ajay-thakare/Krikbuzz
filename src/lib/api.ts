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

export type Scoreboard = {
  runs: number;
  wickets: number;
  legalBalls: number;
  extras: number;
  overs: string;
  runRate: number;
};

export type Snapshot = {
  match: {
    id: string;
    title: string;
    teamA: string;
    teamB: string;
    teamAShort: string;
    teamBShort: string;
    venue: string;
    status: string;
    oversPerInnings: number;
    resultText: string | null;
  };
  innings: {
    number: number;
    label: number;
    battingTeam: string;
    bowlingTeam: string;
    completed: boolean;
  };
  scoreboard: Scoreboard;
  target: number | null;
  lastSeq: number;
};

export type MatchSummary = {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  venue: string;
  status: string;
  oversPerInnings: number;
  innings: {
    innings: number;
    battingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    completed: boolean;
  }[];
};

export type ChatMessage = {
  id: string;
  matchId: string;
  userId: string;
  name: string;
  text: string;
  createdAt: string;
};

export class ApiClientError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  opts: { method?: string; token?: string | null; body?: unknown } = {},
): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? "GET",
    cache: "no-store",
    headers: {
      ...(opts.body !== undefined
        ? { "Content-Type": "application/json" }
        : {}),
      ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = json?.error;
    const detailText =
      err?.code === "VALIDATION_ERROR" && Array.isArray(err.details)
        ? err.details.map((d: { message: string }) => d.message).join(", ")
        : null;
    throw new ApiClientError(
      res.status,
      err?.code ?? "ERROR",
      detailText ?? err?.message ?? `Request failed (${res.status})`,
      err?.details,
    );
  }
  return json as T;
}

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: "fan" | "admin";
};

export type AuthResult = { token: string; user: AuthUser };

export type PredictionWindow =
  | { open: true; innings: number; over: number }
  | { open: false; innings: number; reason: string };

export type MyPrediction = {
  id: string;
  matchId: string;
  innings: number;
  over: number;
  bucket: string;
  points: number | null;
  createdAt: string;
};

export type LeaderboardRow = {
  rank: number;
  userId: string;
  name: string;
  points: number;
  predictions: number;
  exact: number;
};

export type InningsSummary = {
  innings: number;
  battingTeam: string;
  highlights: string[];
  source: "AI" | "FALLBACK";
};

export const api = {
  matches: () => request<{ matches: MatchSummary[] }>("/api/matches"),
  snapshot: (id: string) => request<Snapshot>(`/api/matches/${id}/scoreboard`),
  balls: (id: string, since: number) =>
    request<{ balls: BallDto[] }>(`/api/matches/${id}/balls?since=${since}`),

  login: (body: { email: string; password: string }) =>
    request<AuthResult>("/api/auth/login", { method: "POST", body }),
  signup: (body: { email: string; password: string; name: string }) =>
    request<AuthResult>("/api/auth/signup", { method: "POST", body }),
  me: (token: string) => request<{ user: AuthUser }>("/api/auth/me", { token }),

  predictionWindow: (id: string) =>
    request<PredictionWindow>(`/api/matches/${id}/predictions/window`),
  myPredictions: (id: string, token: string) =>
    request<{ predictions: MyPrediction[] }>(
      `/api/matches/${id}/predictions?limit=10`,
      { token },
    ),
  predict: (
    id: string,
    token: string,
    body: { innings: number; over: number; bucket: string },
  ) =>
    request<{ prediction: MyPrediction }>(`/api/matches/${id}/predictions`, {
      method: "POST",
      token,
      body,
    }),
  leaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardRow[] }>(
      `/api/matches/${id}/leaderboard?limit=10`,
    ),

  ask: (id: string, question: string) =>
    request<{ answer: string }>(`/api/matches/${id}/ask`, {
      method: "POST",
      body: { question },
    }),

  summary: (id: string) =>
    request<{ summary: InningsSummary | null }>(`/api/matches/${id}/summary`),

  chat: (id: string) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat?limit=50`),
  sendChat: (id: string, token: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${id}/chat`, {
      method: "POST",
      token,
      body: { text },
    }),
};
