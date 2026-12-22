import "dotenv/config";
import prisma from "@/server/db/prisma";
import { hashPassword } from "@/server/auth/password";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password || password.length < 8) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in .env");
  process.exit(1);
}

async function main() {
  const passwordHash = await hashPassword(password!);
  const user = await prisma.user.upsert({
    where: { email: email! },
    update: { role: "ADMIN", passwordHash },
    create: { email: email!, name: "Admin", passwordHash, role: "ADMIN" },
  });
  console.log(`Admin ready: ${user.email} (role=${user.role})`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());