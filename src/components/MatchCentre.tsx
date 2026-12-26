"use client";

import Link from "next/link";
import type { BallDto } from "@/lib/api";
import { useMatchSocket, type ConnStatus } from "@/lib/useMatchSocket";
import PredictionPanel from "@/components/PredictionPanel";
import Leaderboard from "@/components/Leaderboard";
import ChatPanel from "@/components/ChatPanel";
import AskPanel from "./AskPanel";
import InningsSummary from "@/components/InningsSummary";

function ballLabel(b: BallDto): string {
  if (b.wicket) return "W";
  if (b.extraType === "wide")
    return b.totalRuns > 1 ? `${b.totalRuns}wd` : "wd";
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

function StatusBadge({ status }: { status: ConnStatus }) {
  const map = {
    live: ["bg-green-100 text-green-800", "Live"],
    connecting: ["bg-gray-100 text-gray-700", "Connecting…"],
    reconnecting: ["bg-amber-100 text-amber-900", "Reconnecting…"],
  } as const;

  const [cls, text] = map[status];

  return (
    <span
      role="status"
      aria-live="polite"
      className={`rounded px-2 py-0.5 text-xs font-semibold ${cls}`}
    >
      {text}
    </span>
  );
}

export default function MatchCentre({ matchId }: { matchId: string }) {
  const {
    snap,
    balls,
    status,
    error,
    loading,
    retryNow,
    chat,
    chatError,
    addChat,
  } = useMatchSocket(matchId);

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-md px-4 py-4 lg:max-w-5xl">
        <p role="status" className="sr-only">
          Loading match…
        </p>
        <div aria-hidden="true" className="space-y-3 motion-safe:animate-pulse">
          <div className="h-44 rounded-2xl bg-gray-200" />
          <div className="h-16 rounded-lg bg-gray-200" />
          <div className="h-16 rounded-lg bg-gray-200" />
        </div>
      </main>
    );
  }

  if (!snap) {
    return (
      <main className="mx-auto max-w-md px-4 py-6">
        <Link href="/" className="text-sm text-blue-700 underline">
          ← All matches
        </Link>

        <div
          role="alert"
          className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800"
        >
          {error ?? "Match not found"}{" "}
          <button onClick={retryNow} className="font-semibold underline">
            Retry
          </button>
        </div>
      </main>
    );
  }

  const { scoreboard: sb, innings, match, target } = snap;
  const need = target !== null ? target - sb.runs : null;
  const ballsLeft = match.oversPerInnings * 6 - sb.legalBalls;
  const feed = balls
    .filter((b) => b.innings === innings.number)
    .slice()
    .reverse();
  const extras = feed.reduce((n, b) => n + b.extras, 0);

  return (
    <main className="mx-auto w-full max-w-md px-4 pt-4 pb-24 lg:max-w-5xl">
      <h1 className="sr-only">
        {match.teamA} vs {match.teamB}
      </h1>
      <div className="flex items-center justify-between">
        <Link href="/" className="text-sm text-blue-700 underline">
          ← All matches
        </Link>
        <StatusBadge status={status} />
      </div>

      {status === "reconnecting" && (
        <p className="mt-2 rounded-lg bg-amber-100 p-2 text-sm text-amber-900">
          Connection lost. Showing the last score received; missed balls will
          load when you&apos;re back.
        </p>
      )}

      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-6">
        <div className="min-w-0">
          <section
            aria-label="Scoreboard"
            className="mt-3 rounded-2xl bg-slate-900 p-5 text-white"
          >
            <div className="flex items-center justify-between text-xs uppercase tracking-wide text-slate-300">
              <span>{match.title}</span>
              {match.status === "live" && (
                <span className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white">
                  LIVE
                </span>
              )}
            </div>

            <div className="mt-3 text-sm text-slate-300">
              {innings.battingTeam} · {ordinal(innings.label)} innings
            </div>

            <div className="mt-1 flex items-baseline gap-3" aria-live="polite">
              <span className="text-5xl font-bold tabular-nums">
                {sb.runs}/{sb.wickets}
              </span>
              <span className="text-lg text-slate-300 tabular-nums">
                ({sb.overs} ov)
              </span>
            </div>

            <div className="mt-2 flex gap-4 text-sm text-slate-300">
              <span>
                Run rate{" "}
                <b className="text-white tabular-nums">
                  {sb.runRate.toFixed(2)}
                </b>
              </span>
              <span>
                Extras <b className="text-white tabular-nums">{extras}</b>
              </span>
            </div>

            {need !== null &&
              (() => {
                const oversDone =
                  sb.legalBalls >= match.oversPerInnings * 6 ||
                  sb.wickets >= 10;
                let text: string;
                if (need <= 0)
                  text = `${innings.battingTeam} won by ${10 - sb.wickets} wickets`;
                else if (oversDone)
                  text = `${innings.bowlingTeam} won by ${need - 1} runs`;
                else
                  text = `Need ${need} from ${ballsLeft} balls (target ${target})`;
                return (
                  <div className="mt-3 rounded-lg bg-slate-800 p-2 text-sm">
                    {text}
                  </div>
                );
              })()}

            {innings.completed && need === null && (
              <div className="mt-3 rounded-lg bg-slate-800 p-2 text-sm">
                Innings complete · break
              </div>
            )}
          </section>

          <InningsSummary
            matchId={matchId}
            refreshKey={`${innings.number}-${innings.completed}`}
          />

          <section aria-label="Ball by ball" className="mt-5">
            <h2 className="mb-2 text-lg font-semibold">Ball by ball</h2>

            {feed.length === 0 && (
              <p className="text-gray-500">
                No balls yet. The next delivery will appear here.
              </p>
            )}

            <ol
              tabIndex={0}
              aria-label="Deliveries, newest first"
              className="max-h-96 space-y-2 overflow-y-auto lg:max-h-128"
            >
              {feed.map((b) => (
                <li
                  key={b.seq}
                  className="flex items-start gap-3 rounded-lg border border-gray-200 bg-white p-2"
                >
                  <span
                    role="img"
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${ballStyle(b)}`}
                    aria-label={`${b.totalRuns} runs${b.wicket ? ", wicket" : ""}`}
                  >
                    {ballLabel(b)}
                  </span>

                  <div className="min-w-0 text-sm">
                    <div className="font-medium tabular-nums">
                      {b.over}.{b.ball} · {b.bowler} to {b.batter}
                    </div>
                    <div className="text-gray-600">
                      {b.commentary ??
                        (b.wicket
                          ? `OUT (${b.wicketType})`
                          : `${b.totalRuns} run${b.totalRuns === 1 ? "" : "s"}`)}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <div className="min-w-0 lg:[&>section:first-child]:mt-3">
          <PredictionPanel matchId={matchId} lastSeq={snap.lastSeq} />
          <Leaderboard matchId={matchId} lastSeq={snap.lastSeq} />
          <ChatPanel
            matchId={matchId}
            messages={chat}
            loadError={chatError}
            onSent={addChat}
          />
        </div>
      </div>

      <AskPanel matchId={matchId} />
    </main>
  );
}
