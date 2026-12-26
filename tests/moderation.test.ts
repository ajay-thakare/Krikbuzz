import { test } from "node:test";
import assert from "node:assert/strict";
import { moderateMessage } from "@/server/chat/moderation";

const reply = (value: string | null) => async () => value;
const down = async (): Promise<string> => {
  throw new Error("timeout");
};

test("blocks listed words without calling the AI", async () => {
  let calls = 0;
  const spy = async () => {
    calls++;
    return "ALLOW";
  };
  assert.equal((await moderateMessage("you BASTARD", spy)).allowed, false);
  assert.equal(calls, 0);
});

test("follows the AI verdict", async () => {
  assert.equal(
    (await moderateMessage("some text", reply("BLOCK"))).allowed,
    false,
  );
  assert.equal(
    (await moderateMessage("some text", reply("Allow."))).allowed,
    true,
  );
});

test("blocks when Google's safety filter refuses the input", async () => {
  assert.equal(
    (await moderateMessage("some text", reply(null))).allowed,
    false,
  );
});

test("allows clean text when the AI fails or replies oddly", async () => {
  assert.equal((await moderateMessage("great shot", down)).allowed, true);
  assert.equal(
    (await moderateMessage("great shot", reply("maybe"))).allowed,
    true,
  );
});

test("still blocks listed words when the AI is down", async () => {
  assert.equal((await moderateMessage("kill yourself", down)).allowed, false);
});
