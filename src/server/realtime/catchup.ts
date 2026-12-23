import prisma from "../db/prisma";
import { toBallDto, type BallDto } from "../matches/ball-dto";
import { hub, type Session } from "./hub";

const PAGE = 500;

async function fetchAfter(matchId: string, seq: number, take: number): Promise<BallDto[]> {
  const rows = await prisma.ball.findMany({
    where: { innings: { matchId }, seq: { gt: seq } },
    orderBy: { seq: "asc" },
    take,
    include: { innings: { select: { inningsNumber: true } }, commentary: { select: { content: true } } },
  });
  return rows.map(toBallDto);
}

// Send every ball after session.lastSentSeq, in order, in pages.
async function drain(session: Session, upTo?: number) {
  for (;;) {
    if (session.ws.readyState !== session.ws.OPEN) return;
    const page = await fetchAfter(session.matchId, session.lastSentSeq, PAGE);
    if (page.length === 0) return;
    for (const b of page) {
      if (upTo !== undefined && b.seq > upTo) return;
      if (b.seq <= session.lastSentSeq) continue;
      hub.sendBall(session, b);
    }
    if (page.length < PAGE) return;
  }
}

// Called once after joining. Sends history, then flushes the live buffer, then goes live.
export async function catchUp(session: Session) {
  await drain(session);

  // Flush buffered live balls. No awaits between here and catchingUp = false.
  const buffered = session.buffer.sort((a, b) => a.seq - b.seq);
  session.buffer = [];
  for (const b of buffered) {
    if (b.seq <= session.lastSentSeq) continue; // already sent during catch-up
    if (b.seq > session.lastSentSeq + 1) {
      // gap between catch-up and the buffer: refill, then continue
      await drain(session, b.seq);
    }
    if (b.seq === session.lastSentSeq + 1) hub.sendBall(session, b);
  }
  session.catchingUp = false;
}

// Called when a live ball arrives with a gap in front of it.
const repairing = new WeakSet<Session>();
export function repairGap(session: Session, upTo: number) {
  if (repairing.has(session)) return;
  repairing.add(session);
  session.catchingUp = true; // buffer live balls while we refill
  void (async () => {
    try {
      await drain(session, upTo);
      await catchUp(session);
    } catch (e) {
      console.error("[ws] gap repair failed", e);
      session.ws.close(1011, "catch-up failed");
    } finally {
      repairing.delete(session);
    }
  })();
}