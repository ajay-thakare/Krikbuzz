
import "dotenv/config";

import prisma from "@/server/db/prisma";


async function main() {
  const tables = await prisma.$queryRaw<{ table_name: string }[]>`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' ORDER BY table_name`;
  console.log("Tables:", tables.map((t) => t.table_name).join(", "));
  console.log("Users:", await prisma.user.count());
  console.log("Balls:", await prisma.ball.count());
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());