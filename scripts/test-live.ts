
import WebSocket from "ws";

const BASE = process.env.WS_URL ?? "ws://localhost:3000";
const CLIENTS = 20;
const BALLS_TO_WAIT = 3;

let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

type Rec = { seq: number; latencyMs: number };

async function latestSeq(): Promise<number> {
  const http = (process.env.WS_URL ?? "ws://localhost:3000").replace(/^ws/, "http");

  const r = await fetch(
    `${http}/api/matches/demo/scoreboard`
  );

  if (!r.ok) {
    throw new Error(`Failed to fetch scoreboard: ${r.status}`);
  }

  const data = await r.json();

  if (typeof data.lastSeq !== "number" || !Number.isFinite(data.lastSeq)) {
    throw new Error("Scoreboard returned an invalid lastSeq");
  }

  return data.lastSeq;
}

function client(
  since: number
): Promise<{ ws: WebSocket; balls: Rec[]; other: string[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `${BASE}/ws?matchId=demo&since=${since}`
    );

    const balls: Rec[] = [];
    const other: string[] = [];

    ws.on("message", (d) => {
      const m = JSON.parse(d.toString());

      if (m.type === "ball") {
        balls.push({
          seq: m.seq,
          latencyMs:
            Date.now() - new Date(m.createdAt).getTime(),
        });
      } else {
        other.push(m.type);
      }
    });

    ws.once("open", () => resolve({ ws, balls, other }));
    ws.once("error", reject);
  });
}

async function main() {
  const SINCE = await latestSeq();

  console.log(`Starting from latest seq: ${SINCE}`);

  const clients = await Promise.all(
    Array.from({ length: CLIENTS }, () => client(SINCE))
  );

  console.log(
    `${CLIENTS} clients connected. Waiting for ${BALLS_TO_WAIT} live balls (about ${BALLS_TO_WAIT * 3}s)...`
  );

  const deadline = Date.now() + 40_000;

  while (
    Date.now() < deadline &&
    clients.some((c) => c.balls.length < BALLS_TO_WAIT)
  ) {
    await new Promise((r) => setTimeout(r, 250));
  }

  const first = clients[0].balls;

  check(
    `every client received at least ${BALLS_TO_WAIT} balls`,
    clients.every((c) => c.balls.length >= BALLS_TO_WAIT),
    clients.map((c) => c.balls.length)
  );

  const sameSeqs = clients.every(
    (c) =>
      JSON.stringify(
        c.balls.slice(0, BALLS_TO_WAIT).map((b) => b.seq)
      ) ===
      JSON.stringify(
        first.slice(0, BALLS_TO_WAIT).map((b) => b.seq)
      )
  );

  check(
    "all clients got the same seqs in the same order",
    sameSeqs,
    clients.map((c) => c.balls.map((b) => b.seq))
  );

  check(
    "seq increases by exactly 1",
    first.every(
      (b, i) => i === 0 || b.seq === first[i - 1].seq + 1
    ),
    first.map((b) => b.seq)
  );

  const lat = clients
    .flatMap((c) => c.balls.map((b) => b.latencyMs))
    .sort((a, b) => a - b);

  const max = lat[lat.length - 1];
  const p50 = lat[Math.floor(lat.length / 2)];

  console.log(
    `      latency from DB write to client: p50=${p50}ms max=${max}ms over ${lat.length} deliveries`
  );

  check(
    "every delivery arrived within 1000 ms of the ball being stored",
    max < 1000,
    { max }
  );

  check(
    "scoreboard messages also arrive",
    clients[0].other.includes("scoreboard"),
    clients[0].other
  );

  clients.forEach((c) => c.ws.close());

  console.log(
    failed === 0
      ? "\nAll live checks passed"
      : `\n${failed} check(s) failed`
  );

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
