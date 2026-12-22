import { NextResponse } from "next/server";
import { errorResponse } from "@/server/http/errors";
import { requireAuth } from "@/server/auth/guard";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    return NextResponse.json({ user: await requireAuth(req) });
  } catch (err) {
    return errorResponse(err);
  }
}