import WebSocket from "ws";

const WS = process.env.WS_URL ?? "ws://localhost:3000";
const HTTP = WS.replace(/^ws/, "http");
const CLIENTS = 30;
const SPREAD_MS = 9000;
const HOLD_MS = 16000;
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail).slice(0, 400));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const latestSeq = async () => (await (await fetch(`${HTTP}/api/matches/demo/scoreboard`)).json()).lastSeq as number;

type Rec = { seqs: number[]; openAt: number; doneAt: number | null; ws: WebSocket };

function connect(since: number, target?: number): Promise<Rec> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS}/ws?matchId=demo&since=${since}`);
    const rec: Rec = { seqs: [], openAt: 0, doneAt: null, ws };
    ws.on("message", (d) => {
      const m = JSON.parse(d.toString());
      if (m.type !== "ball") return;
      rec.seqs.push(m.seq);
      if (target !== undefined && rec.doneAt === null && m.seq >= target) rec.doneAt = Date.now();
    });
    ws.once("open", () => {
      rec.openAt = Date.now();
      resolve(rec);
    });
    ws.once("error", reject);
  });
}

async function main() {
  const s0 = await latestSeq();
  console.log(`start seq: ${s0}. ${CLIENTS} clients will replay from 0 while live balls keep arriving...`);

  const monitor = await connect(s0);
  const monitorTimes = new Map<number, number>();
  monitor.ws.on("message", (d) => {
    const m = JSON.parse(d.toString());
    if (m.type === "ball") monitorTimes.set(m.seq, Date.now());
  });

  const clients: Rec[] = [];
  await Promise.all(
    Array.from({ length: CLIENTS }, async () => {
      await sleep(Math.random() * SPREAD_MS);
      clients.push(await connect(0, s0));
    }),
  );

  await sleep(HOLD_MS - SPREAD_MS);
  const finalSeq = await latestSeq();
  await sleep(800);
  clients.forEach((c) => c.ws.close());
  monitor.ws.close();

  const complete = clients.every((c) => c.seqs[0] === 1);
  check("every client's history starts at seq 1", complete, clients.map((c) => c.seqs[0]));

  const gapFree = clients.every((c) => c.seqs.every((s, i) => i === 0 || s === c.seqs[i - 1] + 1));
  check("no gaps, no duplicates, strictly in order (all clients)", gapFree, clients.find((c) => !c.seqs.every((s, i) => i === 0 || s === c.seqs[i - 1] + 1))?.seqs.slice(0, 20));

  const caughtUp = clients.every((c) => (c.seqs.at(-1) ?? 0) >= finalSeq - 1);
  check("every client caught up to the live match", caughtUp, { finalSeq, lasts: clients.map((c) => c.seqs.at(-1)) });

  const raced = clients.filter((c) => c.doneAt !== null && [...monitorTimes.values()].some((t) => t >= c.openAt && t <= c.doneAt!));
  console.log(`      ${raced.length} of ${CLIENTS} clients had a live ball committed during their replay`);
  check("the race actually happened for at least one client", raced.length > 0, "no overlap: rerun, or the replay is too fast to race");
  check("racing clients are also gap-free", raced.every((c) => c.seqs.every((s, i) => i === 0 || s === c.seqs[i - 1] + 1)));

  // Part 2: disconnect in the middle of a replay
  let dropped = 0;
  await Promise.all(
    Array.from({ length: 10 }, async () => {
      const c = await connect(0);
      c.ws.on("message", () => {
        if (c.seqs.length === 100 && c.ws.readyState === WebSocket.OPEN) {
          dropped++;
          c.ws.terminate();
        }
      });
      await sleep(3000);
    }),
  );
  check("10 clients dropped mid-replay", dropped === 10, dropped);

  const after = await connect(finalSeq);
  await sleep(7000);
  after.ws.close();
  check("server still serves live balls after mid-replay drops", after.seqs.length >= 1, after.seqs);

  console.log(failed === 0 ? "\nAll race checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});