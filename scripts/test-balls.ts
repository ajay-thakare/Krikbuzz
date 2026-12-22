import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

type Ball = { type: string; seq: number; id: string; innings: number; over: number; ball: number; totalRuns: number; isLegal: boolean; batter: string; bowler: string; commentary: string | null };

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

async function get(path: string) {
  const res = await fetch(BASE + path);
  return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
}

async function main() {
  const all = await get("/api/matches/demo/balls?since=0");
  const balls: Ball[] = all.json?.balls ?? [];

  check("since=0 returns 200 with a balls array", all.status === 200 && Array.isArray(all.json?.balls), all);
  if (balls.length < 6) {
    console.log("\nNeed at least 6 balls in the demo match. Let the simulator run a bit and retry.");
    process.exit(1);
  }

  check("no-store cache header", (all.headers.get("cache-control") ?? "").includes("no-store"), all.headers.get("cache-control"));
  check("every ball has type 'ball'", balls.every((b) => b.type === "ball"));
  check("seq is strictly increasing", balls.every((b, i) => i === 0 || b.seq > balls[i - 1].seq));
  check("seq has no gaps", balls.every((b, i) => i === 0 || b.seq === balls[i - 1].seq + 1), balls.map((b) => b.seq));
  check("ball has the expected fields", ["id", "innings", "over", "ball", "totalRuns", "isLegal", "batter", "bowler"].every((k) => k in balls[0]), balls[0]);
  check("commentary field exists (null until Day 5)", "commentary" in balls[0], balls[0]);

  const mid = balls[2].seq;
  const after = await get(`/api/matches/demo/balls?since=${mid}`);
  const afterBalls: Ball[] = after.json?.balls ?? [];
  const expected = balls.filter((b) => b.seq > mid);
  check("since=N returns only balls with seq > N", afterBalls.length > 0 && afterBalls.every((b) => b.seq > mid), afterBalls.map((b) => b.seq));
  check("since=N starts at N+1", afterBalls[0]?.seq === mid + 1, afterBalls[0]);
  check("since=N matches the full list after N", expected.every((b, i) => afterBalls[i]?.id === b.id), { expected: expected.length, got: afterBalls.length });

  const last = balls[balls.length - 1].seq;
  const tail = await get(`/api/matches/demo/balls?since=${last + 100000}`);
  check("since beyond the last seq returns an empty array", tail.status === 200 && tail.json?.balls?.length === 0, tail);

  const page = await get("/api/matches/demo/balls?since=0&limit=3");
  check("limit=3 returns 3 balls", page.json?.balls?.length === 3, page);
  check("limit page has hasMore=true and the first 3 seqs", page.json?.hasMore === true && page.json.balls.every((b: Ball, i: number) => b.id === balls[i].id), page);

  const noSince = await get("/api/matches/demo/balls");
  check("missing since defaults to 0", noSince.status === 200 && noSince.json?.balls?.[0]?.id === balls[0].id, noSince.status);

  const neg = await get("/api/matches/demo/balls?since=-1");
  check("since=-1 returns 400", neg.status === 400 && neg.json?.error?.code === "VALIDATION_ERROR", neg);

  const nan = await get("/api/matches/demo/balls?since=abc");
  check("since=abc returns 400", nan.status === 400, nan);

  const frac = await get("/api/matches/demo/balls?since=1.5");
  check("since=1.5 returns 400", frac.status === 400, frac);

  const ghost = await get("/api/matches/no-such-match/balls?since=0");
  check("unknown match returns 404", ghost.status === 404 && ghost.json?.error?.code === "MATCH_NOT_FOUND", ghost);

  console.log(failed === 0 ? "\nAll balls checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();