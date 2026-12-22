import "dotenv/config";

import prisma from "@/server/db/prisma";
import { writeBall } from "@/server/matches/ball-writer";
import { computeScoreboard } from "@/server/matches/scoreboard";
import { generateBall, newInningsState, seededRandom } from "@/server/simulator/generator";
import { squadFor } from "@/server/simulator/squads";

const MATCH_ID = "test-writer";
let failed = 0;

function check(name: string, cond: boolean, detail?: unknown) {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}`);
  if (!cond) {
    failed++;
    console.log("      ", JSON.stringify(detail));
  }
}

async function cleanup() {
  await prisma.match.deleteMany({ where: { id: MATCH_ID } }); // cascades to innings and balls
}

async function main() {
  await cleanup();
  await prisma.match.create({
    data: {
      id: MATCH_ID, title: "Writer test", teamA: "Mumbai Strikers", teamB: "Chennai Kings",
      teamAShort: "MUM", teamBShort: "CHE", venue: "Test", oversPerInnings: 1, status: "LIVE",
    },
  });
  await prisma.innings.create({
    data: { matchId: MATCH_ID, inningsNumber: 1, battingTeam: "Mumbai Strikers", bowlingTeam: "Chennai Kings" },
  });

  const squads = { batting: squadFor("Mumbai Strikers"), bowling: squadFor("Chennai Kings") };
  const rand = seededRandom(7);
  let state = newInningsState();
  const written = [];

  for (let i = 0; i < 100; i++) {
    const { ball, next } = generateBall(state, squads, rand);
    state = next;
    const res = await writeBall(MATCH_ID, 1, ball);
    written.push(res);
    if (res.inningsComplete) break;
  }

  const seqs = written.map((w) => w.ball.seq);
  check("seq starts at 1", seqs[0] === 1, seqs);
  check("seq increases by exactly 1, no gaps", seqs.every((s, i) => s === i + 1), seqs);
  check("last write reports inningsComplete", written.at(-1)!.inningsComplete === true, written.at(-1));
  check("earlier writes do not report complete", written.slice(0, -1).every((w) => !w.inningsComplete));
  check("every ball has type 'ball'", written.every((w) => w.ball.type === "ball"));

  const innings = await prisma.innings.findUniqueOrThrow({
    where: { matchId_inningsNumber: { matchId: MATCH_ID, inningsNumber: 1 } },
  });
  const rows = await prisma.ball.findMany({ where: { innings: { matchId: MATCH_ID } }, orderBy: { seq: "asc" } });
  const sb = computeScoreboard(rows.map((r) => ({ totalRuns: r.totalRuns, extras: r.extras, isLegal: r.isLegal, wicket: r.wicket })));

  check("stored row count equals writes", rows.length === written.length, { rows: rows.length, written: written.length });
  check("innings runs match the recomputed scoreboard", innings.totalRuns === sb.runs, { stored: innings.totalRuns, sb });
  check("innings wickets match", innings.totalWickets === sb.wickets, { stored: innings.totalWickets, sb });
  check("innings legalBalls match", innings.legalBalls === sb.legalBalls, { stored: innings.legalBalls, sb });
  check("innings legalBalls is exactly 6 (1-over innings)", innings.legalBalls === 6 || innings.totalWickets === 10, innings);
  check("innings is marked complete", innings.isCompleted === true, innings);

  let rejected = false;
  try {
    await writeBall(MATCH_ID, 1, generateBall(state, squads, rand).ball);
  } catch {
    rejected = true;
  }
  check("writing to a completed innings is rejected", rejected);

  let missing = false;
  try {
    await writeBall("no-such-match", 1, generateBall(newInningsState(), squads, rand).ball);
  } catch {
    missing = true;
  }
  check("writing to an unknown match is rejected", missing);

  await cleanup();
  const leftover = await prisma.match.count({ where: { id: MATCH_ID } });
  check("test data cleaned up", leftover === 0, leftover);

  console.log(failed === 0 ? "\nAll writer checks passed" : `\n${failed} check(s) failed`);
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error(e);
  await cleanup().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});