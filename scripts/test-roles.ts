import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

async function call(method: string, path: string, opts: { token?: string; body?: unknown; rawAuth?: string } = {}) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (opts.rawAuth) headers.Authorization = opts.rawAuth;
  else if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

async function main() {
  const email = `fan${Date.now()}@test.com`;
  const signup = await call("POST", "/api/auth/signup", {
    body: { email, password: "password123", name: "Role Tester" },
  });
  const fanToken: string = signup.json?.token;

  const noToken = await call("GET", "/api/auth/me");
  check("/me without token returns 401", noToken.status === 401, noToken);

  const garbage = await call("GET", "/api/auth/me", { token: "not.a.jwt" });
  check("/me with garbage token returns 401", garbage.status === 401, garbage);

  const tampered = await call("GET", "/api/auth/me", { token: fanToken.slice(0, -2) + "xx" });
  check("/me with tampered signature returns 401", tampered.status === 401, tampered);

  const wrongScheme = await call("GET", "/api/auth/me", { rawAuth: `Basic ${fanToken}` });
  check("/me with non-Bearer scheme returns 401", wrongScheme.status === 401, wrongScheme);

  const me = await call("GET", "/api/auth/me", { token: fanToken });
  check("/me with fan token returns 200 and the fan", me.status === 200 && me.json?.user?.email === email, me);

  const fanSim = await call("POST", "/api/matches/demo/simulate", { token: fanToken });
  check("fan on admin route returns 403", fanSim.status === 403 && fanSim.json?.error?.code === "FORBIDDEN", fanSim);

  const anonSim = await call("POST", "/api/matches/demo/simulate");
  check("no token on admin route returns 401", anonSim.status === 401, anonSim);

  const login = await call("POST", "/api/auth/login", {
    body: { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  });
  check("admin login returns 200 with role admin", login.status === 200 && login.json?.user?.role === "admin", login);

  const adminSim = await call("POST", "/api/matches/demo/simulate", { token: login.json?.token });
  check("admin on admin route returns 200", adminSim.status === 200, adminSim);

  console.log(failed === 0 ? "\nAll role checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();