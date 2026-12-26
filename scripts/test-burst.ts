import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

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
  const s = await post("/api/auth/signup", {
    email: `burst${Date.now()}@test.com`,
    password: "password123",
    name: "Burst",
  });
  const results = await Promise.all(
    [1, 2, 3, 4, 5, 6].map((i) =>
      post("/api/matches/demo/chat", { text: `good over ${i}` }, s.json.token),
    ),
  );
  const statuses = results.map((r) => r.status);
  const ok =
    statuses.filter((c) => c === 201).length === 5 &&
    statuses.filter((c) => c === 429).length === 1;
  console.log(statuses.join(" "));
  console.log(
    ok
      ? "PASS  5 accepted and 1 rejected"
      : "FAIL  expected five 201 and one 429",
  );
  process.exit(ok ? 0 : 1);
}

main();

export {}; // module scope
