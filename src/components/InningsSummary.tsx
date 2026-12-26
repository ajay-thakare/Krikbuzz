"use client";

import { useEffect, useState } from "react";
import { api, type InningsSummary as Summary } from "@/lib/api";

// refreshKey changes when an innings ends or a new one starts
export default function InningsSummary({
  matchId,
  refreshKey,
}: {
  matchId: string;
  refreshKey: string;
}) {
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    let stale = false;
    api
      .summary(matchId)
      .then((r) => !stale && setSummary(r.summary))
      .catch(() => {}); // optional extra: keep what is shown and try again next innings
    return () => {
      stale = true;
    };
  }, [matchId, refreshKey]);

  if (!summary) return null;

  return (
    <section
      aria-label="Innings summary"
      className="mt-5 rounded-2xl border border-gray-200 bg-white p-4"
    >
      <h2 className="text-lg font-semibold">
        {summary.battingTeam} innings in 3
      </h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
        {summary.highlights.map((h) => (
          <li key={h}>{h}</li>
        ))}
      </ul>
      {summary.source === "AI" && (
        <p className="mt-2 text-xs text-gray-600">
          Written by AI from the ball data
        </p>
      )}
    </section>
  );
}
