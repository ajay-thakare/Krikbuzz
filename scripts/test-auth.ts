const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

async function call(path: string, body: unknown) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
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
  const creds = { email, password: "password123", name: "Test Fan" };

  const s = await call("/api/auth/signup", creds);
  check("signup returns 201 with token and user", s.status === 201 && !!s.json?.token && s.json?.user?.email === email, s);
  check("signup role is fan", s.json?.user?.role === "fan", s.json);
  check("response never contains a password hash", !JSON.stringify(s.json).includes("passwordHash"), s.json);

  const sAdmin = await call("/api/auth/signup", { ...creds, email: `x${email}`, role: "admin" });
  check("signup ignores role:admin in the body", sAdmin.json?.user?.role === "fan", sAdmin);

  const dup = await call("/api/auth/signup", creds);
  check("duplicate email returns 409", dup.status === 409, dup);

  const bad = await call("/api/auth/signup", { email: "not-an-email", password: "short", name: "" });
  check("invalid input returns 400", bad.status === 400 && bad.json?.error?.code === "VALIDATION_ERROR", bad);

  const notJson = await call("/api/auth/signup", "{broken");
  check("malformed JSON returns 400", notJson.status === 400, notJson);

  const l = await call("/api/auth/login", { email, password: creds.password });
  check("login returns 200 with token and user", l.status === 200 && !!l.json?.token && l.json?.user?.email === email, l);

  const lUpper = await call("/api/auth/login", { email: email.toUpperCase(), password: creds.password });
  check("login is case-insensitive on email", lUpper.status === 200, lUpper);

  const wrong = await call("/api/auth/login", { email, password: "wrongpassword" });
  check("wrong password returns 401", wrong.status === 401, wrong);

  const ghost = await call("/api/auth/login", { email: "nobody@test.com", password: "password123" });
  check("unknown email returns 401, same message", ghost.status === 401 && ghost.json?.error?.message === wrong.json?.error?.message, ghost);

  console.log(failed === 0 ? "\nAll auth checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();