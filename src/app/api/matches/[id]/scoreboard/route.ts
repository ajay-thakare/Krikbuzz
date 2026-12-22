import { NextResponse } from "next/server";
import { errorResponse } from "@/server/http/errors";
import { getSnapshot } from "@/server/matches/snapshot-service";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    return NextResponse.json(await getSnapshot(id), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}