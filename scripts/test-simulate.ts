import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function post(path: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password)
    throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD");

  let failed = 0;
  const check = (name: string, ok: boolean, detail: unknown) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
    if (!ok) {
      failed++;
      console.log("      ", JSON.stringify(detail));
    }
  };
  const path = "/api/matches/demo/simulate";

  const fan = await post("/api/auth/signup", undefined, {
    email: `simtest${Date.now()}@test.com`,
    password: "password123",
    name: "SimTest",
  });
  const admin = await post("/api/auth/login", undefined, { email, password });
  check("admin can log in", admin.json?.user?.role === "admin", admin);

  const anon = await post(path);
  check("no token returns 401", anon.status === 401, anon);
  const asFan = await post(path, fan.json?.token);
  check("fan returns 403", asFan.status === 403, asFan);
  const asAdmin = await post(path, admin.json?.token);
  check(
    "admin is accepted",
    asAdmin.status === 200 && asAdmin.json?.status === "accepted",
    asAdmin,
  );
  console.log(`      advanced=${asAdmin.json?.advanced}`);
  const missing = await post("/api/matches/nope/simulate", admin.json?.token);
  check("unknown match returns 404", missing.status === 404, missing);

  console.log(
    failed ? `\n${failed} check(s) failed` : "\nAll simulate checks passed",
  );
  process.exit(failed ? 1 : 0);
}

main();
