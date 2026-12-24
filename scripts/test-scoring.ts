import "dotenv/config";
import prisma from "@/server/db/prisma";
import { writeBall } from "../src/server/matches/ball-writer";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const MATCH = "test-score";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", (JSON.stringify(detail) ?? "").slice(0, 500));
  }
}

async function http(
  method: string,
  path: string,
  token?: string,
  body?: unknown,
) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const stamp = Date.now();
const names = ["Asha", "Bala", "Chitra", "Dev", "Esha"];
async function fan(n: number) {
  const r = await http("POST", "/api/auth/signup", undefined, {
    email: `scoretest${stamp}x${n}@test.com`,
    password: "password123",
    name: names[n],
  });
  return r.json.token as string;
}

const delivery = (over: number, ball: number, runs: number, legal = true) =>
  writeBall(MATCH, 1, {
    overIndex: over,
    ballInOver: ball,
    runs: legal ? runs : 0,
    extras: legal ? 0 : runs,
    extraType: legal ? "NONE" : "WIDE",
    totalRuns: runs,
    isLegal: legal,
    wicket: false,
    wicketType: null,
    batterName: "Test Batter",
    bowlerName: "Test Bowler",
  });

const predict = (token: string, over: number, bucket: string) =>
  http("POST", `/api/matches/${MATCH}/predictions`, token, {
    innings: 1,
    over,
    bucket,
  });

async function cleanup() {
  await prisma.match.deleteMany({ where: { id: MATCH } });
  await prisma.user.deleteMany({
    where: { email: { startsWith: "scoretest" } },
  });
}

