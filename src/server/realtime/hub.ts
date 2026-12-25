import type { WebSocket } from "ws";
import type { BallDto } from "../matches/ball-dto";

const MAX_BUFFERED_BYTES = 1_000_000;

export type Session = {
  ws: WebSocket;
  matchId: string;
  lastSentSeq: number;
  catchingUp: boolean;
  buffer: BallDto[];
  isAlive: boolean;
};

export class Hub {
  private rooms = new Map<string, Set<Session>>();
  private heartbeat: NodeJS.Timeout | null = null;

  join(matchId: string, ws: WebSocket, since: number): Session {
    const session: Session = {
      ws,
      matchId,
      lastSentSeq: since,
      catchingUp: true,
      buffer: [],
      isAlive: true,
    };
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(session);
    ws.on("pong", () => (session.isAlive = true));
    const leave = () => this.leave(session);
    ws.once("close", leave);
    ws.once("error", leave);
    return session;
  }

  leave(session: Session) {
    const room = this.rooms.get(session.matchId);
    if (!room) return;
    room.delete(session);
    if (room.size === 0) this.rooms.delete(session.matchId);
  }

  // Send a ball to one session. Handles buffering and de-duplication.
  // Returns true if it was sent immediately.
  deliver(
    session: Session,
    ball: BallDto,
    onGap?: (s: Session, upTo: number) => void,
  ): boolean {
    if (session.catchingUp) {
      session.buffer.push(ball);
      return false;
    }
    if (ball.seq <= session.lastSentSeq) return false; // duplicate
    if (ball.seq > session.lastSentSeq + 1) {
      onGap?.(session, ball.seq); // we missed something: refill from the DB
      return false;
    }
    return this.sendBall(session, ball);
  }

  sendBall(session: Session, ball: BallDto): boolean {
    const ws = session.ws;
    if (ws.readyState !== ws.OPEN) return false;
    ws.send(JSON.stringify(ball));
    session.lastSentSeq = ball.seq;
    return true;
  }

  // Broadcast a ball to every session in the match room.
  broadcastBall(
    matchId: string,
    ball: BallDto,
    onGap?: (s: Session, upTo: number) => void,
  ): number {
    const room = this.rooms.get(matchId);
    if (!room) return 0;
    let sent = 0;
    for (const s of room) {
      if (s.ws.bufferedAmount > MAX_BUFFERED_BYTES) continue; // slow client: gap-fill will repair it
      if (this.deliver(s, ball, onGap)) sent++;
    }
    return sent;
  }

  // Non-ball messages (scoreboard etc.). Only sent to live sessions.
  broadcast(matchId: string, message: unknown): number {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return 0;
    const data = JSON.stringify(message);
    let sent = 0;
    for (const s of room) {
      if (s.catchingUp || s.ws.readyState !== s.ws.OPEN) continue;
      if (s.ws.bufferedAmount > MAX_BUFFERED_BYTES) continue;
      s.ws.send(data);
      sent++;
    }
    return sent;
  }

  startHeartbeat(intervalMs = 30_000) {
    this.heartbeat = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const s of room) {
          if (!s.isAlive) {
            s.ws.terminate();
            continue;
          }
          s.isAlive = false;
          s.ws.ping();
        }
      }
    }, intervalMs);
    this.heartbeat.unref();
  }

  closeAll(code = 1001, reason = "server shutting down") {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const room of this.rooms.values())
      for (const s of room) s.ws.close(code, reason);
  }

  stats() {
    const rooms: Record<string, number> = {};
    for (const [id, room] of this.rooms) rooms[id] = room.size;
    return { rooms, total: Object.values(rooms).reduce((a, b) => a + b, 0) };
  }
}

// server.ts and the API routes load this file as two separate module instances.
// globalThis is shared by both (same process), so they get the same rooms.
const g = globalThis as { krikbuzzHub?: Hub };
export const hub = (g.krikbuzzHub ??= new Hub());
