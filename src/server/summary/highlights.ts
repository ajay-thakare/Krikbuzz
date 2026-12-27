import { askGemini, backgroundModel } from "../ai/gemini";
import { playerStats, type StatBall, type StatInnings } from "../ask/answer";
import { calcRunRate, formatOvers } from "../matches/scoreboard";

export type SummaryInnings = StatInnings & {
  balls: (StatBall & { overIndex: number })[];
};

const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

// Plain sentences worked out from the balls, most important first.
export function inningsFacts(i: SummaryInnings): string[] {
  const runs = i.balls.reduce((n, b) => n + b.totalRuns, 0);
  const wickets = i.balls.filter((b) => b.wicket).length;
  const legal = i.balls.filter((b) => b.isLegal).length;
  const players = playerStats({ teams: [], oversPerInnings: 0, innings: [i] });
  const facts = [
    `${i.battingTeam} scored ${runs}/${wickets} in ${formatOvers(legal)} overs at ${calcRunRate(runs, legal)} runs per over.`,
  ];

  const bat = players
    .filter((p) => p.team === i.battingTeam)
    .sort((a, b) => b.runs - a.runs || a.faced - b.faced)[0];
  if (bat && bat.runs > 0)
    facts.push(
      `${bat.name} top scored with ${bat.runs} off ${count(bat.faced, "ball")}.`,
    );

  const bowl = players
    .filter((p) => p.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.conceded - b.conceded)[0];
  if (bowl)
    facts.push(
      `${bowl.name} took ${count(bowl.wickets, "wicket")} for ${count(bowl.conceded, "run")}.`,
    );

  const fours = i.balls.filter((b) => b.runs === 4).length;
  const sixes = i.balls.filter((b) => b.runs === 6).length;
  facts.push(
    `${i.battingTeam} hit ${count(fours, "four")} and ${count(sixes, "six", "sixes")}.`,
  );

  const overs = new Map<number, number>();
  for (const b of i.balls)
    overs.set(b.overIndex, (overs.get(b.overIndex) ?? 0) + b.totalRuns);
  const best = [...overs].sort((a, b) => b[1] - a[1])[0];
  if (best)
    facts.push(
      `The biggest over was over ${best[0] + 1}, with ${count(best[1], "run")}.`,
    );
  return facts;
}

const SYSTEM = `You write the 3 highlights of a cricket innings.
You get numbered facts. Choose 3 different facts and rewrite each as one lively sentence of at most 22 words.
Keep numbers as digits. Add no number, name or event that is not in that fact.
Reply with only JSON: [{"fact": 0, "text": "..."}]`;

const digits = (s: string): string[] => s.match(/\d+(\.\d+)?/g) ?? [];
const SPELLED =
  /\b(two|three|five|seven|eight|nine|ten|eleven|twelve|dozen|fifty|century|hat.?trick)\b/i;

// A rewritten line may only use numbers and player names from its own fact.
export function isFaithful(
  text: string,
  fact: string,
  names: string[],
): boolean {
  const allowed = new Set(digits(fact));
  const nameWords = names.flatMap((n) => n.split(" "));
  return (
    text.length <= 180 &&
    !SPELLED.test(text) &&
    digits(text).every((d) => allowed.has(d)) &&
    nameWords.every(
      (w) => !new RegExp(`\\b${w}\\b`, "i").test(text) || fact.includes(w),
    )
  );
}

export async function writeHighlights(i: SummaryInnings, ask = askGemini) {
  const facts = inningsFacts(i);
  const names = i.balls.flatMap((b) => [b.batterName, b.bowlerName]);
  try {
    const reply = await ask(
      SYSTEM,
      facts.map((f, n) => `${n}: ${f}`).join("\n"),
      10_000,
      backgroundModel(),
    );
    if (!reply) throw new Error("no reply");
    const items: { fact: number; text: string }[] = JSON.parse(
      reply.slice(reply.indexOf("["), reply.lastIndexOf("]") + 1),
    );
    const ok = items.filter(
      (x) =>
        facts[x.fact] &&
        typeof x.text === "string" &&
        isFaithful(x.text, facts[x.fact], names),
    );
    if (ok.length !== 3 || new Set(ok.map((x) => x.fact)).size !== 3)
      throw new Error("reply failed the fact check");
    return { highlights: ok.map((x) => x.text.trim()), source: "AI" as const };
  } catch (e) {
    console.warn(
      "[summary] using plain facts:",
      e instanceof Error ? e.message : e,
    );
    return { highlights: facts.slice(0, 3), source: "FALLBACK" as const };
  }
}
