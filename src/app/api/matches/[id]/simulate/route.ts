import { NextResponse } from "next/server";
import { errorResponse } from "@/server/http/errors";
import { requireAdmin } from "@/server/auth/guard";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await ctx.params;
    // TODO : start/advance the simulator for this match
    return NextResponse.json({ status: "accepted", matchId: id, by: admin.email });
  } catch (err) {
    return errorResponse(err);
  }
}