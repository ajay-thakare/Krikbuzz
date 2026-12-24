import { NextResponse } from "next/server";
import { z } from "zod";
import { errorResponse } from "@/server/http/errors";
import { getLeaderboard } from "@/server/predictions/leaderboard";

export const dynamic = "force-dynamic";

const query = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const sp = new URL(req.url).searchParams;
    const { limit } = query.parse({ limit: sp.get("limit") ?? undefined });
    return NextResponse.json(await getLeaderboard(id, limit), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
