import "dotenv/config";
import prisma from "@/server/db/prisma";


const DEMO_OVERS = 5;

async function main() {
  const match = await prisma.match.upsert({
    where: { id: "demo" },
    // re-running never resets live progress, only refreshes static fields
    update: { title: "Demo T20: Mumbai vs Chennai", venue: "Wankhede Stadium, Mumbai" },
    create: {
      id: "demo",
      title: "Demo T20: Mumbai vs Chennai",
      teamA: "Mumbai Strikers",
      teamB: "Chennai Kings",
      teamAShort: "MUM",
      teamBShort: "CHE",
      venue: "Wankhede Stadium, Mumbai",
      matchType: "T20",
      oversPerInnings: DEMO_OVERS,
      status: "LIVE",
      isSimulated: true,
      currentInningsNumber: 1,
    },
  });

  await prisma.innings.upsert({
    where: { matchId_inningsNumber: { matchId: "demo", inningsNumber: 1 } },
    update: {},
    create: {
      matchId: "demo",
      inningsNumber: 1,
      battingTeam: match.teamA,
      bowlingTeam: match.teamB,
    },
  });

  console.log(`Demo match ready: id=${match.id} status=${match.status} overs=${match.oversPerInnings}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());