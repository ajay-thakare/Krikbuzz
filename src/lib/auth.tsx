"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, type AuthResult, type AuthUser } from "@/lib/api";

const KEY = "krikbuzz.auth";

type State = { token: string | null; user: AuthUser | null };
type Ctx = State & {
  ready: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => void;
};

const AuthContext = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({ token: null, user: null });
  const [ready, setReady] = useState(false);

  const persist = useCallback((s: State) => {
    setState(s);
    try {
      if (s.token) localStorage.setItem(KEY, JSON.stringify(s));
      else localStorage.removeItem(KEY);
    } catch {
      /* storage unavailable: the session just won't survive a reload */
    }
  }, []);

  useEffect(() => {
    let saved: State | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) saved = JSON.parse(raw);
    } catch {
      saved = null;
    }
    if (!saved?.token || !saved.user) {
      setReady(true);
      return;
    }
    setState(saved);
    // drop a token the server no longer accepts
    api
      .me(saved.token)
      .then((r) => setState({ token: saved!.token, user: r.user }))
      .catch((e) => {
        if (e?.status === 401) persist({ token: null, user: null });
      })
      .finally(() => setReady(true));
  }, [persist]);

  const accept = useCallback(
    (r: AuthResult) => persist({ token: r.token, user: r.user }),
    [persist],
  );

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      ready,
      login: async (email, password) =>
        accept(await api.login({ email, password })),
      signup: async (name, email, password) =>
        accept(await api.signup({ name, email, password })),
      logout: () => persist({ token: null, user: null }),
    }),
    [state, ready, accept, persist],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): Ctx {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
