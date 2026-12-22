import prisma from "../db/prisma";
import { ApiError } from "../http/errors";
import { verifyToken } from "./jwt";
import { toPublicUser } from "./service";

export type AuthUser = ReturnType<typeof toPublicUser>;

export function bearerToken(header: string | null): string | null {
  if (!header) return null;
  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (rest.length > 0 || scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

// Also reused by the WebSocket layer later.
export async function authenticateToken(token: string): Promise<AuthUser> {
  let sub: string | undefined;
  try {
    sub = (await verifyToken(token)).sub;
  } catch {
    throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");
  }
  if (!sub) throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");

  // Role comes from the database, not the token, so a role change takes effect immediately.
  const user = await prisma.user.findUnique({ where: { id: sub } });
  if (!user) throw new ApiError(401, "INVALID_TOKEN", "Invalid or expired token");
  return toPublicUser(user);
}

export async function requireAuth(req: Request): Promise<AuthUser> {
  const token = bearerToken(req.headers.get("authorization"));
  if (!token) throw new ApiError(401, "UNAUTHORIZED", "Missing bearer token");
  return authenticateToken(token);
}

export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await requireAuth(req);
  if (user.role !== "admin") throw new ApiError(403, "FORBIDDEN", "Admin access required");
  return user;
}