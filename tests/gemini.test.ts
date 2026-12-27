import { test } from "node:test";
import assert from "node:assert/strict";
import { askGemini } from "../src/server/ai/gemini";

async function withFakeGemini(
  statusFor: (url: string) => number,
  run: (calls: string[]) => Promise<void>,
) {
  const realFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY ??= "test";
  const calls: string[] = [];
  globalThis.fetch = (async (url: string) => {
    calls.push(url.split("/models/")[1]);
    const body = { candidates: [{ content: { parts: [{ text: "ALLOW" }] } }] };
    return new Response(JSON.stringify(body), { status: statusFor(url) });
  }) as typeof fetch;
  try {
    await run(calls);
  } finally {
    globalThis.fetch = realFetch;
  }
}

test("switches to the second model when the quota is used up", () =>
  withFakeGemini(
    (url) => (url.includes("3.1") ? 429 : 200),
    async (calls) => {
      assert.equal(await askGemini("s", "p", 1000), "ALLOW");
      assert.equal(calls.length, 2);
    },
  ));

test("gives up if both are used up, without looping", () =>
  withFakeGemini(
    () => 429,
    async (calls) => {
      await assert.rejects(askGemini("s", "p", 1000), /429/);
      assert.equal(calls.length, 2);
    },
  ));
