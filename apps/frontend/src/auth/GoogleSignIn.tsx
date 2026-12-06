import { useEffect, useRef, useState } from "react";
import { ApiError, request } from "../api/client";
import { Button } from "../components/ui/controls";
import { useAuthCopy } from "./authCopy";
import { redirectToGoogle } from "./oauthNavigation";
export function GoogleSignIn({ disabled = false }: { disabled?: boolean }) {
  const copy = useAuthCopy();
  const alive = useRef(true),
    lock = useRef(false),
    pending = useRef<AbortController | null>(null);
  const [available, setAvailable] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const [until, setUntil] = useState(0),
    [now, setNow] = useState(Date.now());
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    alive.current = true;
    const restored = (event: PageTransitionEvent) => {
      if (event.persisted) {
        lock.current = false;
        setBusy(false);
      }
    };
    window.addEventListener("pageshow", restored);
    const controller = new AbortController();
    void request<unknown>("auth/providers", { signal: controller.signal })
      .then((value) => {
        if (
          !controller.signal.aborted &&
          value &&
          typeof value === "object" &&
          "google" in value
        )
          setAvailable(value.google === true);
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener("pageshow", restored);
      alive.current = false;
      controller.abort();
      pending.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= until) setUntil(0);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [until]);
  async function start() {
    if (disabled || lock.current || seconds) return;
    lock.current = true;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError(false);
    try {
      const result = await request<{ url: unknown }>("auth/google/start", {
        method: "POST",
        body: {},
        signal: controller.signal,
      });
      if (controller.signal.aborted || !alive.current) return;
      if (typeof result.url !== "string")
        throw new Error("Invalid Google authorization response");
      redirectToGoogle(result.url);
    } catch (failure) {
      if (controller.signal.aborted || !alive.current) return;
      lock.current = false;
      if (failure instanceof ApiError && failure.status === 429) {
        const current = Date.now();
        setNow(current);
        setUntil(current + (failure.retryAfterSeconds ?? 60) * 1000);
      } else setError(true);
      setBusy(false);
    }
  }
  if (!available) return null;
  return (
    <div className="mt-6 grid gap-3">
      <Button
        variant="secondary"
        loading={busy}
        disabled={disabled || seconds > 0}
        onClick={() => void start()}
      >
        {copy.google}
      </Button>
      {error && (
        <p role="alert" className="text-red-300">
          {copy.oauthFailed}
        </p>
      )}
      {seconds > 0 && (
        <p role="status" className="text-zinc-300">
          {copy.rate.replace("{seconds}", String(seconds))}
        </p>
      )}
    </div>
  );
}
export type OAuthFailure =
  "cancelled" | "existing" | "expired" | "failed" | "unavailable";
export function readOAuthFailure(): OAuthFailure | null {
  const url = new URL(window.location.href),
    value = url.searchParams.get("oauth");
  if (!value) return null;

  return ["cancelled", "existing", "expired", "failed", "unavailable"].includes(
    value,
  )
    ? (value as OAuthFailure)
    : "failed";
}
