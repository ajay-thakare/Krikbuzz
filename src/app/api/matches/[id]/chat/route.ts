import { NextResponse } from "next/server";
import { requireAuth } from "@/server/auth/guard";
import {
  chatListQuery,
  chatSchema,
  createChatMessage,
  listChatMessages,
} from "@/server/chat/service";
import { errorResponse, readJson } from "@/server/http/errors";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireAuth(req);
    const { id } = await ctx.params;
    const { text } = chatSchema.parse(await readJson(req));
    const message = await createChatMessage(user, id, text);
    return NextResponse.json({ message }, { status: 201 });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await ctx.params;
    const sp = new URL(req.url).searchParams;
    const { limit } = chatListQuery.parse({
      limit: sp.get("limit") ?? undefined,
    });
    return NextResponse.json(
      { messages: await listChatMessages(id, limit) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    return errorResponse(err);
  }
}
