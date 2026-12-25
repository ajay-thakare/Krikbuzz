import type { IncomingMessage } from "http";
import type { WebSocket } from "ws";
import { hub } from "./hub";
import prisma from "../db/prisma";
import { catchUp } from "./catchup";

export function parseConnectParams(rawUrl: string) {
  const url = new URL(rawUrl, "http://localhost");
  const matchId = url.searchParams.get("matchId");
  const rawSince = url.searchParams.get("since");
  const since = rawSince === null || rawSince === "" ? 0 : Number(rawSince);
  const sinceValid = Number.isInteger(since) && since >= 0;
  return { matchId, since: sinceValid ? since : null };
}

export async function handleConnection(ws: WebSocket, req: IncomingMessage) {
  const { matchId, since } = parseConnectParams(req.url!);

  if (!matchId) return ws.close(4400, "matchId is required");
  if (since === null)
    return ws.close(4400, "since must be a non-negative integer");

  // A socket that closes while we look up the match must not join a room.
  let closed = false;
  ws.once("close", () => (closed = true));

  try {
    const match = await prisma.match.findUnique({
      where: { id: matchId },
      select: { id: true },
    });
    if (closed) return;
    if (!match) return ws.close(4404, "match not found");
  } catch (e) {
    console.error("[ws] match lookup failed", e);
    return ws.close(1011, "server error");
  }

  const session = hub.join(matchId, ws, since);
  ws.send(JSON.stringify({ type: "hello", matchId, since }));
  console.log(
    `[ws] connected matchId=${matchId} since=${since} (clients=${hub.stats().total})`,
  );
  ws.on("close", () =>
    console.log(
      `[ws] closed matchId=${matchId} (clients=${hub.stats().total})`,
    ),
  );
  ws.on("error", (e) => console.error("[ws] socket error", e.message));

  try {
    await catchUp(session);
    // from here socket receives chat, so client can now load chat history safely
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify({ type: "live" }));
  } catch (e) {
    console.error("[ws] catch-up failed", e);
    ws.close(1011, "catch-up failed");
  }
}
