"use client";

import { useState } from "react";
import { api, ApiClientError } from "@/lib/api";

const SUGGESTIONS = [
  "Who is the top scorer?",
  "What is the score?",
  "Who has the most wickets?",
];

export default function AskPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{
    question: string;
    answer: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const { answer } = await api.ask(matchId, q);
      setResult({ question: q, answer });
      setQuestion("");
    } catch (err) {
      // the typed question stays in the box so it can be sent again
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Network problem. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Ask the match"
      className="mt-5 rounded-2xl border border-gray-200 bg-white p-4"
    >
      <h2 className="text-lg font-semibold">Ask the match</h2>

      <div className="mt-2 flex flex-wrap gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => void ask(s)}
            className="rounded-full border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            {s}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(question);
        }}
        className="mt-3 flex gap-2"
      >
        <input
          aria-label="Your question"
          placeholder="Ask about this game"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          maxLength={200}
          className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-600"
        />
        <button
          type="submit"
          disabled={busy || !question.trim()}
          className="rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
        >
          Ask
        </button>
      </form>

      <div aria-live="polite" className="mt-3 text-sm">
        {busy && <p className="text-gray-500">Checking the match data…</p>}
        {result && (
          <>
            <p className="text-gray-500">{result.question}</p>
            <p className="mt-1 font-medium">{result.answer}</p>
          </>
        )}
        {error && <p className="text-red-700">{error}</p>}
      </div>
    </section>
  );
}
