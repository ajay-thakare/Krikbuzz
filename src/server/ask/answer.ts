import { calcRunRate, formatOvers } from "../matches/scoreboard";

export type StatBall = {
  runs: number;
  totalRuns: number;
  extras: number;
  extraType: string;
  isLegal: boolean;
  wicket: boolean;
  wicketType: string | null;
  batterName: string;
  bowlerName: string;
};
export type StatInnings = {
  battingTeam: string;
  bowlingTeam: string;
  balls: StatBall[];
};
export type Game = {
  teams: string[];
  oversPerInnings: number;
  innings: StatInnings[];
};

export const INTENTS = [
  "score",
  "top_scorer",
  "top_wicket_taker",
  "player",
  "boundaries",
  "extras",
  "chase",
  "run_rate",
  "unsupported",
] as const;
export type Query = {
  intent: (typeof INTENTS)[number];
  player?: string | null;
  team?: string | null;
  rank?: number | null;
};

export const REFUSAL =
  "I can't answer that from the match data. Ask me about the score, top scorer, wickets, a player, boundaries, extras, run rate or the target.";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const sum = <T>(items: T[], f: (t: T) => number) =>
  items.reduce((n, t) => n + f(t), 0);

const ORDINAL = ["", "", "Second", "Third", "Fourth", "Fifth"];

function nthBest<T>(items: T[], value: (t: T) => number, rank: number): T[] {
  const places = [...new Set(items.map(value).filter((v) => v > 0))].sort(
    (a, b) => b - a,
  );
  return items.filter((t) => value(t) === places[rank - 1]);
}

function totals(i: StatInnings) {
  return {
    runs: sum(i.balls, (b) => b.totalRuns),
    wickets: sum(i.balls, (b) => (b.wicket ? 1 : 0)),
    legal: sum(i.balls, (b) => (b.isLegal ? 1 : 0)),
  };
}

export function playerStats(game: Game) {
  const players = new Map<string, ReturnType<typeof blank>>();
  function blank(name: string, team: string) {
    return {
      name,
      team,
      runs: 0,
      faced: 0,
      fours: 0,
      sixes: 0,
      out: false,
      bowled: 0,
      conceded: 0,
      wickets: 0,
    };
  }
  const get = (name: string, team: string) => {
    let p = players.get(name);
    if (!p) players.set(name, (p = blank(name, team)));
    return p;
  };
  for (const i of game.innings) {
    for (const b of i.balls) {
      const bat = get(b.batterName, i.battingTeam);
      bat.runs += b.runs;
      if (b.extraType !== "WIDE") bat.faced++;
      if (b.runs === 4) bat.fours++;
      if (b.runs === 6) bat.sixes++;
      if (b.wicket) bat.out = true;

      const bowl = get(b.bowlerName, i.bowlingTeam);
      if (b.isLegal) bowl.bowled++;
      // byes and leg byes are not charged to the bowler
      if (b.extraType !== "BYE" && b.extraType !== "LEG_BYE")
        bowl.conceded += b.totalRuns;
      // a run out is not the bowler's wicket
      if (b.wicket && b.wicketType !== "run out") bowl.wickets++;
    }
  }
  return [...players.values()];
}

