import "dotenv/config";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

async function main() {
  const res = await fetch(BASE + "/api/matches");
  const json = await res.json().catch(() => null);

  check("GET /api/matches returns 200", res.status === 200, { status: res.status, json });
  check("body has a matches array", Array.isArray(json?.matches), json);

  const demo = json?.matches?.find((m: { id: string }) => m.id === "demo");
  check("demo match is listed", !!demo, json);
  check("demo match status is live", demo?.status === "live", demo);
  check("demo has 5 overs per innings", demo?.oversPerInnings === 5, demo);
  check("demo has innings 1 with a zero score", demo?.innings?.[0]?.runs === 0 && demo?.innings?.[0]?.overs === "0.0", demo);
  check("no duplicate demo match after re-seeding", json?.matches?.filter((m: { id: string }) => m.id === "demo").length === 1, json);

  console.log(failed === 0 ? "\nAll match checks passed" : `\n${failed} check(s) failed`);
  process.exit(failed === 0 ? 0 : 1);
}

main();