import { z } from "zod";
import type { AuthUser } from "../auth/guard";
import prisma from "../db/prisma";
import { ApiError } from "../http/errors";
import { hub } from "../realtime/hub";
import { moderateMessage } from "./moderation";
import { takeChatSlot } from "./rate-limit";

export const chatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Message is empty")
    .max(500, "Message is longer than 500 characters"),
});

export const chatListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

type ChatRow = {
  id: string;
  matchId: string;
  userId: string;
  text: string;
  createdAt: Date;
  user: { name: string };
};

// Same shape over REST and WebSocket. Never includes the email.
function toChatDto(m: ChatRow) {
  return {
    id: m.id,
    matchId: m.matchId,
    userId: m.userId,
    name: m.user.name,
    text: m.text,
    createdAt: m.createdAt.toISOString(),
  };
}

// async function assertMatch(matchId: string) {
//   const match = await prisma.match.findUnique({
//     where: { id: matchId },
//     select: { id: true },
//   });
//   if (!match)
//     throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);
// }

// matches are not deleted while the server runs, so remember the ones already seen
const knownMatches = new Set<string>();

async function assertMatch(matchId: string) {
  if (knownMatches.has(matchId)) return;
  const match = await prisma.match.findUnique({
    where: { id: matchId },
    select: { id: true },
  });
  if (!match)
    throw new ApiError(404, "MATCH_NOT_FOUND", `Match "${matchId}" not found`);
  knownMatches.add(matchId);
}

export async function createChatMessage(
  user: AuthUser,
  matchId: string,
  text: string,
) {
  await assertMatch(matchId);

  const slot = takeChatSlot(user.id);
  if (!slot.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      "You are sending messages too fast",
      {
        retryAfterMs: slot.retryAfterMs,
      },
    );
  }

  const verdict = await moderateMessage(text);
  if (!verdict.allowed)
    throw new ApiError(422, "MESSAGE_BLOCKED", verdict.reason);

  const row = await prisma.chatMessage.create({
    data: { userId: user.id, matchId, text },
  });
  const message = toChatDto({ ...row, user: { name: user.name } });

  // after the insert, so nobody sees a message that history would not return
  hub.broadcast(matchId, { type: "chat", ...message });
  return message;
}

// Newest `limit` messages, returned oldest first (ready to display).
export async function listChatMessages(matchId: string, limit: number) {
  await assertMatch(matchId);
  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { user: { select: { name: true } } },
  });
  return rows.reverse().map(toChatDto);
}
