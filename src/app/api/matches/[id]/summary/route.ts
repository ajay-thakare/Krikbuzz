import { NextResponse } from "next/server";
import { ApiError, errorResponse } from "@/server/http/errors";
import { latestSummary } from "@/server/summary/service";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const summary = await latestSummary(id);
    if (summary === undefined)
      throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${id}" not found`);
    return NextResponse.json({ summary });
  } catch (err) {
    return errorResponse(err);
  }
}
