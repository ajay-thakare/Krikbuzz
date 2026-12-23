import prisma from "@/server/db/prisma";
import { writeBall } from "../src/server/matches/ball-writer";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const MATCH = "test-pred";
const PW = "password123";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", (JSON.stringify(detail) ?? "").slice(0, 400));
  }
}

async function http(path: string, token: string | null, body?: unknown, raw?: string) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const stamp = Date.now();
async function fan(n: number): Promise<string> {
  const r = await http("/api/auth/signup", null, { email: `predtest${stamp}x${n}@test.com`, password: PW, name: `Pred ${n}` });
  return r.json.token;
}

// one legal dot ball
const bowl = (over: number, ball: number) =>
  writeBall(MATCH, 1, {
    overIndex: over, ballInOver: ball, runs: 0, extras: 0, extraType: "NONE", totalRuns: 0,
    isLegal: true, wicket: false, wicketType: null, batterName: "Test Batter", bowlerName: "Test Bowler",
  });

const predict = (token: string | null, innings: number, over: number, bucket = "6-10") =>
  http(`/api/matches/${MATCH}/predictions`, token, { innings, over, bucket });

async function cleanup() {
  await prisma.match.deleteMany({ where: { id: MATCH } });
  await prisma.user.deleteMany({ where: { email: { startsWith: "predtest" } } });
}

async function main() {
  await cleanup();
  await prisma.match.create({
    data: { id: MATCH, title: "Prediction test", teamA: "Mumbai Strikers", teamB: "Chennai Kings", teamAShort: "MUM", teamBShort: "CHE", venue: "Test", oversPerInnings: 3, status: "LIVE" },
  });
  await prisma.innings.create({ data: { matchId: MATCH, inningsNumber: 1, battingTeam: "Mumbai Strikers", bowlingTeam: "Chennai Kings" } });

  const [f1, f2, f3, f4, f5, f6] = await Promise.all([1, 2, 3, 4, 5, 6].map(fan));

  // ---- auth and validation ----
  check("no token returns 401", (await predict(null, 1, 0)).status === 401);
  check("garbage token returns 401", (await predict("not.a.jwt", 1, 0)).status === 401);
  check("bad bucket returns 400", (await predict(f1, 1, 0, "7-9")).status === 400);
  check("negative over returns 400", (await predict(f1, 1, -1)).status === 400);
  check("innings 0 returns 400", (await predict(f1, 0, 0)).status === 400);
  check("string over returns 400", (await http(`/api/matches/${MATCH}/predictions`, f1, { innings: 1, over: "0", bucket: "0-5" })).status === 400);
  check("missing fields returns 400", (await http(`/api/matches/${MATCH}/predictions`, f1, {})).status === 400);
  check("malformed JSON returns 400", (await http(`/api/matches/${MATCH}/predictions`, f1, undefined, "{bad")).status === 400);
  check("unknown match returns 404", (await http("/api/matches/no-such-match/predictions", f1, { innings: 1, over: 0, bucket: "0-5" })).status === 404);

  // ---- state 0: no balls yet, over 0 is open ----
  const far = await predict(f1, 1, 1);
  check("a future over (not the next one) returns 409 OVER_NOT_NEXT", far.status === 409 && far.json?.error?.details?.reason === "OVER_NOT_NEXT" && far.json.error.details.nextOver === 0, far.json);
  const ok = await predict(f1, 1, 0, "0-5");
  check("the open over returns 201 with the prediction", ok.status === 201 && ok.json?.prediction?.over === 0 && ok.json.prediction.innings === 1 && ok.json.prediction.bucket === "0-5" && ok.json.prediction.points === null, ok.json);
  const dup = await predict(f1, 1, 0, "11+");
  check("a second prediction for the same over returns 409 PREDICTION_EXISTS", dup.status === 409 && dup.json?.error?.code === "PREDICTION_EXISTS", dup.json);
  check("another fan can predict the same over", (await predict(f2, 1, 0, "11+")).status === 201);
  const stale = await predict(f3, 2, 0);
  check("a stale or wrong innings returns 409 STALE_INNINGS", stale.status === 409 && stale.json?.error?.details?.reason === "STALE_INNINGS" && stale.json.error.details.currentInnings === 1, stale.json);

  // ---- state 1: over 0 has started, over 1 is open ----
  await bowl(0, 1);
  const locked = await predict(f3, 1, 0);
  check("over 0 is locked once its first ball is stored", locked.status === 409 && locked.json?.error?.details?.reason === "OVER_LOCKED" && locked.json.error.details.nextOver === 1, locked.json);
  check("over 1 is open during over 0", (await predict(f3, 1, 1)).status === 201);
  check("over 2 is still not open", (await predict(f3, 1, 2)).status === 409);

  // ---- state 2: over 0 finished, over 1 still open ----
  for (let b = 2; b <= 6; b++) await bowl(0, b);
  check("over 1 stays open after over 0 finishes", (await predict(f4, 1, 1)).status === 201);
  check("over 0 stays locked after it finishes", (await predict(f4, 1, 0)).status === 409);

  // ---- state 3: over 1 started, over 2 is open ----
  await bowl(1, 1);
  const lock1 = await predict(f5, 1, 1);
  check("over 1 is locked once its first ball is stored", lock1.status === 409 && lock1.json?.error?.details?.reason === "OVER_LOCKED", lock1.json);
  check("over 2 (the last over) is open during over 1", (await predict(f5, 1, 2)).status === 201);

  // ---- state 4: last over started, nothing left to predict ----
  for (let b = 2; b <= 6; b++) await bowl(1, b);
  await bowl(2, 1);
  const none = await predict(f6, 1, 3);
  check("no over past oversPerInnings is open (NO_MORE_OVERS)", none.status === 409 && none.json?.error?.details?.reason === "NO_MORE_OVERS" && none.json.error.details.nextOver === null, none.json);

  // ---- state 5: innings complete ----
  for (let b = 2; b <= 6; b++) await bowl(2, b);
  const done = await predict(f6, 1, 3);
  check("a completed innings rejects predictions", done.status === 409 && done.json?.error?.details?.reason === "INNINGS_COMPLETE", done.json);

  // ---- database ----
  const rows = await prisma.prediction.findMany({ where: { matchId: MATCH } });
  check("exactly 5 predictions stored (no duplicates, none from rejected requests)", rows.length === 5, rows.length);
  check("every stored prediction points at the right innings", rows.every((r) => r.overIndex >= 0 && r.overIndex <= 2), rows);

  await cleanup();
  console.log(failed === 0 ? "\nAll prediction checks passed" : `\n${failed} check(s) failed`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await cleanup().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});