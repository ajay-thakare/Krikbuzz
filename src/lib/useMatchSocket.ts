"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, type BallDto, type Scoreboard, type Snapshot } from "@/lib/api";

export type ConnStatus = "connecting" | "live" | "reconnecting";

const FEED_MAX = 120;
const INITIAL_BALLS = 60;

type SocketMessage = {
  type?: string;
  seq?: number;
  scoreboard?: Scoreboard;
  inningsComplete?: boolean;
};

function wsUrl(matchId: string, since: number) {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${window.location.host}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
}

export function useMatchSocket(matchId: string) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [balls, setBalls] = useState<BallDto[]>([]);
  const [status, setStatus] = useState<ConnStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const lastSeq = useRef(0);
  const ws = useRef<WebSocket | null>(null);
  const retry = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const downSince = useRef<number | null>(null);
  const disposed = useRef(false);
  // lets connect() schedule itself again without referring to itself before it is declared
  const connectRef = useRef<() => void>(() => {});

  const addBalls = useCallback((fresh: BallDto[]) => {
    if (fresh.length === 0) return;
    setBalls((prev) => {
      const seen = new Set(prev.map((b) => b.seq));
      const merged = [...prev, ...fresh.filter((b) => !seen.has(b.seq))].sort(
        (a, b) => a.seq - b.seq,
      );
      return merged.slice(-FEED_MAX);
    });
    lastSeq.current = Math.max(lastSeq.current, ...fresh.map((b) => b.seq));
  }, []);

  const refreshSnapshot = useCallback(async () => {
    const s = await api.snapshot(matchId);
    setSnap(s);
    return s;
  }, [matchId]);

  const connect = useCallback(() => {
    if (disposed.current) return;
    ws.current?.close();
    const socket = new WebSocket(wsUrl(matchId, lastSeq.current));
    ws.current = socket;

    socket.onopen = () => {
      retry.current = 0;
      downSince.current = null;
      setStatus("live");
    };

    socket.onmessage = (ev) => {
      let m: SocketMessage;
      try {
        m = JSON.parse(ev.data);
      } catch {
        return;
      }

      if (m.type === "ball") {
        const ball = m as unknown as BallDto;
        addBalls([ball]);
        setSnap((prev) => {
          if (prev && ball.innings !== prev.innings.number) {
            void refreshSnapshot().catch(() => {});
          }
          return prev;
        });
      } else if (m.type === "scoreboard") {
        const sb = m.scoreboard;
        const seq = m.seq;
        if (sb && typeof seq === "number") {
          setSnap((prev) =>
            prev
              ? {
                  ...prev,
                  // the live message does not carry a correct extras count, so keep the snapshot's
                  scoreboard: { ...sb, extras: prev.scoreboard.extras },
                  lastSeq: seq,
                }
              : prev,
          );
        }
        if (m.inningsComplete) void refreshSnapshot().catch(() => {});
      }
    };

    socket.onclose = (ev) => {
      if (disposed.current || ws.current !== socket) return;
      if (ev.code === 4404 || ev.code === 4400) {
        setError("This match is not available");
        return;
      }
      setStatus("reconnecting");
      downSince.current ??= Date.now();
      const delay =
        Math.min(10_000, 1000 * 2 ** retry.current) + Math.random() * 500;
      retry.current += 1;
      retryTimer.current = setTimeout(() => connectRef.current(), delay);
    };
    // onerror is always followed by onclose, which handles the retry
  }, [matchId, addBalls, refreshSnapshot]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  // initial load
  useEffect(() => {
    disposed.current = false;
    (async () => {
      try {
        const s = await refreshSnapshot();
        const from = Math.max(0, s.lastSeq - INITIAL_BALLS);
        const { balls: recent } = await api.balls(matchId, from);
        addBalls(recent);
        lastSeq.current = Math.max(lastSeq.current, s.lastSeq);
        setError(null);
        connect();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong");
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      disposed.current = true;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      ws.current?.close();
    };
  }, [matchId, connect, refreshSnapshot, addBalls]);

  // reconnect immediately when the tab becomes visible again
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const s = ws.current;
      if (
        !s ||
        s.readyState === WebSocket.CLOSED ||
        s.readyState === WebSocket.CLOSING
      ) {
        if (retryTimer.current) clearTimeout(retryTimer.current);
        retry.current = 0;
        connect();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [connect]);

  // fallback: if the socket has been down for more than 15 s, poll the snapshot
  useEffect(() => {
    const t = setInterval(() => {
      if (downSince.current && Date.now() - downSince.current > 15_000) {
        refreshSnapshot().catch(() => {});
      }
    }, 3000);
    return () => clearInterval(t);
  }, [refreshSnapshot]);

  const retryNow = useCallback(() => {
    setLoading(true);
    setError(null);
    refreshSnapshot()
      .then(() => connect())
      .catch((e) =>
        setError(e instanceof Error ? e.message : "Something went wrong"),
      )
      .finally(() => setLoading(false));
  }, [connect, refreshSnapshot]);

  return { snap, balls, status, error, loading, retryNow };
}
