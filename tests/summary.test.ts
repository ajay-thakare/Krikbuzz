import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inningsFacts,
  isFaithful,
  writeHighlights,
  type SummaryInnings,
} from "../src/server/summary/highlights";

const ball = (runs: number) => ({
  runs,
  totalRuns: runs,
  extras: 0,
  extraType: "NONE",
  isLegal: true,
  wicket: false,
  wicketType: null,
  batterName: "Anil Rao",
  bowlerName: "Ravi Nair",
  overIndex: 0,
});
const innings: SummaryInnings = {
  battingTeam: "Mumbai Strikers",
  bowlingTeam: "Chennai Kings",
  balls: [ball(4), ball(6)],
};

test("builds facts from the balls", () => {
  const facts = inningsFacts(innings);
  assert.match(facts[0], /10\/0 in 0.2 overs/);
  assert.match(facts[1], /Anil Rao top scored with 10 off 2 balls/);
});

test("rejects invented numbers and names", () => {
  const fact = "Anil Rao top scored with 10 off 2 balls.";
  const names = ["Anil Rao", "Ravi Nair"];
  assert.equal(isFaithful("Rao smashed 10 from 2 balls!", fact, names), true);
  assert.equal(isFaithful("Rao smashed 50!", fact, names), false);
  assert.equal(isFaithful("Nair smashed 10!", fact, names), false);
});

test("falls back to plain facts when the AI fails", async () => {
  const s = await writeHighlights(innings, async () => {
    throw new Error("timeout");
  });
  assert.equal(s.source, "FALLBACK");
  assert.equal(s.highlights.length, 3);
});
