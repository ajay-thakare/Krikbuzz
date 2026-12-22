import type { WebSocket } from "ws";

const MAX_BUFFERED_BYTES = 1_000_000;

type LiveSocket = WebSocket & { isAlive?: boolean };

export class Hub {
  private rooms = new Map<string, Set<LiveSocket>>();
  private heartbeat: NodeJS.Timeout | null = null;

  join(matchId: string, ws: LiveSocket) {
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(ws);
    ws.isAlive = true;
    ws.on("pong", () => (ws.isAlive = true));

    const leave = () => this.leave(matchId, ws);
    ws.once("close", leave);
    ws.once("error", leave);
  }

  leave(matchId: string, ws: LiveSocket) {
    const room = this.rooms.get(matchId);
    if (!room) return;
    room.delete(ws);
    if (room.size === 0) this.rooms.delete(matchId);
  }

  // Serialise once, send the same string to everyone in the room.
  broadcast(matchId: string, message: unknown): number {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return 0;
    const data = JSON.stringify(message);
    let sent = 0;
    for (const ws of room) {
      if (ws.readyState !== ws.OPEN) continue;
      if (ws.bufferedAmount > MAX_BUFFERED_BYTES) continue; // slow client: it will catch up via since=
      ws.send(data);
      sent++;
    }
    return sent;
  }

  startHeartbeat(intervalMs = 30_000) {
    this.heartbeat = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const ws of room) {
          if (ws.isAlive === false) {
            ws.terminate(); // triggers "close"(which removes it from the room)
            continue;
          }
          ws.isAlive = false;
          ws.ping();
        }
      }
    }, intervalMs);
    this.heartbeat.unref();
  }

  closeAll(code = 1001, reason = "server shutting down") {
    if (this.heartbeat) clearInterval(this.heartbeat);
    for (const room of this.rooms.values()) for (const ws of room) ws.close(code, reason);
  }

  stats() {
    const rooms: Record<string, number> = {};
    for (const [id, room] of this.rooms) rooms[id] = room.size;
    return { rooms, total: Object.values(rooms).reduce((a, b) => a + b, 0) };
  }
}

export const hub = new Hub();