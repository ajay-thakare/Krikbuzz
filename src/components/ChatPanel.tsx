"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiClientError, type ChatMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";

export default function ChatPanel({
  matchId,
  messages,
  loadError,
  onSent,
}: {
  matchId: string;
  messages: ChatMessage[] | null;
  loadError: boolean;
  onSent: (m: ChatMessage[]) => void;
}) {
  const { user, token, logout, openLogin } = useAuth();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);

  // follow new messages, unless the reader has scrolled up to read older ones
  useEffect(() => {
    const el = list.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!token || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const { message } = await api.sendChat(matchId, token, text);
      atBottom.current = true; // always show your own message
      onSent([message]);
      setText("");
    } catch (err) {
      // the typed text stays in the box so it can be sent again
      if (!(err instanceof ApiClientError)) {
        setError("Network problem. Please try again.");
      } else if (err.status === 401) {
        logout();
      } else if (err.status === 429) {
        const ms = (err.details as { retryAfterMs?: number })?.retryAfterMs;
        setError(
          `You're sending too fast. Try again in ${Math.ceil((ms ?? 10_000) / 1000)} s.`,
        );
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Fan chat"
      className="mt-5 rounded-2xl border border-gray-200 bg-white p-4"
    >
      <h2 className="text-lg font-semibold">Fan chat</h2>

      <div
        ref={list}
        role="log"
        aria-label="Chat messages"
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          atBottom.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="mt-2 h-64 overflow-y-auto text-sm focus-visible:outline-2 focus-visible:outline-blue-600"
      >
        {!messages && !loadError && <p className="text-gray-500">Loading…</p>}
        {!messages && loadError && (
          <p role="alert" className="text-red-700">
            Couldn&apos;t load the chat. New messages will still appear here.
          </p>
        )}
        {messages?.length === 0 && (
          <p className="text-gray-500">No messages yet. Say something.</p>
        )}
        <ul className="space-y-1.5">
          {messages?.map((m) => (
            <li key={m.id} className="wrap-break-word">
              <span
                className={`font-semibold ${m.userId === user?.id ? "text-blue-700" : ""}`}
              >
                {m.userId === user?.id ? "You" : m.name}
              </span>{" "}
              {m.text}
            </li>
          ))}
        </ul>
      </div>

      {user ? (
        <form onSubmit={send} className="mt-3 flex gap-2">
          <input
            aria-label="Message"
            placeholder="Message"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-blue-600"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            Send
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={openLogin}
          className="mt-3 w-full rounded-lg border border-gray-300 py-2.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-blue-600"
        >
          Log in to chat
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
