import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createCommentator,
  parseLines,
  type Line,
} from "../src/server/commentary/ai";
import type { BallDto } from "../src/server/matches/ball-dto";

const ball = (seq: number) =>
  ({ seq, id: `b${seq}`, batter: "Bat", bowler: "Bowl" }) as BallDto;

test("keeps only lines for the balls asked about", () => {
  const reply =
    '```json\n[{"seq":1,"line":"Good."},{"seq":9,"line":"Invented."},{"seq":2,"line":""}]\n```';
  assert.deepEqual(parseLines(reply, [ball(1), ball(2)]), [
    { id: "b1", seq: 1, commentary: "Good." },
  ]);
});

test("sends several balls in one call", async () => {
  let calls = 0;
  const published: Line[] = [];
  const c = createCommentator({
    ask: async () => {
      calls++;
      return '[{"seq":1,"line":"One."},{"seq":2,"line":"Two."}]';
    },
    publish: async (l) => void published.push(l),
  });
  c.add(ball(1));
  c.add(ball(2));
  await c.flush();
  assert.equal(calls, 1);
  assert.deepEqual(
    published.map((l) => l.commentary),
    ["One.", "Two."],
  );
});

test("pauses after a failure and never throws", async () => {
  let calls = 0;
  const c = createCommentator({
    ask: async () => {
      calls++;
      throw new Error("Gemini HTTP 429");
    },
    publish: async () => {},
  });
  c.add(ball(1));
  await c.flush();
  c.add(ball(2));
  await c.flush();
  assert.equal(calls, 1);
});
