import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { generateBall, newInningsState, seededRandom, type GeneratedBall } from "../src/server/simulator/generator";
import { computeScoreboard, isInningsComplete } from "../src/server/matches/scoreboard";
import { squadFor } from "../src/server/simulator/squads";

const squads = { batting: squadFor("Mumbai Strikers"), bowling: squadFor("Chennai Kings") };

function playInnings(seed: number, overs = 5): GeneratedBall[] {
  const rand = seededRandom(seed);
  let state = newInningsState();
  const balls: GeneratedBall[] = [];
  for (let i = 0; i < 1000; i++) {
    if (isInningsComplete(computeScoreboard(balls), overs)) break;
    const { ball, next } = generateBall(state, squads, rand);
    balls.push(ball);
    state = next;
  }
  return balls;
}

describe("generateBall", () => {
  it("is deterministic for the same seed", () => {
    assert.deepEqual(playInnings(42), playInnings(42));
  });

  it("different seeds give different innings", () => {
    assert.notDeepEqual(playInnings(1), playInnings(2));
  });

  for (const seed of [1, 2, 3, 7, 42, 99, 12345]) {
    describe(`seed ${seed}`, () => {
      const balls = playInnings(seed);

      it("every ball is internally consistent", () => {
        for (const b of balls) {
          assert.equal(b.totalRuns, b.runs + b.extras);
          assert.ok(b.runs >= 0 && b.extras >= 0);
          if (b.extraType === "WIDE" || b.extraType === "NO_BALL") assert.equal(b.isLegal, false);
          else assert.equal(b.isLegal, true);
          if (b.wicket) {
            assert.equal(b.isLegal, true, "wickets only on legal balls");
            assert.ok(b.wicketType);
          } else assert.equal(b.wicketType, null);
        }
      });

      it("an innings has exactly 30 legal balls or 10 wickets", () => {
        const sb = computeScoreboard(balls);
        assert.ok(sb.legalBalls === 30 || sb.wickets === 10);
        assert.ok(sb.legalBalls <= 30);
      });

      it("never more than 6 legal balls per over, and overs run in order", () => {
        const perOver = new Map<number, number>();
        let prev = 0;
        for (const b of balls) {
          assert.ok(b.overIndex >= prev, "overIndex never goes backwards");
          prev = b.overIndex;
          if (b.isLegal) perOver.set(b.overIndex, (perOver.get(b.overIndex) ?? 0) + 1);
        }
        for (const [, n] of perOver) assert.ok(n <= 6);
      });

      it("ballInOver counts deliveries from 1 within each over", () => {
        const seen = new Map<number, number>();
        for (const b of balls) {
          const expected = (seen.get(b.overIndex) ?? 0) + 1;
          assert.equal(b.ballInOver, expected);
          seen.set(b.overIndex, expected);
        }
      });

      it("a bowler never bowls two overs in a row", () => {
        const bowlerByOver = new Map<number, string>();
        for (const b of balls) {
          const existing = bowlerByOver.get(b.overIndex);
          if (existing) assert.equal(existing, b.bowlerName, "one bowler per over");
          bowlerByOver.set(b.overIndex, b.bowlerName);
        }
        const overs = [...bowlerByOver.keys()].sort((a, b) => a - b);
        for (let i = 1; i < overs.length; i++) {
          assert.notEqual(bowlerByOver.get(overs[i]), bowlerByOver.get(overs[i - 1]));
        }
      });

      it("batter names always come from the batting squad", () => {
        for (const b of balls) assert.ok(squads.batting.batters.includes(b.batterName));
      });
    });
  }

  it("scoring is plausible over many innings (avg between 25 and 70 for 5 overs)", () => {
    let total = 0;
    const n = 300;
    for (let s = 1; s <= n; s++) total += computeScoreboard(playInnings(s)).runs;
    const avg = total / n;
    assert.ok(avg > 25 && avg < 70, `average ${avg.toFixed(1)} is outside the plausible range`);
  });
});