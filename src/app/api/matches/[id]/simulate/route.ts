import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth/guard";
import prisma from "@/server/db/prisma";
import { ApiError, errorResponse } from "@/server/http/errors";
import { getSimulator } from "@/server/simulator/simulator";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await requireAdmin(req);
    const { id } = await ctx.params;
    const match = await prisma.match.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!match)
      throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${id}" not found`);

    const sim = getSimulator(id);
    if (!sim)
      throw new ApiError(
        409,
        "SIMULATOR_NOT_RUNNING",
        "This server is not simulating that match",
      );

    const advanced = await sim.advance();
    return NextResponse.json({
      status: "accepted",
      matchId: id,
      advanced,
      by: admin.email,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
