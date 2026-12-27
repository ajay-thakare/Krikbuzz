const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function ask(question: string, match = "demo") {
  const res = await fetch(`${BASE}/api/matches/${match}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, answer: String(json?.answer ?? "") };
}

async function main() {
  let failed = 0;
  const check = (name: string, ok: boolean, detail: string) => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}\n      ${detail}`);
    if (!ok) failed++;
  };
  const refused = (a: string) => a.startsWith("I can't answer that");

  for (const q of [
    "Who is the top scorer?",
    "What is the score?",
    "Who has taken the most wickets?",
  ]) {
    const r = await ask(q);
    check(
      q,
      r.status === 200 && r.answer !== "" && !refused(r.answer),
      r.answer,
    );
  }

  const top = await ask("Who is the top scorer?");
  const second = await ask("Who is the second top scorer?");
  check(
    "second top scorer is a different answer",
    /^(Second highest|There is no second|No balls)/.test(second.answer),
    `${top.answer}\n      ${second.answer}`,
  );

  for (const q of [
    "Who will win the match?",
    "What is the weather in Mumbai?",
  ]) {
    const r = await ask(q);
    check(`refuses: ${q}`, r.status === 200 && refused(r.answer), r.answer);
  }
  const empty = await ask("   ");
  check(
    "empty question returns 400",
    empty.status === 400,
    String(empty.status),
  );
  const missing = await ask("score?", "nope");
  check(
    "unknown match returns 404",
    missing.status === 404,
    String(missing.status),
  );

  console.log(
    failed ? `\n${failed} check(s) failed` : "\nAll ask checks passed",
  );
  process.exit(failed ? 1 : 0);
}

main();

export {}; // makes this file a module, so its names stay private
