import "dotenv/config";
import prisma from "@/server/db/prisma";

// Accounts created by the test scripts. Admins are never touched.
const TEST_EMAIL =
  /^(burst|chattest|x?fan|modtest|predtest|readtest|scoretest|simtest|timing|me)\d+(x\d+)?@test\.com$/i;

async function main() {
  const keep = (process.env.KEEP_EMAIL ?? "").toLowerCase();
  if (!keep)
    throw new Error(
      "Set KEEP_EMAIL to your README fan login, so it is never deleted",
    );
  const clearChat = process.env.CLEAR_CHAT === "yes";

  const users = await prisma.user.findMany({
    where: { role: { not: "ADMIN" } },
    select: { id: true, email: true },
  });
  const ids = users
    .filter((u) => TEST_EMAIL.test(u.email) && u.email.toLowerCase() !== keep)
    .map((u) => u.id);
  const chatWhere = clearChat ? {} : { userId: { in: ids } };

  console.log(`test users: ${ids.length}`);
  console.log(
    `their predictions: ${await prisma.prediction.count({ where: { userId: { in: ids } } })}`,
  );
  console.log(
    `chat messages to delete: ${await prisma.chatMessage.count({ where: chatWhere })}`,
  );

  if (process.env.CONFIRM !== "yes") {
    console.log('\nDry run, nothing deleted. Set CONFIRM="yes" to delete.');
    return;
  }
  await prisma.$transaction([
    prisma.chatMessage.deleteMany({ where: chatWhere }),
    prisma.prediction.deleteMany({ where: { userId: { in: ids } } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }),
  ]);
  console.log("\nDeleted.");
}

main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
