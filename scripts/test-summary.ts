const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function main() {
  const res = await fetch(`${BASE}/api/matches/demo/summary`);
  const { summary } = await res.json();
  const ok = res.status === 200 && summary?.highlights?.length === 3;
  console.log(
    `${ok ? "PASS" : "FAIL"}  latest finished innings has 3 highlights`,
  );
  console.log(summary);
  const missing = await fetch(`${BASE}/api/matches/nope/summary`);
  console.log(
    `${missing.status === 404 ? "PASS" : "FAIL"}  unknown match returns 404`,
  );
  process.exit(ok && missing.status === 404 ? 0 : 1);
}

main();

export {};
