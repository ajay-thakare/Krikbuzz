import { NextResponse } from "next/server";
import { errorResponse } from "@/server/http/errors";
import { ballsQuerySchema, getBallsSince } from "@/server/matches/balls-service";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const sp = new URL(req.url).searchParams;
    // missing params must be undefined (not null), so the defaults apply
    const query = ballsQuerySchema.parse({
      since: sp.get("since") ?? undefined,
      limit: sp.get("limit") ?? undefined,
    });
    const result = await getBallsSince(id, query);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}