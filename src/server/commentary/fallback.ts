// A ball every 3 seconds is about 28,800 balls a day, so calling Gemini for each one isn't realistic on a free key.
import type { GeneratedBall } from "../simulator/generator";

// An instant line built only from the ball's own data. No network, so it can
// never slow the feed. The AI line replaces it later when one is available.
export function fallbackLine(b: GeneratedBall): string {
  const {
    batterName: bat,
    bowlerName: bowl,
    runs,
    extras,
    extraType,
    wicket,
    wicketType,
  } = b;
  const plural = (n: number, word: string) =>
    `${n} ${word}${n === 1 ? "" : "s"}`;
  const pick = (lines: string[]) =>
    lines[(b.overIndex + b.ballInOver) % lines.length];

  if (wicket) {
    if (wicketType === "run out")
      return `OUT! ${bat} is run out, with ${bowl} bowling.`;
    return `OUT! ${bat} is ${wicketType ?? "out"}, and ${bowl} gets the wicket.`;
  }
  if (extraType === "WIDE") return `Wide from ${bowl}, one extra.`;
  if (extraType === "NO_BALL") {
    return runs > 0
      ? `No ball from ${bowl}, and ${bat} adds ${plural(runs, "run")} off it.`
      : `No ball from ${bowl}, one extra.`;
  }
  if (extraType === "BYE")
    return `${plural(extras, "bye")} as ${bowl} beats the field.`;
  if (extraType === "LEG_BYE")
    return `${plural(extras, "leg bye")} off ${bat}'s pads.`;

  if (runs === 6)
    return pick([
      `SIX! ${bat} launches ${bowl} over the rope.`,
      `SIX! Huge hit from ${bat} off ${bowl}.`,
    ]);
  if (runs === 4)
    return pick([
      `FOUR! ${bat} finds the boundary off ${bowl}.`,
      `FOUR! Crisp from ${bat}, no stopping that.`,
    ]);
  if (runs === 0)
    return pick([
      `Dot ball. ${bowl} keeps ${bat} quiet.`,
      `No run, good delivery from ${bowl}.`,
    ]);
  if (runs === 1)
    return pick([
      `${bat} takes a single off ${bowl}.`,
      `One run, ${bat} rotates the strike.`,
    ]);
  return `${bat} picks up ${runs} off ${bowl}.`;
}
