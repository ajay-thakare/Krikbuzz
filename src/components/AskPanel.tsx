"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { api, ApiClientError } from "@/lib/api";

const SUGGESTIONS = [
  "Who is the top scorer?",
  "What is the score?",
  "Who has the most wickets?",
];

// the parts of the browser's speech recognition
type Recognition = {
  lang: string;
  onresult: (e: { results: { 0: { transcript: string } }[] }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start: () => void;
  abort: () => void;
};

function getRecognition(): (new () => Recognition) | undefined {
  const w = window as unknown as {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export default function AskPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<{
    question: string;
    answer: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  // false on the server, so the button only appears in browsers that have it
  const canListen = useSyncExternalStore(
    () => () => {},
    () => Boolean(getRecognition()),
    () => false,
  );

  function toggleMic() {
    if (listening) return recognition.current?.abort();
    const Speech = getRecognition();
    if (!Speech) return;
    const r = new Speech();
    r.lang = "en-IN";
    r.onresult = (e) => {
      const heard = e.results[0][0].transcript;
      setQuestion(heard);
      void ask(heard);
    };
    r.onerror = (e) => {
      if (e.error === "aborted") return;
      setError(
        e.error === "not-allowed"
          ? "Microphone access is blocked. Allow it in your browser, or type your question."
          : "I didn't catch that. Try again, or type your question.",
      );
    };
    r.onend = () => setListening(false);
    recognition.current = r;
    setError(null);
    setListening(true);
    r.start();
  }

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
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        aria-haspopup="dialog"
        className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-10 rounded-full bg-red-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
      >
        Ask the match
      </button>

      {/* stays mounted when closed, so the last answer is still there */}
      <dialog
        ref={dialog}
        onClose={() => recognition.current?.abort()}
        aria-labelledby="ask-title"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="m-0 mt-auto max-h-[85dvh] w-full max-w-none rounded-t-2xl bg-white p-0 text-slate-900 backdrop:bg-slate-900/60 sm:mr-6 sm:mb-6 sm:ml-auto sm:max-w-sm sm:rounded-2xl"
      >
        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between">
            <h2 id="ask-title" className="text-lg font-semibold">
              Ask the match
            </h2>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              aria-label="Close"
              className="h-9 w-9 rounded-full text-xl text-gray-600 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              ×
            </button>
          </div>

          <div aria-live="polite" className="mt-2 text-sm">
            {!result && !busy && !error && (
              <p className="text-gray-500">
                Pick a question or type your own about this game.
              </p>
            )}
            {listening && (
              <p className="text-red-700">Listening… ask your question.</p>
            )}
            {busy && <p className="text-gray-500">Checking the match data…</p>}
            {result && (
              <>
                <p className="text-gray-500">{result.question}</p>
                <p className="mt-1 font-medium">{result.answer}</p>
              </>
            )}
            {error && <p className="text-red-700">{error}</p>}
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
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
            {canListen && (
              <button
                type="button"
                onClick={toggleMic}
                disabled={busy}
                aria-pressed={listening}
                aria-label={listening ? "Stop listening" : "Ask by voice"}
                className={`rounded-lg border px-3 disabled:opacity-50 ${listening ? "border-red-600 bg-red-600 text-white" : "border-gray-300"}`}
              >
                <span aria-hidden="true">🎤</span>
              </button>
            )}
            <button
              type="submit"
              disabled={busy || !question.trim()}
              className="rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            >
              Ask
            </button>
          </form>
        </div>
      </dialog>
    </>
  );
}
