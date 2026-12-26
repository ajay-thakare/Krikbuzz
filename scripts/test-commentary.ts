import WebSocket from "ws";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const WS = process.env.WS_URL ?? "ws://localhost:3000";

type Ball = { type: string; seq: number; commentary: string | null };

async function main() {
  const snap = await (
    await fetch(`${BASE}/api/matches/demo/scoreboard`)
  ).json();
  const balls: Ball[] = [];
  const ws = new WebSocket(`${WS}/ws?matchId=demo&since=${snap.lastSeq}`);
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString());
    if (m.type === "ball") balls.push(m);
  });
  console.log("listening for 20 s...");
  await new Promise((r) => setTimeout(r, 20_000));
  ws.close();

  const res = await (
    await fetch(`${BASE}/api/matches/demo/balls?since=${snap.lastSeq}`)
  ).json();
  const checks: [string, boolean][] = [
    ["new balls arrived", balls.length > 0],
    [
      "every live ball has a commentary line",
      balls.every((b) => Boolean(b.commentary)),
    ],
    [
      "REST history has commentary too",
      res.balls?.length > 0 &&
        res.balls.every((b: Ball) => Boolean(b.commentary)),
    ],
  ];
  for (const [name, ok] of checks)
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  for (const b of balls.slice(-3))
    console.log(`      ${b.seq}: ${b.commentary}`);
  const failed = checks.filter(([, ok]) => !ok).length;
  console.log(
    failed ? `\n${failed} check(s) failed` : "\nAll commentary checks passed",
  );
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