// Every number in an answer is worked out here from stored balls.
export function answer(game: Game, q: Query): string {
  if (q.intent === "unsupported") return REFUSAL;

  const rank = q.rank ?? 1;
  const ranked = q.intent === "top_scorer" || q.intent === "top_wicket_taker";
  // refuse rather than silently answer a different question
  if (!Number.isInteger(rank) || rank < 1 || rank > 5 || (rank > 1 && !ranked))
    return REFUSAL;

  const team = q.team
    ? game.teams.find((t) => t.toLowerCase().includes(q.team!.toLowerCase()))
    : undefined;
  if (q.team && !team) return REFUSAL;
  if (game.innings.every((i) => i.balls.length === 0))
    return "No balls have been bowled in this game yet.";

  const innings = game.innings.filter(
    (i) => i.balls.length > 0 && (!team || i.battingTeam === team),
  );
  const all = playerStats(game);
  const inGame = " in this game";

  if (q.intent === "score" || q.intent === "run_rate") {
    if (innings.length === 0)
      return `${team} have not batted yet in this game.`;
    return innings
      .map((i) => {
        const t = totals(i);
        return q.intent === "score"
          ? `${i.battingTeam}: ${t.runs}/${t.wickets} in ${formatOvers(t.legal)} overs.`
          : `${i.battingTeam} are scoring at ${calcRunRate(t.runs, t.legal)} runs per over.`;
      })
      .join(" ");
  }

  if (q.intent === "top_scorer") {
    const batters = all.filter(
      (p) => p.faced > 0 && (!team || p.team === team),
    );

    const names = nthBest(batters, (p) => p.runs, rank);
    const title = rank === 1 ? "Top scorer" : `${ORDINAL[rank]} highest scorer`;

    if (names.length === 0) {
      return rank === 1
        ? `No batter has scored a run yet${inGame}.`
        : `There is no ${title.toLowerCase()} yet${inGame}.`;
    }

    return `${title}${inGame}: ${names.map((p) => `${p.name} (${p.team}), ${p.runs} off ${plural(p.faced, "ball")}`).join("; ")}.`;
  }

  if (q.intent === "top_wicket_taker") {
    // here the team is the bowling side
    const bowlers = all.filter((p) => !team || p.team === team);
    const names = nthBest(bowlers, (p) => p.wickets, rank);
    const title = rank === 1 ? "Most wickets" : `${ORDINAL[rank]} most wickets`;
    if (names.length === 0) {
      return rank === 1
        ? `No bowler has taken a wicket yet${inGame}.`
        : `There is no ${title.toLowerCase()} yet${inGame}.`;
    }
    return `${title}${inGame}: ${names.map((p) => `${p.name} (${p.team}), ${p.wickets} for ${plural(p.conceded, "run")}`).join("; ")}.`;
  }

  if (q.intent === "player") {
    const wanted = q.player?.trim().toLowerCase();
    if (!wanted) return REFUSAL;
    const found = all.filter((p) => p.name.toLowerCase().includes(wanted));
    if (found.length === 0) return `I have no data for "${q.player}"${inGame}.`;
    if (found.length > 1)
      return `Which player do you mean: ${found.map((p) => p.name).join(" or ")}?`;
    const p = found[0];
    const parts: string[] = [];
    if (p.faced > 0) {
      parts.push(
        `scored ${p.runs} off ${plural(p.faced, "ball")} (${plural(p.fours, "four")}, ${p.sixes} ${p.sixes === 1 ? "six" : "sixes"}), ${p.out ? "out" : "not out"}`,
      );
    }
    if (p.bowled > 0 || p.conceded > 0) {
      parts.push(
        `has ${plural(p.wickets, "wicket")} for ${plural(p.conceded, "run")} in ${formatOvers(p.bowled)} overs`,
      );
    }
    return `${p.name} ${parts.join(", and ")}${inGame}.`;
  }

  if (q.intent === "boundaries" || q.intent === "extras") {
    if (innings.length === 0)
      return `${team} have not batted yet in this game.`;
    return innings
      .map((i) => {
        if (q.intent === "extras")
          return `${i.battingTeam}: ${plural(
            sum(i.balls, (b) => b.extras),
            "extra",
          )}.`;
        const fours = i.balls.filter((b) => b.runs === 4).length;
        const sixes = i.balls.filter((b) => b.runs === 6).length;
        return `${i.battingTeam}: ${plural(fours, "four")} and ${sixes} ${sixes === 1 ? "six" : "sixes"}.`;
      })
      .join(" ");
  }

  // chase
  const [first, second] = game.innings;
  if (!second || second.balls.length === 0)
    return `There is no chase yet: ${first.battingTeam} batted first and the second innings has no balls.`;
  const target = totals(first).runs + 1;
  const t = totals(second);
  const need = target - t.runs;
  const left = game.oversPerInnings * 6 - t.legal;
  if (need <= 0)
    return `${second.battingTeam} have passed the target of ${target}.`;
  if (left === 0 || t.wickets >= 10)
    return `${second.battingTeam} finished ${plural(need, "run")} short of the target of ${target}.`;
  return `${second.battingTeam} need ${plural(need, "run")} from ${plural(left, "ball")} to reach ${target}.`;
}
