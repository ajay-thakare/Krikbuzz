import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  applyBall,
  calcRunRate,
  computeScoreboard,
  emptyScoreboard,
  formatOvers,
  isInningsComplete,
  type BallInput,
} from "../src/server/matches/scoreboard";

const legal = (runs: number): BallInput => ({ totalRuns: runs, extras: 0, isLegal: true, wicket: false });
const wide = (extra = 1): BallInput => ({ totalRuns: extra, extras: extra, isLegal: false, wicket: false });
const noBall = (batRuns = 0): BallInput => ({ totalRuns: 1 + batRuns, extras: 1, isLegal: false, wicket: false });
const bye = (n: number): BallInput => ({ totalRuns: n, extras: n, isLegal: true, wicket: false });
const wicket = (): BallInput => ({ totalRuns: 0, extras: 0, isLegal: true, wicket: true });

describe("formatOvers", () => {
  it("formats legal balls as overs.balls", () => {
    assert.equal(formatOvers(0), "0.0");
    assert.equal(formatOvers(5), "0.5");
    assert.equal(formatOvers(6), "1.0");
    assert.equal(formatOvers(7), "1.1");
    assert.equal(formatOvers(30), "5.0");
  });
});

describe("calcRunRate", () => {
  it("is 0 before the first legal ball", () => {
    assert.equal(calcRunRate(0, 0), 0);
    assert.equal(calcRunRate(4, 0), 0); // a wide before any legal ball
  });
  it("is runs per over", () => {
    assert.equal(calcRunRate(12, 12), 6);
    assert.equal(calcRunRate(36, 18), 12);
  });
  it("rounds to 2 decimals", () => {
    assert.equal(calcRunRate(10, 7), 8.57);
  });
});

describe("computeScoreboard", () => {
  it("empty innings is all zeros", () => {
    assert.deepEqual(computeScoreboard([]), {
      runs: 0, wickets: 0, legalBalls: 0, extras: 0, overs: "0.0", runRate: 0,
    });
  });

  it("counts runs on legal balls", () => {
    const sb = computeScoreboard([legal(4), legal(1), legal(0), legal(6)]);
    assert.equal(sb.runs, 11);
    assert.equal(sb.legalBalls, 4);
    assert.equal(sb.overs, "0.4");
  });

  it("a wide adds runs but not a legal ball", () => {
    const sb = computeScoreboard([legal(1), wide(1), legal(2)]);
    assert.equal(sb.runs, 4);
    assert.equal(sb.legalBalls, 2);
    assert.equal(sb.extras, 1);
    assert.equal(sb.overs, "0.2");
  });

  it("a no-ball with bat runs counts all runs, no legal ball", () => {
    const sb = computeScoreboard([noBall(4)]);
    assert.equal(sb.runs, 5);
    assert.equal(sb.legalBalls, 0);
    assert.equal(sb.extras, 1);
  });

  it("byes are legal balls and count as extras", () => {
    const sb = computeScoreboard([bye(2)]);
    assert.equal(sb.runs, 2);
    assert.equal(sb.legalBalls, 1);
    assert.equal(sb.extras, 2);
  });

  it("counts wickets", () => {
    const sb = computeScoreboard([legal(1), wicket(), wicket()]);
    assert.equal(sb.wickets, 2);
    assert.equal(sb.legalBalls, 3);
  });

  it("six legal balls plus a wide is exactly 1.0 overs", () => {
    const sb = computeScoreboard([legal(1), legal(1), wide(), legal(1), legal(1), legal(1), legal(1)]);
    assert.equal(sb.legalBalls, 6);
    assert.equal(sb.overs, "1.0");
    assert.equal(sb.runs, 7);
    assert.equal(sb.runRate, 7);
  });

  it("incremental applyBall matches a full recompute", () => {
    const balls = [legal(4), wide(), wicket(), noBall(2), bye(1), legal(6), legal(0)];
    let sb = emptyScoreboard();
    for (const b of balls) sb = applyBall(sb, b);
    assert.deepEqual(sb, computeScoreboard(balls));
  });

  it("does not mutate its input", () => {
    const sb = emptyScoreboard();
    applyBall(sb, legal(6));
    assert.equal(sb.runs, 0);
  });
});

describe("isInningsComplete", () => {
  it("ends when all overs are bowled", () => {
    const balls = Array.from({ length: 30 }, () => legal(1));
    assert.equal(isInningsComplete(computeScoreboard(balls.slice(0, 29)), 5), false);
    assert.equal(isInningsComplete(computeScoreboard(balls), 5), true);
  });
  it("wides do not bring the end of the innings closer", () => {
    const balls = [...Array.from({ length: 29 }, () => legal(0)), wide(), wide()];
    assert.equal(isInningsComplete(computeScoreboard(balls), 5), false);
  });
  it("ends at 10 wickets", () => {
    const nine = Array.from({ length: 9 }, wicket);
    assert.equal(isInningsComplete(computeScoreboard(nine), 5), false);
    assert.equal(isInningsComplete(computeScoreboard([...nine, wicket()]), 5), true);
  });
});