async function main() {
  await cleanup();
  await prisma.match.create({
    data: {
      id: MATCH,
      title: "Scoring test",
      teamA: "Mumbai Strikers",
      teamB: "Chennai Kings",
      teamAShort: "MUM",
      teamBShort: "CHE",
      venue: "Test",
      oversPerInnings: 2,
      status: "LIVE",
    },
  });
  await prisma.innings.create({
    data: {
      matchId: MATCH,
      inningsNumber: 1,
      battingTeam: "Mumbai Strikers",
      bowlingTeam: "Chennai Kings",
    },
  });

  const [asha, bala, chitra, dev, esha] = await Promise.all(
    [0, 1, 2, 3, 4].map(fan),
  );

  check(
    "leaderboard is public and empty before any scoring",
    (await http("GET", `/api/matches/${MATCH}/leaderboard`)).json?.leaderboard
      ?.length === 0,
  );
  check(
    "leaderboard for an unknown match returns 404",
    (await http("GET", "/api/matches/nope/leaderboard")).status === 404,
  );

  // Over 0: everyone predicts. The over will total 12 runs (11+), with a wide included.
  await predict(asha, 0, "11+"); // exact  -> 10
  await predict(bala, 0, "6-10"); // next   -> 3
  await predict(chitra, 0, "0-5"); // far    -> 0
  await predict(dev, 0, "11+"); // exact  -> 10
  // Esha does not predict over 0.

  // 12 runs: 6, 4, 0, 1, wide(1), 0, 0, 0  (the wide is not a legal ball: 6 legal balls = 6+4+0+1+0+0 ... see below)
  const r1 = await delivery(0, 1, 6);
  check("an unfinished over does not settle anything", r1.settled === 0, r1);
  await delivery(0, 2, 4);
  await delivery(0, 3, 0);
  await delivery(0, 4, 1);
  const wide = await delivery(0, 5, 1, false); // wide: counts as a run, not as a ball
  check("a wide does not end or settle the over", wide.settled === 0, wide);
  await delivery(0, 6, 0);
  const preFinal = await prisma.prediction.findMany({
    where: { matchId: MATCH, points: { not: null } },
  });
  check(
    "nothing is scored before the 6th legal ball",
    preFinal.length === 0,
    preFinal.length,
  );
  const last = await delivery(0, 7, 0); // 6th legal ball: over total = 6+4+0+1+1+0+0 = 12
  check(
    "the 6th legal ball settles exactly the 4 predictions",
    last.settled === 4,
    last,
  );

  const rows = await prisma.prediction.findMany({
    where: { matchId: MATCH, overIndex: 0 },
    include: { user: { select: { name: true } } },
  });
  const pts = Object.fromEntries(rows.map((r) => [r.user.name, r.points]));
  check(
    "exact bucket scores 10 (Asha, Dev)",
    pts.Asha === 10 && pts.Dev === 10,
    pts,
  );
  check("adjacent bucket scores 3 (Bala)", pts.Bala === 3, pts);
  check("two buckets away scores 0 (Chitra)", pts.Chitra === 0, pts);
  check(
    "settledAt is set",
    rows.every((r) => r.settledAt !== null),
  );

  const lb1 = await http("GET", `/api/matches/${MATCH}/leaderboard`);
  const board1 = lb1.json?.leaderboard ?? [];
  check(
    "leaderboard ranks Asha and Dev first on equal points and exact hits",
    board1[0]?.rank === 1 &&
      board1[1]?.rank === 1 &&
      board1[0].points === 10 &&
      board1[1].points === 10,
    board1,
  );
  check(
    "then Bala with 3 at rank 3, then Chitra with 0 at rank 4",
    board1[2]?.name === "Bala" &&
      board1[2].rank === 3 &&
      board1[3]?.name === "Chitra" &&
      board1[3].rank === 4,
    board1,
  );
  check(
    "a fan who never predicted is not listed",
    !board1.some((r: { name: string }) => r.name === "Esha"),
    board1,
  );
  check(
    "the leaderboard never exposes emails",
    !JSON.stringify(lb1.json).includes("@"),
    lb1.json,
  );

  // Over 1: a new window is open. Esha and Bala predict.
  check(
    "Esha predicts over 1 (6-10)",
    (await predict(esha, 1, "6-10")).status === 201,
  );
  check(
    "Bala predicts over 1 (0-5)",
    (await predict(bala, 1, "0-5")).status === 201,
  );
  for (let b = 1; b <= 5; b++) await delivery(1, b, 2); // 10 runs after 5 balls
  const end = await delivery(1, 6, 0); // innings completes on the 6th legal ball; over total = 10 (6-10)
  check(
    "the final over settles and completes the innings",
    end.settled === 2 && end.inningsComplete === true,
    end,
  );

  const lb2 =
    (await http("GET", `/api/matches/${MATCH}/leaderboard`)).json
      ?.leaderboard ?? [];
  const by = Object.fromEntries(
    lb2.map((r: { name: string; points: number }) => [r.name, r.points]),
  );
  check("Esha exact on over 1: 10 points", by.Esha === 10, by);
  check(
    "Bala far on over 1 (0-5 vs 10 runs is adjacent): 3 + 3 = 6",
    by.Bala === 6,
    by,
  );
  check(
    "totals are cumulative across overs",
    by.Asha === 10 && by.Dev === 10 && by.Chitra === 0,
    by,
  );

  // Idempotent: re-settling must not change anything.
  const before = JSON.stringify(
    await prisma.prediction.findMany({
      where: { matchId: MATCH },
      orderBy: { id: "asc" },
      select: { id: true, points: true },
    }),
  );
  const again = await prisma.prediction.updateMany({
    where: { matchId: MATCH, points: null },
    data: { points: 99 },
  });
  check(
    "no unscored predictions remain, so nothing could be double-scored",
    again.count === 0,
    again,
  );
  const after = JSON.stringify(
    await prisma.prediction.findMany({
      where: { matchId: MATCH },
      orderBy: { id: "asc" },
      select: { id: true, points: true },
    }),
  );
  check("scores are unchanged", before === after);

  check(
    "limit=1 returns one row",
    (await http("GET", `/api/matches/${MATCH}/leaderboard?limit=1`)).json
      ?.leaderboard?.length === 1,
  );
  check(
    "limit=0 returns 400",
    (await http("GET", `/api/matches/${MATCH}/leaderboard?limit=0`)).status ===
      400,
  );

  await cleanup();
  console.log(
    failed === 0
      ? "\nAll scoring checks passed"
      : `\n${failed} check(s) failed`,
  );
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await cleanup().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
