import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", (JSON.stringify(detail) ?? "").slice(0, 400));
  }
}

async function call(method: string, path: string, token?: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function main() {
  const w = await call("GET", "/api/matches/demo/predictions/window");
  check("window is public and returns 200", w.status === 200 && typeof w.json?.open === "boolean", w);
  check("window carries the current innings", Number.isInteger(w.json?.innings), w.json);
  check("window is either open with an over or closed with a reason", w.json?.open ? Number.isInteger(w.json.over) : typeof w.json?.reason === "string", w.json);
  check("window for an unknown match returns 404", (await call("GET", "/api/matches/nope/predictions/window")).status === 404);

  const email = `readtest${Date.now()}@test.com`;
  const s = await call("POST", "/api/auth/signup", undefined, { email, password: "password123", name: "Reader" });
  const token: string = s.json.token;

  check("my predictions needs a token", (await call("GET", "/api/matches/demo/predictions")).status === 401);
  const empty = await call("GET", "/api/matches/demo/predictions", token);
  check("a new fan has an empty list", empty.status === 200 && Array.isArray(empty.json?.predictions) && empty.json.predictions.length === 0, empty);
  check("limit=0 returns 400", (await call("GET", "/api/matches/demo/predictions?limit=0", token)).status === 400);
  check("unknown match returns 404", (await call("GET", "/api/matches/nope/predictions", token)).status === 404);

  // Predict the open over using exactly what the window endpoint says.
  const win = (await call("GET", "/api/matches/demo/predictions/window")).json;
  if (win.open) {
    const made = await call("POST", "/api/matches/demo/predictions", token, { innings: win.innings, over: win.over, bucket: "6-10" });
    // 409 is legitimate if a ball landed between the two calls
    check("predicting the open over from the window succeeds (or is rejected as closed)", made.status === 201 || made.status === 409, made);
    if (made.status === 201) {
      const mine = await call("GET", "/api/matches/demo/predictions", token);
      const p = mine.json?.predictions?.[0];
      check("my list now shows it with the same innings and over", mine.json.predictions.length === 1 && p.innings === win.innings && p.over === win.over && p.bucket === "6-10" && p.points === null, mine.json);
    }
  } else {
    console.log("      window is closed right now (innings break). Re-run in a few seconds to exercise the POST part.");
  }

  console.log(failed === 0 ? "\nAll prediction-read checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();