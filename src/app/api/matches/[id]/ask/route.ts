import { NextResponse } from "next/server";
import { z } from "zod";
import { askMatch } from "@/server/ask/service";
import { errorResponse, readJson } from "@/server/http/errors";

export const dynamic = "force-dynamic";

const schema = z.object({ question: z.string().trim().min(1).max(200) });

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const { question } = schema.parse(await readJson(req));
    return NextResponse.json({ answer: await askMatch(id, question) });
  } catch (err) {
    return errorResponse(err);
  }
}
