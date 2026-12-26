import "dotenv/config";
import { askGemini } from "@/server/ai/gemini";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", detail);
  }
}

async function post(path: string, body: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  // direct call: the app hides AI errors, this shows them
  try {
    const reply = await askGemini(
      "Reply with exactly one word: OK",
      "ping",
      10_000,
    );
    check("your Gemini key and model work", Boolean(reply), reply);
  } catch (e) {
    check(
      "your Gemini key and model work",
      false,
      e instanceof Error ? e.message : e,
    );
  }

  const s = await post("/api/auth/signup", {
    email: `modtest${Date.now()}@test.com`,
    password: "password123",
    name: "ModTester",
  });
  const send = (text: string) =>
    post("/api/matches/demo/chat", { text }, s.json.token);

  const listed = await send("you are a bastard");
  check("listed abuse returns 422", listed.status === 422, listed);

  // contains no listed word, so only the AI can catch it
  const subtle = await send(
    "You are worthless and everyone here hates you, get lost",
  );
  check(
    "abuse without swear words returns 422 (AI)",
    subtle.status === 422,
    subtle,
  );

  const banter = await send("That was a terrible shot, he should be dropped!");
  check("harsh cricket opinion is allowed", banter.status === 201, banter);

  console.log(
    failed === 0
      ? "\nAll moderation checks passed"
      : `\n${failed} check(s) failed`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
