import "dotenv/config";
import WebSocket from "ws";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const WS = process.env.WS_URL ?? "ws://localhost:3000";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", (JSON.stringify(detail) ?? "").slice(0, 400));
  }
}

async function call(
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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const chat = "/api/matches/demo/chat";
  const s = await call("POST", "/api/auth/signup", undefined, {
    email: `chattest${Date.now()}@test.com`,
    password: "password123",
    name: "Chatter",
  });
  const token: string = s.json.token;

  // since is far ahead so no ball history is replayed
  const ws = new WebSocket(`${WS}/ws?matchId=demo&since=999999999`);
  const received: { type: string; id: string; text: string }[] = [];
  ws.on("message", (d) => {
    const m = JSON.parse(d.toString());
    if (m.type === "chat") received.push(m);
  });
  await new Promise((resolve, reject) => {
    ws.once("message", resolve); // hello
    ws.once("error", reject);
  });
  await sleep(1000); // let catch-up finish

  check(
    "no token returns 401",
    (await call("POST", chat, undefined, { text: "hi" })).status === 401,
  );
  check(
    "empty text returns 400",
    (await call("POST", chat, token, { text: "   " })).status === 400,
  );
  check(
    "501 characters returns 400",
    (await call("POST", chat, token, { text: "a".repeat(501) })).status === 400,
  );
  check(
    "unknown match returns 404",
    (await call("POST", "/api/matches/nope/chat", token, { text: "hi" }))
      .status === 404,
  );

  const text = `hello ${Date.now()}`;
  const started = Date.now();
  const first = await call("POST", chat, token, { text: `  ${text}  ` });
  check(
    "valid message returns 201 with trimmed text",
    first.status === 201 && first.json?.message?.text === text,
    first,
  );

  await sleep(1000);
  check(
    "message reaches a connected WebSocket client within 1 s",
    received.some((m) => m.id === first.json?.message?.id),
    received,
  );

  const history = await call("GET", `${chat}?limit=100`);
  check(
    "message is stored and listed in history",
    history.status === 200 &&
      history.json?.messages?.some(
        (m: { id: string }) => m.id === first.json?.message?.id,
      ),
    history,
  );
  check(
    "history never exposes emails",
    !JSON.stringify(history.json).includes("@test.com"),
    history.json,
  );
  check(
    "limit=0 returns 400",
    (await call("GET", `${chat}?limit=0`)).status === 400,
  );

  const statuses: number[] = [];
  for (let i = 2; i <= 5; i++)
    statuses.push(
      (await call("POST", chat, token, { text: `msg ${i}` })).status,
    );
  check(
    "messages 2 to 5 are accepted",
    statuses.every((c) => c === 201),
    statuses,
  );

  const sixth = await call("POST", chat, token, { text: "msg 6" });
  console.log(
    `      1st to 6th message took ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
  const wait: number = sixth.json?.error?.details?.retryAfterMs;
  check(
    "6th message within 10 s returns 429",
    sixth.status === 429 && wait > 0 && wait <= 10_000,
    sixth,
  );

  if (wait > 0) {
    console.log(`      waiting ${Math.ceil(wait / 1000)} s for the window...`);
    await sleep(wait + 250);
  }
  check(
    "allowed again after the window",
    (await call("POST", chat, token, { text: "msg 7" })).status === 201,
  );

  ws.close();
  console.log(
    failed === 0 ? "\nAll chat checks passed" : `\n${failed} check(s) failed`,
  );
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
