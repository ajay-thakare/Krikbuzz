"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  api,
  ApiClientError,
  type MyPrediction,
  type PredictionWindow,
} from "@/lib/api";
import { useAuth } from "@/lib/auth";

const BUCKETS = ["0-5", "6-10", "11+"] as const;

const CLOSED_TEXT: Record<string, string> = {
  INNINGS_COMPLETE:
    "Innings break. Predictions reopen when the next innings starts.",
  NO_MORE_OVERS:
    "The final over is under way. No more predictions this innings.",
  MATCH_NOT_LIVE: "This match isn't live right now.",
};

export default function PredictionPanel({
  matchId,
  lastSeq,
}: {
  matchId: string;
  lastSeq: number;
}) {
  const { user, token, ready, logout, openLogin } = useAuth();
  const [win, setWin] = useState<PredictionWindow | null>(null);
  const [mine, setMine] = useState<MyPrediction[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const reqId = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++reqId.current;
    try {
      const [w, m] = await Promise.all([
        api.predictionWindow(matchId),
        token ? api.myPredictions(matchId, token) : Promise.resolve(null),
      ]);
      if (id !== reqId.current) return; // a newer refresh already ran
      setWin(w);
      setMine(m?.predictions ?? []);
      setLoadError(false);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) logout();
      else if (id === reqId.current) setLoadError(true);
    }
  }, [matchId, token, logout]);

  // refresh on mount, on login/logout, and whenever a new ball arrives
  useEffect(() => {
    void refresh();
  }, [refresh, lastSeq]);

  async function pick(bucket: string) {
    if (!token || !win?.open) return;
    setBusy(bucket);
    setNotice(null);
    try {
      await api.predict(matchId, token, {
        innings: win.innings,
        over: win.over,
        bucket,
      });
      setNotice({
        ok: true,
        text: `Locked in ${bucket} runs for over ${win.over + 1}.`,
      });
    } catch (e) {
      if (e instanceof ApiClientError) {
        if (e.status === 401) {
          logout();
          setNotice({
            ok: false,
            text: "Your session expired. Please log in again.",
          });
        } else if (e.code === "PREDICTION_CLOSED") {
          setNotice({
            ok: false,
            text: "That over has just started, so it is locked. The next over is now open.",
          });
        } else if (e.code === "PREDICTION_EXISTS") {
          setNotice({ ok: false, text: "You already predicted this over." });
        } else {
          setNotice({ ok: false, text: e.message });
        }
      } else {
        setNotice({ ok: false, text: "Network problem. Please try again." });
      }
    } finally {
      setBusy(null);
      await refresh();
    }
  }

  const current = win?.open
    ? mine.find((p) => p.innings === win.innings && p.over === win.over)
    : undefined;

  return (
    <section
      aria-label="Predictions"
      className="mt-5 rounded-2xl border border-gray-200 bg-white p-4"
    >
      <h2 className="text-lg font-semibold">Predict the over</h2>

      {!ready && <p className="mt-2 text-sm text-gray-500">Loading…</p>}
      {ready && !user && (
        <div className="mt-2">
          <p className="text-sm text-gray-600">
            Guess the runs in each over and climb the leaderboard.
          </p>
          <button
            type="button"
            onClick={openLogin}
            className="mt-3 w-full rounded-lg bg-slate-900 py-2.5 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Log in to predict
          </button>
        </div>
      )}

      {ready && user && (
        <div className="mt-2">
          {loadError && (
            <p role="alert" className="text-sm text-red-700">
              Couldn&apos;t load predictions. Retrying with the next ball…
            </p>
          )}
          {!win && !loadError && (
            <p className="text-sm text-gray-500">Loading…</p>
          )}

          {win && !win.open && (
            <p className="text-sm text-gray-600">
              {CLOSED_TEXT[win.reason] ?? "Predictions are closed right now."}
            </p>
          )}

          {win?.open && (
            <>
              <p className="text-sm text-gray-600">
                How many runs will be scored in <b>over {win.over + 1}</b>?
                Locks when its first ball is bowled. 10 points for the right
                range, 3 for the next one.
              </p>
              <div
                role="group"
                aria-label={`Runs in over ${win.over + 1}`}
                className="mt-3 grid grid-cols-3 gap-2"
              >
                {BUCKETS.map((b) => {
                  const chosen = current?.bucket === b;
                  return (
                    <button
                      key={b}
                      onClick={() => pick(b)}
                      disabled={!!current || busy !== null}
                      aria-pressed={chosen}
                      className={`rounded-lg border py-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
                        chosen
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-gray-300 bg-white text-gray-900 disabled:opacity-50"
                      }`}
                    >
                      {busy === b ? "…" : b}
                    </button>
                  );
                })}
              </div>
              {current && (
                <p className="mt-2 text-sm text-green-800">
                  Your pick for over {win.over + 1}: {current.bucket}. It&apos;s
                  locked in.
                </p>
              )}
            </>
          )}

          <div aria-live="polite">
            {notice && (
              <p
                role={notice.ok ? "status" : "alert"}
                className={`mt-2 text-sm ${notice.ok ? "text-green-800" : "text-red-700"}`}
              >
                {notice.text}
              </p>
            )}
          </div>

          {mine.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-semibold">Your recent picks</h3>
              <ul className="mt-1 divide-y divide-gray-100 text-sm">
                {mine.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex justify-between py-1.5">
                    <span>
                      Over {p.over + 1} · {p.bucket}
                    </span>
                    <span
                      className={
                        p.points === null
                          ? "text-gray-500"
                          : p.points >= 10
                            ? "font-semibold text-green-700"
                            : "text-gray-800"
                      }
                    >
                      {p.points === null ? "pending" : `+${p.points}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
