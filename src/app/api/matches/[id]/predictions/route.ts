import { NextResponse } from "next/server";
import { errorResponse, readJson } from "@/server/http/errors";
import { requireAuth } from "@/server/auth/guard";
import { createPrediction, predictionSchema, toPredictionDto } from "@/server/predictions/service";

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