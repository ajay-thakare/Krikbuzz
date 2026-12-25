import WebSocket from "ws";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const WS = process.env.WS_URL ?? "ws://localhost:3000";

async function main() {
  const snap = await (
    await fetch(`${BASE}/api/matches/demo/scoreboard`)
  ).json();
  const since = Math.max(0, snap.lastSeq - 5);
  const expected = snap.lastSeq - since;

  const types: string[] = [];
  const ws = new WebSocket(`${WS}/ws?matchId=demo&since=${since}`);
  ws.on("message", (d) => types.push(JSON.parse(d.toString()).type));
  await new Promise((r) => setTimeout(r, 4000));
  ws.close();

  const live = types.indexOf("live");
  const checks: [string, boolean][] = [
    ["hello is the first message", types[0] === "hello"],
    ["a live message arrives", live > 0],
    [
      "missed balls arrive before live",
      types.slice(0, live).filter((t) => t === "ball").length >= expected,
    ],
  ];
  for (const [name, ok] of checks)
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  const failed = checks.filter(([, ok]) => !ok).length;
  if (failed) console.log(types);
  console.log(
    failed ? `\n${failed} check(s) failed` : "\nAll chat-live checks passed",
  );
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
