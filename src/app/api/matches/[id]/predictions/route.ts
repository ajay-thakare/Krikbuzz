import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/server/http/errors";
import { requireAuth } from "@/server/auth/guard";
import { createPrediction, listMyPredictions, predictionSchema, toPredictionDto } from "@/server/predictions/service";
import { z } from "zod";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const input = predictionSchema.parse(await readJson(req));
    const p = await createPrediction(user, id, input);
    return NextResponse.json({ prediction: toPredictionDto(p, input.innings) }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const sp = new URL(req.url).searchParams;
    const { limit } = listQuery.parse({ limit: sp.get("limit") ?? undefined });
    return NextResponse.json(
      { predictions: await listMyPredictions(user.id, id, limit) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return errorResponse(err);
  }
}