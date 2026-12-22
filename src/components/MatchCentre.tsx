"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, type BallDto, type Snapshot } from "@/lib/api";

const POLL_MS = 1000;
const FEED_LIMIT = 60;

function ballLabel(b: BallDto): string {
  if (b.wicket) return "W";
  if (b.extraType === "wide") return b.totalRuns > 1 ? `${b.totalRuns}wd` : "wd";
  if (b.extraType === "no_ball") return b.runs > 0 ? `${b.runs}+nb` : "nb";
  if (b.extraType === "bye") return `${b.extras}b`;
  if (b.extraType === "leg_bye") return `${b.extras}lb`;
  return String(b.runs);
}

function ballStyle(b: BallDto): string {
  if (b.wicket) return "bg-red-600 text-white";
  if (b.runs === 6) return "bg-purple-600 text-white";
  if (b.runs === 4) return "bg-green-600 text-white";
  if (!b.isLegal) return "bg-amber-100 text-amber-900";
  return "bg-gray-100 text-gray-800";
}

const ordinal = (n: number) => (n === 1 ? "1st" : "2nd");

export default function MatchCentre({ matchId }: { matchId: string }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [balls, setBalls] = useState<BallDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const lastSeq = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const s = await api.snapshot(matchId);
      setSnap(s);
      // First load: fetch recent history. Afterwards: only what we have not seen.
      const since = lastSeq.current === 0 ? Math.max(0, s.lastSeq - FEED_LIMIT) : lastSeq.current;
      if (s.lastSeq > lastSeq.current) {
        const { balls: fresh } = await api.balls(matchId, since);
        if (fresh.length) {
          setBalls((prev) => {
            const seen = new Set(prev.map((b) => b.seq));
            const merged = [...prev, ...fresh.filter((b) => !seen.has(b.seq))].sort((a, b) => a.seq - b.seq);
            return merged.slice(-FEED_LIMIT * 2);
          });
          lastSeq.current = fresh[fresh.length - 1].seq;
        }
      }
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [refresh]);

  if (loading) {
    return <main className="mx-auto max-w-md px-4 py-6"><p aria-live="polite" className="text-gray-500">Loading match…</p></main>;
  }

  if (!snap) {
    return (
      <main className="mx-auto max-w-md px-4 py-6">
        <Link href="/" className="text-sm text-blue-700 underline">← All matches</Link>
        <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {error ?? "Match not found"}{" "}
          <button onClick={() => { setLoading(true); refresh(); }} className="font-semibold underline">Retry</button>
        </div>
      </main>
    );
  }

  const { scoreboard: sb, innings, match, target } = snap;
  const need = target !== null ? target - sb.runs : null;
  const ballsLeft = match.oversPerInnings * 6 - sb.legalBalls;
  const feed = balls.filter((b) => b.innings === innings.number).slice().reverse();

  return (
    <main className="mx-auto max-w-md px-4 py-4">
      <Link href="/" className="text-sm text-blue-700 underline">← All matches</Link>

      {error && (
        <div role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          Connection problem, retrying… ({error})
        </div>
      )}

      <section aria-label="Scoreboard" className="mt-3 rounded-2xl bg-slate-900 p-5 text-white">
        <div className="flex items-center justify-between text-xs uppercase tracking-wide text-slate-300">
          <span>{match.title}</span>
          {match.status === "live" && <span className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white">LIVE</span>}
        </div>
        <div className="mt-3 text-sm text-slate-300">{innings.battingTeam} · {ordinal(innings.label)} innings</div>
        <div className="mt-1 flex items-baseline gap-3" aria-live="polite">
          <span className="text-5xl font-bold tabular-nums">{sb.runs}/{sb.wickets}</span>
          <span className="text-lg text-slate-300 tabular-nums">({sb.overs} ov)</span>
        </div>
        <div className="mt-2 flex gap-4 text-sm text-slate-300">
          <span>Run rate <b className="text-white tabular-nums">{sb.runRate.toFixed(2)}</b></span>
          <span>Extras <b className="text-white tabular-nums">{sb.extras}</b></span>
        </div>
        {need !== null && (
          <div className="mt-3 rounded-lg bg-slate-800 p-2 text-sm">
            {innings.completed
              ? need > 0 ? `${innings.bowlingTeam} won by ${need - 1} runs` : `${innings.battingTeam} won`
              : need > 0 ? `Need ${need} from ${ballsLeft} balls (target ${target})` : `${innings.battingTeam} won`}
          </div>
        )}
        {innings.completed && need === null && <div className="mt-3 rounded-lg bg-slate-800 p-2 text-sm">Innings complete · break</div>}
      </section>

      <section aria-label="Ball by ball" className="mt-5">
        <h2 className="mb-2 text-lg font-semibold">Ball by ball</h2>
        {feed.length === 0 && <p className="text-gray-500">No balls yet. The next delivery will appear here.</p>}
        <ol className="space-y-2">
          {feed.map((b) => (
            <li key={b.seq} className="flex items-start gap-3 rounded-lg border border-gray-100 p-2">
              <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${ballStyle(b)}`} aria-label={`${b.totalRuns} runs${b.wicket ? ", wicket" : ""}`}>
                {ballLabel(b)}
              </span>
              <div className="min-w-0 text-sm">
                <div className="font-medium tabular-nums">{b.over}.{b.ball} · {b.bowler} to {b.batter}</div>
                <div className="text-gray-600">
                  {b.commentary ?? (b.wicket ? `OUT (${b.wicketType})` : `${b.totalRuns} run${b.totalRuns === 1 ? "" : "s"}`)}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}