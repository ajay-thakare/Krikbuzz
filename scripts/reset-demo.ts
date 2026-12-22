import "dotenv/config";
import prisma from "@/server/db/prisma";

async function main() {
  await prisma.innings.deleteMany({ where: { matchId: "demo" } }); // cascades to balls and commentary
  await prisma.match.update({
    where: { id: "demo" },
    data: { currentInningsNumber: 1, targetRuns: null, resultText: null, status: "LIVE" },
  });
  await prisma.innings.create({
    data: { matchId: "demo", inningsNumber: 1, battingTeam: "Mumbai Strikers", bowlingTeam: "Chennai Kings" },
  });
  console.log("Demo reset: innings 1, no balls.");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());