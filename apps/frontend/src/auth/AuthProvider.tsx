import { useEmployeePresence } from "./useEmployeePresence";
import { demoMode } from "../api/client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import { authenticate, endSession, fetchSession } from "../api/auth";
import type { AuthSession } from "../api/auth";
import { ApiError } from "../api/client";
interface AuthState {
  user: AuthSession | null;
  status: "loading" | "guest" | "authenticated" | "error";
  error: unknown;
}
interface AuthValue extends AuthState {
  busy: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}
const Context = createContext<AuthValue | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    status: "loading",
    error: null,
  });
  useEmployeePresence(demoMode() ? undefined : state.user?.staff?.employeeId);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const version = useRef(0);
  const mounted = useRef(true);
  const user = useRef<AuthSession | null>(null);
  const apply = useCallback((next: AuthState) => {
    if (mounted.current) {
      user.current = next.user;
      setState(next);
    }
  }, []);
  const refresh = useCallback(async () => {
    if (lock.current) return;
    const current = ++version.current;
    if (!user.current) apply({ user: null, status: "loading", error: null });
    try {
      const next = await fetchSession();
      if (current === version.current)
        apply({ user: next, status: "authenticated", error: null });
    } catch (error) {
      if (current !== version.current) return;
      apply(
        error instanceof ApiError && error.status === 401
          ? { user: null, status: "guest", error: null }
          : { user: null, status: "error", error },
      );
    }
  }, [apply]);
  useEffect(() => {
    mounted.current = true;
    void refresh();
    const focus = () => {
      if (user.current && !lock.current) void refresh();
    };
    window.addEventListener("focus", focus);
    return () => {
      mounted.current = false;
      version.current++;
      window.removeEventListener("focus", focus);
    };
  }, [refresh]);
  async function enter(
    mode: "login" | "register",
    email: string,
    password: string,
  ) {
    if (lock.current) throw new Error("Authentication request in progress");
    lock.current = true;
    setBusy(true);
    const current = ++version.current;
    try {
      const next = await authenticate(mode, email, password);
      if (current === version.current)
        apply({ user: next, status: "authenticated", error: null });
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  async function logout() {
    if (lock.current) throw new Error("Authentication request in progress");
    lock.current = true;
    setBusy(true);
    const current = ++version.current;
    try {
      await endSession();
      if (current === version.current)
        apply({ user: null, status: "guest", error: null });
    } catch (error) {
      if (current === version.current && mounted.current)
        setState((previous) => ({ ...previous, error }));
      throw error;
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  return (
    <Context.Provider
      value={{
        ...state,
        busy,
        refresh,
        login: (email, password) => enter("login", email, password),
        register: (email, password) => enter("register", email, password),
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error("AuthProvider is required");
  return auth;
}
export function useOptionalAuth() {
  return useContext(Context);
}
