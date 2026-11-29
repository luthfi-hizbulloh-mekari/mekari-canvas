"use client";

import { useState, type FormEvent } from "react";
import { useCountdownSeconds } from "@/app/sign-in/countdown";
import { authClient } from "@/lib/auth-client";
import { mekariAddress } from "@/lib/mekari-email";
import { safeReturnPath } from "@/lib/sign-in-return";

const CODE_LENGTH = 6;
const RESEND_LOCK_MS = 60_000;

type Step = { step: "address" } | { step: "code"; email: string; sentAt: number };

type AuthError = { code?: string; message?: string; status: number };

function errorMessage(error: AuthError): string {
  if (error.status === 429) return "Too many requests. Wait a minute and try again.";
  switch (error.code) {
    case "INVALID_OTP":
      return "That code is wrong. Check the email and try again.";
    case "OTP_EXPIRED":
    case "TOO_MANY_ATTEMPTS":
      return "That code can no longer be used. Send a new one.";
  }
  return error.message || "Something went wrong. Try again.";
}

function returnPath(): string {
  // Not useSearchParams: it would need a Suspense boundary for static prerender.
  return safeReturnPath(new URLSearchParams(window.location.search).get("callbackURL"));
}

/**
 * The digits of a typed or pasted code, at most CODE_LENGTH of them. The input has no
 * maxLength: the browser would cut a paste like " 482913" before the space is stripped.
 */
export function codeDigits(value: string): string {
  return value.replace(/\D/g, "").slice(0, CODE_LENGTH);
}

export default function EmailCodeForm({ googleEnabled }: { googleEnabled: boolean }) {
  const [state, setState] = useState<Step>({ step: "address" });
  const [localPart, setLocalPart] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const resendInSeconds = useCountdownSeconds(
    state.step === "code" ? state.sentAt + RESEND_LOCK_MS : null,
    RESEND_LOCK_MS / 1000,
  );

  const sendCode = async (email: string) => {
    setBusy(true);
    setError("");
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email,
      type: "sign-in",
    });
    setBusy(false);
    if (sendError) {
      setError(errorMessage(sendError));
      return;
    }
    setCode("");
    setState({ step: "code", email, sentAt: Date.now() });
  };

  const submitAddress = (event: FormEvent) => {
    event.preventDefault();
    const email = mekariAddress(localPart);
    if (!email) {
      setError("Enter the part of your Mekari email before the @.");
      return;
    }
    void sendCode(email);
  };

  const submitCode = async (event: FormEvent) => {
    event.preventDefault();
    if (state.step !== "code") return;
    setBusy(true);
    setError("");
    const { error: signInError } = await authClient.signIn.emailOtp({
      email: state.email,
      otp: code,
    });
    if (signInError) {
      setError(errorMessage(signInError));
      setBusy(false);
      return;
    }
    // Full navigation, so the middleware sees the new session cookie.
    window.location.assign(returnPath());
  };

  const changeAddress = () => {
    setState({ step: "address" });
    setCode("");
    setError("");
  };

  const signInWithGoogle = async () => {
    setBusy(true);
    setError("");
    const { error: signInError } = await authClient.signIn.social({
      provider: "google",
      callbackURL: returnPath(),
    });
    if (signInError) {
      setError(signInError.message || "Sign-in failed");
      setBusy(false);
    }
  };

  return (
    <div className="sign-in-form">
      {state.step === "address" ? (
        <form className="sign-in-fields" onSubmit={submitAddress}>
          <label className="sign-in-address">
            <input
              aria-label="Mekari email, before the @"
              autoComplete="username"
              autoFocus
              disabled={busy}
              onChange={(event) => setLocalPart(event.target.value)}
              placeholder="name"
              spellCheck={false}
              value={localPart}
            />
            <span className="sign-in-suffix">@mekari.com</span>
          </label>
          <button className="sign-in-button" disabled={busy || !localPart.trim()} type="submit">
            {busy ? "sending…" : "Send code"}
          </button>
        </form>
      ) : (
        <form className="sign-in-fields" onSubmit={submitCode}>
          <p className="sign-in-note">
            A code was requested for <strong>{state.email}</strong>. It expires in 5 minutes.
            Nothing in your inbox after a minute? Send again.
          </p>
          <input
            aria-label="Email code"
            autoComplete="one-time-code"
            autoFocus
            className="sign-in-code"
            disabled={busy}
            inputMode="numeric"
            onChange={(event) => setCode(codeDigits(event.target.value))}
            placeholder={"0".repeat(CODE_LENGTH)}
            value={code}
          />
          <button
            className="sign-in-button"
            disabled={busy || code.length !== CODE_LENGTH}
            type="submit"
          >
            {busy ? "signing in…" : "Sign in"}
          </button>
          <div className="sign-in-links">
            <button
              className="sign-in-link"
              disabled={busy || resendInSeconds > 0}
              onClick={() => void sendCode(state.email)}
              type="button"
            >
              {resendInSeconds > 0 ? `send again in ${resendInSeconds}s` : "send again"}
            </button>
            <button
              className="sign-in-link"
              disabled={busy}
              onClick={changeAddress}
              type="button"
            >
              use a different address
            </button>
          </div>
        </form>
      )}
      {googleEnabled && (
        <button className="sign-in-button" disabled={busy} onClick={signInWithGoogle} type="button">
          Continue with Google
        </button>
      )}
      {error && <div className="error">{error}</div>}
    </div>
  );
}
