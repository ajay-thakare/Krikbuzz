import { z } from "zod";
import prisma from "../db/prisma";
import { ApiError } from "../http/errors";
import { hashPassword, verifyPassword } from "./password";
import { signToken } from "./jwt";

const email = z.string().trim().toLowerCase().pipe(z.email("Invalid email"));

export const signupSchema = z.object({
  email,
  password: z.string().min(8, "Password must be at least 8 characters").max(72),
  name: z.string().trim().min(1, "Name is required").max(80),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required"),
});

type DbUser = { id: string; email: string; name: string; role: "FAN" | "ADMIN" };

export function toPublicUser(u: DbUser) {
  return { id: u.id, email: u.email, name: u.name, role: u.role.toLowerCase() as "fan" | "admin" };
}

async function issue(u: DbUser) {
  const user = toPublicUser(u);
  const token = await signToken({ sub: user.id, role: user.role });
  return { token, user };
}

export async function signup(input: z.infer<typeof signupSchema>) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists");

  try {
    // role is never read from the request: every signup is a fan
    const user = await prisma.user.create({
      data: {
        email: input.email,
        name: input.name,
        passwordHash: await hashPassword(input.password),
        role: "FAN",
      },
    });
    return issue(user);
  } catch (e) {
    // two signups racing past the check above: the unique index catches it
    if ((e as { code?: string }).code === "P2002") {
      throw new ApiError(409, "EMAIL_TAKEN", "An account with this email already exists");
    }
    throw e;
  }
}

export async function login(input: z.infer<typeof loginSchema>) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  // same message for "no such user" and "wrong password" so emails can't be probed
  const ok = user && (await verifyPassword(input.password, user.passwordHash));
  if (!user || !ok) throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  return issue(user);
}