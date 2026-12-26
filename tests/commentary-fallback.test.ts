import { test } from "node:test";
import assert from "node:assert/strict";
import { fallbackLine } from "../src/server/commentary/fallback";
import {
  generateBall,
  newInningsState,
  seededRandom,
} from "../src/server/simulator/generator";
import { squadFor } from "../src/server/simulator/squads";

const base = {
  overIndex: 0,
  ballInOver: 1,
  runs: 0,
  extras: 0,
  extraType: "NONE" as const,
  totalRuns: 0,
  isLegal: true,
  wicket: false,
  wicketType: null,
  batterName: "Bat",
  bowlerName: "Bowl",
};

test("describes boundaries and wickets", () => {
  assert.match(fallbackLine({ ...base, runs: 4 }), /^FOUR!/);
  assert.match(fallbackLine({ ...base, runs: 6 }), /^SIX!/);
  assert.match(
    fallbackLine({ ...base, wicket: true, wicketType: "lbw" }),
    /^OUT! Bat is lbw/,
  );
});

test("does not credit the bowler with a run out", () => {
  assert.doesNotMatch(
    fallbackLine({ ...base, wicket: true, wicketType: "run out" }),
    /gets the wicket/,
  );
});

test("gives one short line for any generated ball", () => {
  const rand = seededRandom(7);
  const squads = {
    batting: squadFor("Mumbai Strikers"),
    bowling: squadFor("Chennai Kings"),
  };
  let state = newInningsState();
  for (let i = 0; i < 100; i++) {
    const { ball, next } = generateBall(state, squads, rand);
    const line = fallbackLine(ball);
    assert.ok(line.length > 0 && line.length <= 160, line);
    assert.doesNotMatch(line, /\n|undefined|null/);
    state = next.wickets >= 10 ? newInningsState() : next;
  }
});
