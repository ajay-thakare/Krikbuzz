"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type MatchSummary } from "@/lib/api";

export default function Home() {
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setError(null);
    api
      .matches()
      .then((r) => setMatches(r.matches))
      .catch((e) => setError(e.message));
  };
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <main className="mx-auto w-full max-w-md px-4 py-6 lg:max-w-5xl">
      <h1 className="text-2xl font-bold">Matches</h1>
      <p className="mb-4 text-sm text-gray-500">Live cricket, ball by ball.</p>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"
        >
          {error}{" "}
          <button onClick={load} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}
      {!matches && !error && (
        <p aria-live="polite" className="text-gray-500">
          Loading matches…
        </p>
      )}
      {matches?.length === 0 && (
        <p className="text-gray-500">No matches yet.</p>
      )}

      <ul className="grid gap-3 lg:grid-cols-2">
        {matches?.map((m) => {
          const cur = m.innings.at(-1);
          return (
            <li key={m.id}>
              <Link
                href={`/match/${m.id}`}
                className="block rounded-xl border border-gray-200 p-4 shadow-sm hover:border-gray-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
              >
                <div className="flex items-center justify-between text-xs uppercase tracking-wide text-gray-500">
                  <span>{m.venue}</span>
                  {m.status === "live" && (
                    <span className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white">
                      LIVE
                    </span>
                  )}
                </div>
                <div className="mt-1 font-semibold">
                  {m.teamA} vs {m.teamB}
                </div>
                {cur && (
                  <div className="text-sm text-gray-600">
                    {cur.battingTeam}: {cur.runs}/{cur.wickets} ({cur.overs})
                  </div>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
