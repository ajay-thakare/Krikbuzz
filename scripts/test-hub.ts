import WebSocket from "ws";

const BASE = process.env.WS_URL ?? "ws://localhost:3000";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

function open(
  query: string,
): Promise<{ ws: WebSocket; first: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE}/ws?${query}`);
    ws.once("message", (d) => resolve({ ws, first: JSON.parse(d.toString()) }));
    ws.once("error", reject);
    ws.once("close", (code) => resolve({ ws, first: { closed: code } }));
  });
}

function closeCode(query: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${BASE}/ws?${query}`);
    ws.once("close", (code) => resolve(code));
    ws.once("error", reject);
  });
}

async function main() {
  const a = await open("matchId=demo&since=0");
  check(
    "connects to demo and gets a hello",
    a.first.type === "hello" &&
      a.first.matchId === "demo" &&
      a.first.since === 0,
    a.first,
  );
  a.ws.close();

  const b = await open("matchId=demo&since=42");
  check("hello echoes the requested since", b.first.since === 42, b.first);
  b.ws.close();

  const c = await open("matchId=demo");
  check("missing since defaults to 0", c.first.since === 0, c.first);
  c.ws.close();

  check(
    "missing matchId closes with 4400",
    (await closeCode("since=0")) === 4400,
  );
  check(
    "unknown match closes with 4404",
    (await closeCode("matchId=no-such-match&since=0")) === 4404,
  );
  check(
    "since=abc closes with 4400",
    (await closeCode("matchId=demo&since=abc")) === 4400,
  );
  check(
    "since=-1 closes with 4400",
    (await closeCode("matchId=demo&since=-1")) === 4400,
  );
  check(
    "since=1.5 closes with 4400",
    (await closeCode("matchId=demo&since=1.5")) === 4400,
  );

  // Many clients at once, and clean disconnect.
  const many = await Promise.all(
    Array.from({ length: 50 }, () => open("matchId=demo&since=0")),
  );
  check(
    "50 simultaneous clients all connect",
    many.every((m) => m.first.type === "hello"),
  );
  many.forEach((m) => m.ws.close());

  console.log(
    failed === 0 ? "\nAll hub checks passed" : `\n${failed} check(s) failed`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
