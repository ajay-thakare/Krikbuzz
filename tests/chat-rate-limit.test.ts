import { test } from "node:test";
import assert from "node:assert/strict";
import { createRateLimiter } from "../src/server/chat/rate-limit";

test("allows 5 then rejects the 6th", () => {
  const take = createRateLimiter(5, 10_000);
  for (let i = 0; i < 5; i++) assert.equal(take("a", i).allowed, true);
  assert.deepEqual(take("a", 5), { allowed: false, retryAfterMs: 9995 });
});

test("allows again once the oldest message leaves the window", () => {
  const take = createRateLimiter(5, 10_000);
  for (let i = 0; i < 5; i++) take("a", i * 1000);
  assert.equal(take("a", 9999).allowed, false);
  assert.equal(take("a", 10_000).allowed, true);
  assert.equal(take("a", 10_001).allowed, false);
});

test("counts each user separately", () => {
  const take = createRateLimiter(1, 10_000);
  assert.equal(take("a", 0).allowed, true);
  assert.equal(take("b", 0).allowed, true);
  assert.equal(take("a", 1).allowed, false);
});
