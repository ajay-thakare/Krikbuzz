"use client";

import { useEffect, useRef, useState } from "react";
import { api, type LeaderboardRow } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function Leaderboard({
  matchId,
  lastSeq,
}: {
  matchId: string;
  lastSeq: number;
}) {
  const { user } = useAuth();
  const [rows, setRows] = useState<LeaderboardRow[] | null>(null);
  const [error, setError] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    api
      .leaderboard(matchId)
      .then((r) => {
        if (id !== reqId.current) return;
        setRows(r.leaderboard);
        setError(false);
      })
      .catch(() => id === reqId.current && setError(true));
  }, [matchId, lastSeq]);

  return (
    <section aria-label="Leaderboard" className="mt-5">
      <h2 className="mb-2 text-lg font-semibold">Leaderboard</h2>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          Couldn&apos;t load the leaderboard. It will retry with the next ball.
        </p>
      )}
      {!rows && !error && <p className="text-sm text-gray-500">Loading…</p>}
      {rows?.length === 0 && (
        <p className="text-sm text-gray-500">
          No scores yet. Predictions are scored when an over ends.
        </p>
      )}
      {rows && rows.length > 0 && (
        <ol className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white text-sm">
          {rows.map((r) => (
            <li
              key={r.userId}
              className={`flex items-center gap-3 px-3 py-2 ${r.userId === user?.id ? "bg-blue-50 font-semibold" : ""}`}
            >
              <span className="w-6 text-center tabular-nums text-gray-600">
                {r.rank}
              </span>
              <span className="min-w-0 flex-1 truncate">
                {r.name}
                {r.userId === user?.id ? " (you)" : ""}
              </span>
              <span className="text-xs text-gray-500">{r.exact} exact</span>
              <span className="w-12 text-right tabular-nums">{r.points}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
