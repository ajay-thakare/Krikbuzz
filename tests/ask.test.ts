import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answer,
  REFUSAL,
  type Game,
  type StatBall,
} from "../src/server/ask/answer";
import { keywordQuery, routeQuestion } from "../src/server/ask/route-question";

const ball = (over: Partial<StatBall>): StatBall => ({
  runs: 0,
  totalRuns: over.runs ?? 0,
  extras: 0,
  extraType: "NONE",
  isLegal: true,
  wicket: false,
  wicketType: null,
  batterName: "Anil Rao",
  bowlerName: "Ravi Nair",
  ...over,
});

const game: Game = {
  teams: ["Mumbai Strikers", "Chennai Kings"],
  oversPerInnings: 5,
  innings: [
    {
      battingTeam: "Mumbai Strikers",
      bowlingTeam: "Chennai Kings",
      balls: [
        ball({ runs: 4 }),
        ball({ runs: 6 }),
        ball({ wicket: true, wicketType: "run out" }),
      ],
    },
    {
      battingTeam: "Chennai Kings",
      bowlingTeam: "Mumbai Strikers",
      balls: [
        ball({ runs: 1, batterName: "Vijay Das", bowlerName: "Omkar Sen" }),
      ],
    },
  ],
};

test("works out figures from the balls", () => {
  assert.match(
    answer(game, { intent: "top_scorer" }),
    /Anil Rao \(Mumbai Strikers\), 10 off 3 balls/,
  );
  assert.match(
    answer(game, { intent: "chase" }),
    /need 10 runs from 29 balls to reach 11/,
  );
});

test("does not credit a run out to the bowler", () => {
  assert.match(
    answer(game, { intent: "top_wicket_taker" }),
    /No bowler has taken a wicket/,
  );
});

test("refuses unsupported questions and unknown players", () => {
  assert.equal(answer(game, { intent: "unsupported" }), REFUSAL);
  assert.match(
    answer(game, { intent: "player", player: "Virat Kohli" }),
    /no data/,
  );
});

test("uses the AI only to pick the question type", async () => {
  const q = await routeQuestion(
    "sabse zyada run?",
    game,
    async () => '{"intent":"top_scorer"}',
  );
  assert.equal(q.intent, "top_scorer");
});

test("falls back to keywords when the AI fails, and refuses when unsure", async () => {
  const down = async (): Promise<string> => {
    throw new Error("timeout");
  };
  assert.equal(
    (await routeQuestion("Who is the top scorer?", game, down)).intent,
    "top_scorer",
  );
  assert.equal(keywordQuery("Who will win?", game).intent, "unsupported");
  assert.equal(keywordQuery("How is the weather?", game).intent, "unsupported");
});

test("answers second place, not the top scorer", () => {
  assert.match(
    answer(game, { intent: "top_scorer", rank: 2 }),
    /^Second highest scorer.*Vijay Das/,
  );
  assert.match(
    answer(game, { intent: "top_scorer", rank: 3 }),
    /no third highest scorer/,
  );
  assert.equal(keywordQuery("Who is the second top scorer?", game).rank, 2);
});

test("refuses a rank it cannot apply", () => {
  assert.equal(answer(game, { intent: "score", rank: 2 }), REFUSAL);
});
