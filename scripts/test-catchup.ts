// disconnects a client, waits for balls to be missed, reconnects with its last seq, and checks the result

import WebSocket from "ws";

const WS = process.env.WS_URL ?? "ws://localhost:3000";
const HTTP = WS.replace(/^ws/, "http");
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latestSeq = async () => (await (await fetch(`${HTTP}/api/matches/demo/scoreboard`)).json()).lastSeq as number;

function connect(since: number) {
  const seqs: number[] = [];
  const ws = new WebSocket(`${WS}/ws?matchId=demo&since=${since}`);
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString());
    if (m.type === "ball") seqs.push(m.seq);
  });
  return new Promise<{ ws: WebSocket; seqs: number[] }>((res, rej) => {
    ws.once("open", () => res({ ws, seqs }));
    ws.once("error", rej);
  });
}

async function main() {
  const start = await latestSeq();
  console.log(`latest seq at start: ${start}`);

  const a = await connect(start);
  await sleep(7000); // receive about 2 live balls
  a.ws.close(); // the fan loses the network
  const lastSeen = a.seqs.at(-1) ?? start;
  console.log(`client A saw seqs ${JSON.stringify(a.seqs)}, then dropped (lastSeen=${lastSeen})`);

  await sleep(10_000); // about 3 balls are missed
  const whileAway = await latestSeq();
  console.log(`while away the match moved to seq ${whileAway}`);

  const b = await connect(lastSeen);
  await sleep(8000); // missed balls arrive, then live ones keep coming
  b.ws.close();
  console.log(`client B (reconnected with since=${lastSeen}) got ${JSON.stringify(b.seqs)}`);

  check("some balls were missed while away", whileAway > lastSeen, { lastSeen, whileAway });
  check("reconnect delivers the first missed ball first", b.seqs[0] === lastSeen + 1, b.seqs);
  check("no gaps and no duplicates", b.seqs.every((s, i) => i === 0 || s === b.seqs[i - 1] + 1), b.seqs);
  check("every missed ball was delivered", b.seqs.includes(whileAway), { whileAway, got: b.seqs });
  check("live balls continue after catch-up", b.seqs.at(-1)! > whileAway, { whileAway, last: b.seqs.at(-1) });

  // Big catch-up: the whole history from seq 0 must be complete, ordered and gap-free.
  const full = await connect(0);
  await sleep(4000);
  full.ws.close();
  check("since=0 replays the whole history in order with no gaps", full.seqs[0] === 1 && full.seqs.every((s, i) => i === 0 || s === full.seqs[i - 1] + 1), { first: full.seqs[0], n: full.seqs.length });

  console.log(failed === 0 ? "\nAll catch-up checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});