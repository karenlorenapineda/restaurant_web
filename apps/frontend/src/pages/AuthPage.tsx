import { OwnProfile } from "../features/employee-panel/OwnProfile";
import { GoogleSignIn, readOAuthFailure } from "../auth/GoogleSignIn";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, MouseEvent } from "react";
import { useAuth } from "../auth/AuthProvider";
import { useAuthCopy } from "../auth/authCopy";
import { ApiError, demoMode } from "../api/client";
import { Button, Input } from "../components/ui/controls";
import { Field } from "../features/employee-panel/shared";
import { navigateTo } from "../navigation";
import type { NavigationHandlers } from "../navigation";
export function AuthPage({
  mode,
  navigate,
}: { mode: "login" | "register" | "account" } & Pick<
  NavigationHandlers,
  "navigate"
>) {
  const auth = useAuth();
  const copy = useAuthCopy();
  const registering = mode === "register";
  const [oauthFailure] = useState(readOAuthFailure);
  useEffect(() => {
    if (!oauthFailure) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("oauth");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  }, [oauthFailure]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const [errors, setErrors] = useState<{
    email?: boolean;
    password?: boolean;
    confirm?: boolean;
  }>({});
  const [failure, setFailure] = useState<
    | "credentials"
    | "duplicate"
    | "invalid"
    | "network"
    | "session"
    | "rate"
    | "logoutError"
    | null
  >(null);
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const retrySeconds = Math.max(0, Math.ceil((blockedUntil - now) / 1000));
  useEffect(() => {
    if (!blockedUntil) return;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current >= blockedUntil) {
        setBlockedUntil(0);
        setFailure((previous) => (previous === "rate" ? null : previous));
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [blockedUntil]);
  const heading = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);
  const pageVersion = useRef(0);
  const submitted = useRef(false);
  const title = auth.user
    ? copy.accountTitle
    : registering
      ? copy.registerTitle
      : copy.loginTitle;
  useEffect(() => {
    alive.current = true;
    pageVersion.current++;
    heading.current?.focus();
    setVisible(false);
    setPassword("");
    setConfirm("");
    setErrors({});
    setFailure(null);
    return () => {
      alive.current = false;
      pageVersion.current++;
    };
  }, [mode]);
  useEffect(() => {
    setPassword("");
    setConfirm("");
    if (!auth.user) {
      setEmail("");
      setVisible(false);
    }
  }, [auth.user?.id]);
  useEffect(() => {
    document.title = `${title} · Picasso`;
    return () => {
      document.title = "Picasso";
    };
  }, [title]);
  function link(path: string, event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    )
      navigate(path, event);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (submitted.current || auth.busy || retrySeconds > 0) return;
    const clean = email.trim();
    const next = {
      email: clean.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean),
      password:
        password.length > 128 || password.length < (registering ? 12 : 1),
      confirm: registering && password !== confirm,
    };
    setErrors(next);
    setFailure(null);
    if (Object.values(next).some(Boolean)) return;
    submitted.current = true;
    const current = pageVersion.current;
    try {
      await (registering ? auth.register : auth.login)(clean, password);
      if (alive.current && current === pageVersion.current)
        navigateTo("/cuenta", true);
    } catch (error) {
      if (!alive.current || current !== pageVersion.current) return;
      if (error instanceof ApiError && error.status === 429) {
        const current = Date.now();
        setNow(current);
        setBlockedUntil(current + (error.retryAfterSeconds ?? 60) * 1000);
      }
      setFailure(
        error instanceof ApiError
          ? error.status === 401
            ? "credentials"
            : error.status === 409
              ? "duplicate"
              : error.status === 400
                ? "invalid"
                : error.status === 428
                  ? "session"
                  : error.status === 429
                    ? "rate"
                    : "network"
          : "network",
      );
    } finally {
      submitted.current = false;
      if (alive.current && current === pageVersion.current) {
        setPassword("");
        setConfirm("");
      }
    }
  }
  async function logout() {
    if (submitted.current || auth.busy) return;
    submitted.current = true;
    setFailure(null);
    try {
      await auth.logout();
      if (alive.current) navigateTo("/entrar", true);
    } catch {
      if (alive.current) setFailure("logoutError");
    } finally {
      submitted.current = false;
    }
  }
  return (
    <section className="px-5 pb-20 pt-28 sm:pt-36" aria-labelledby="auth-title">
      <div className="mx-auto max-w-xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#e8b45f]">
          Picasso
        </p>
        <h1
          ref={heading}
          tabIndex={-1}
          id="auth-title"
          className="mt-4 font-display text-4xl font-bold sm:text-5xl"
        >
          {title}
        </h1>
        <p className="mt-4 leading-7 text-zinc-300">{copy.intro}</p>
        {oauthFailure && !auth.user && (
          <p
            role="alert"
            className="mt-5 rounded-sm border border-red-400/40 p-4 text-red-300"
          >
            {oauthFailure === "existing"
              ? copy.oauthExisting
              : oauthFailure === "cancelled"
                ? copy.oauthCancelled
                : oauthFailure === "expired"
                  ? copy.oauthExpired
                  : oauthFailure === "unavailable"
                    ? copy.oauthUnavailable
                    : copy.oauthFailed}
          </p>
        )}
        {auth.status === "loading" ? (
          <p className="mt-8" role="status">
            {copy.loading}
          </p>
        ) : (
          <>
            {auth.user ? (
              <div className="mt-8 grid gap-5 rounded-sm border border-white/15 bg-[#333333] p-6">
                <p role="status" className="font-semibold text-[#e8b45f]">
                  {copy.active}
                </p>
                {auth.user.staff ? (
                  <>
                    <OwnProfile onSaved={auth.refresh} />
                    <a
                      className="ui-button ui-button--primary"
                      href="/empleados"
                      onClick={(e) => link("/empleados", e)}
                    >
                      {copy.staffPanel}
                    </a>
                  </>
                ) : (
                  <>
                    <p className="break-words text-lg">{auth.user.email}</p>
                    <p className="leading-7 text-zinc-300">{copy.customer}</p>
                  </>
                )}
              </div>
            ) : (
              <form
                noValidate
                className="mt-8 grid gap-5 rounded-sm border border-white/15 bg-[#333333] p-6"
                onSubmit={submit}
              >
                <Field label={copy.email}>
                  <Input
                    type="email"
                    name="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                    disabled={auth.busy}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    invalid={errors.email}
                    aria-describedby={
                      errors.email ? "auth-email-error" : undefined
                    }
                  />
                </Field>
                {errors.email && (
                  <p
                    id="auth-email-error"
                    role="alert"
                    className="text-sm text-red-300"
                  >
                    {copy.emailError}
                  </p>
                )}
                <Field label={copy.password}>
                  <Input
                    type={visible ? "text" : "password"}
                    name="password"
                    autoComplete={
                      registering ? "new-password" : "current-password"
                    }
                    minLength={registering ? 12 : 1}
                    maxLength={128}
                    required
                    disabled={auth.busy}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    invalid={errors.password}
                    aria-describedby={
                      errors.password
                        ? "auth-password-error"
                        : registering
                          ? "auth-password-hint"
                          : undefined
                    }
                  />
                </Field>
                {registering && (
                  <p
                    id="auth-password-hint"
                    className="text-sm leading-6 text-zinc-300"
                  >
                    {copy.passwordHint}
                  </p>
                )}
                {errors.password && (
                  <p
                    id="auth-password-error"
                    role="alert"
                    className="text-sm text-red-300"
                  >
                    {registering ? copy.passwordError : copy.credentials}
                  </p>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  aria-pressed={visible}
                  onClick={() => setVisible((value) => !value)}
                  disabled={auth.busy}
                >
                  {visible ? copy.hidePassword : copy.showPassword}
                </Button>
                {registering && (
                  <>
                    <Field label={copy.confirmPassword}>
                      <Input
                        type={visible ? "text" : "password"}
                        name="confirmPassword"
                        autoComplete="new-password"
                        maxLength={128}
                        required
                        disabled={auth.busy}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        invalid={errors.confirm}
                        aria-describedby={
                          errors.confirm ? "auth-confirm-error" : undefined
                        }
                      />
                    </Field>
                    {errors.confirm && (
                      <p
                        id="auth-confirm-error"
                        role="alert"
                        className="text-sm text-red-300"
                      >
                        {copy.confirmError}
                      </p>
                    )}
                  </>
                )}
                <Button
                  type="submit"
                  loading={auth.busy}
                  disabled={retrySeconds > 0}
                >
                  {auth.busy
                    ? copy.busy
                    : registering
                      ? copy.submitRegister
                      : copy.submitLogin}
                </Button>
                <p className="text-sm leading-6 text-zinc-300">
                  {registering ? copy.haveAccount : copy.needAccount}{" "}
                  <a
                    href={registering ? "/entrar" : "/registro"}
                    onClick={(e) =>
                      link(registering ? "/entrar" : "/registro", e)
                    }
                    className="font-semibold text-[#e8b45f] underline underline-offset-4"
                  >
                    {registering ? copy.login : copy.register}
                  </a>
                </p>
                {registering && (
                  <p className="text-sm leading-6 text-zinc-300">
                    {copy.legalIntro}{" "}
                    <a
                      href="/privacidad"
                      onClick={(e) => link("/privacidad", e)}
                      className="text-[#e8b45f] underline"
                    >
                      {copy.privacy}
                    </a>{" "}
                    ·{" "}
                    <a
                      href="/terminos"
                      onClick={(e) => link("/terminos", e)}
                      className="text-[#e8b45f] underline"
                    >
                      {copy.terms}
                    </a>
                  </p>
                )}
              </form>
            )}
            {!auth.user && (
              <GoogleSignIn disabled={auth.busy || retrySeconds > 0} />
            )}
            {(retrySeconds > 0 ||
              failure ||
              (auth.status === "error" && !auth.user)) && (
              <div className="mt-5 rounded-sm border border-red-400/40 bg-red-950/20 p-4">
                <p role="alert">
                  {retrySeconds > 0
                    ? copy.rate.replace("{seconds}", String(retrySeconds))
                    : failure
                      ? copy[failure]
                      : copy.network}
                </p>
                {auth.status === "error" && (
                  <Button
                    className="mt-4"
                    variant="secondary"
                    onClick={() => void auth.refresh()}
                    disabled={auth.busy}
                  >
                    {copy.retry}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
        <p className="mt-6 text-sm leading-6 text-zinc-400">{copy.notice}</p>
        {demoMode() && (
          <p className="mt-3 text-sm leading-6 text-zinc-400">{copy.demo}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <a
            className="inline-flex font-semibold text-[#e8b45f] underline underline-offset-4"
            href="/menu"
            onClick={(e) => link("/menu", e)}
          >
            {copy.back}
          </a>
          {auth.user && auth.status !== "loading" && (
            <Button
              variant="danger"
              className="ml-auto"
              loading={auth.busy}
              onClick={() => void logout()}
            >
              {copy.logout}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
