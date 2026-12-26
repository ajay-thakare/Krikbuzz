"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useAuth } from "@/lib/auth";
import AuthPanel from "@/components/AuthPanel";

export default function AppHeader() {
  const { user, ready, logout, loginOpen, openLogin, closeLogin } = useAuth();
  const dialog = useRef<HTMLDialogElement>(null);

  // showModal gives focus trapping, Esc to close and focus return for free
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (loginOpen && !user && !el.open) el.showModal();
    if ((!loginOpen || user) && el.open) el.close();
  }, [loginOpen, user]);

  return (
    <header className="sticky top-0 z-20 bg-slate-900 pt-[env(safe-area-inset-top)] text-white">
      <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between gap-3 px-4">
        <Link
          href="/"
          className="shrink-0 text-lg font-bold focus-visible:outline-2 focus-visible:outline-white"
        >
          Krikbuzz <span className="text-red-400">Live</span>
        </Link>

        {ready && !user && (
          <button
            type="button"
            onClick={openLogin}
            aria-haspopup="dialog"
            className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Log in
          </button>
        )}
        {ready && user && (
          <div className="flex min-w-0 items-center gap-3 text-sm">
            <span className="truncate">{user.name}</span>
            <button
              type="button"
              onClick={logout}
              className="shrink-0 rounded-full border border-slate-600 px-3 py-1.5 focus-visible:outline-2 focus-visible:outline-white"
            >
              Log out
            </button>
          </div>
        )}
      </div>

      {/* bottom sheet on phones, centred box on larger screens */}
      <dialog
        ref={dialog}
        aria-labelledby="auth-title"
        onClose={closeLogin}
        onClick={(e) => e.target === e.currentTarget && closeLogin()}
        className="m-0 mt-auto max-h-[90dvh] w-full max-w-none rounded-t-2xl bg-white p-0 text-slate-900 backdrop:bg-slate-900/60 sm:m-auto sm:max-w-sm sm:rounded-2xl"
      >
        {loginOpen && !user && (
          <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <div className="mb-2 flex items-center justify-between">
              <h2 id="auth-title" className="text-lg font-semibold">
                Your account
              </h2>
              <button
                type="button"
                onClick={closeLogin}
                aria-label="Close"
                className="h-9 w-9 rounded-full text-xl text-gray-600 focus-visible:outline-2 focus-visible:outline-blue-600"
              >
                ×
              </button>
            </div>
            <AuthPanel />
          </div>
        )}
      </dialog>
    </header>
  );
}
