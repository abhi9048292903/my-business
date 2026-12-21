"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, forgetShop, type Business } from "@/lib/client/types";

type Step = "mobile" | "code";

export function LoginScreen() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("mobile");
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  // Already logged in? Skip this screen.
  useEffect(() => {
    api("/api/auth/me")
      .then(() => router.replace("/"))
      .catch(() => {});
  }, [router]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  async function sendCode(event?: React.FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await api<{ resendInSeconds: number; devCode?: string }>("/api/auth/otp", {
        method: "POST",
        body: JSON.stringify({ mobile }),
      });
      setStep("code");
      setCode("");
      setDevCode(data.devCode || "");
      setResendIn(data.resendInSeconds);
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send code");
    } finally {
      setBusy(false);
    }
  }

  async function verify(value = code) {
    if (value.length !== 6 || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<{ businesses: Business[] }>("/api/auth/verify", {
        method: "POST",
        body: JSON.stringify({ mobile, code: value }),
      });
      forgetShop();
      router.replace(data.businesses.length ? "/" : "/setup");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify");
      setCode("");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <p className="text-xs font-bold uppercase tracking-[0.18em] muted">Hisaab</p>
      <h1 className="font-display mt-2 text-5xl leading-none">
        {step === "mobile" ? "Bill in seconds." : "Enter the code."}
      </h1>
      <p className="mt-3 text-lg muted">
        {step === "mobile"
          ? "For shops, services and freelancers. Log in or sign up with your mobile number."
          : `We sent a 6-digit code to +91 ${mobile}.`}
      </p>

      {step === "mobile" ? (
        <form onSubmit={sendCode} className="surface mt-8 grid gap-4 p-4">
          <label className="grid gap-1 text-sm font-semibold">
            Mobile number
            {/* One bordered box: fixed +91 prefix, number typed after it. */}
            <div className="field flex items-center gap-2 p-0 pl-4 focus-within:outline focus-within:outline-3 focus-within:outline-[var(--accent)]">
              <span className="shrink-0 font-bold" aria-hidden>+91</span>
              <span className="h-6 w-px shrink-0 bg-[var(--line)]" aria-hidden />
              <input
                aria-label="Mobile number without +91"
                className="min-w-0 flex-1 self-stretch bg-transparent pr-4 text-lg tracking-wide outline-none"
                required
                autoFocus
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={10}
                value={mobile}
                onChange={(event) => setMobile(event.target.value.replace(/\D/g, "").slice(0, 10))}
                placeholder="98XXXXXXXX"
              />
            </div>
          </label>
          {error ? <p className="text-sm font-semibold text-[var(--danger)]">{error}</p> : null}
          <button className="btn btn-primary" disabled={busy || mobile.length !== 10} type="submit">
            {busy ? "Sending…" : "Get code"}
          </button>
          <p className="text-xs muted">One number can run several businesses: add them after you log in.</p>
        </form>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            verify();
          }}
          className="surface mt-8 grid gap-4 p-4"
        >
          <label className="grid gap-1 text-sm font-semibold">
            6-digit code
            <input
              ref={codeRef}
              className="field text-center text-2xl tracking-[0.5em]"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(event) => {
                const next = event.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(next);
                if (next.length === 6) verify(next);
              }}
              placeholder="••••••"
            />
          </label>
          {devCode ? (
            <p className="rounded-xl border border-dashed border-[var(--line)] p-2 text-xs muted">
              Demo mode: your code is <span className="font-bold tabular-nums">{devCode}</span>. In the real app it arrives by SMS.
            </p>
          ) : null}
          {error ? <p className="text-sm font-semibold text-[var(--danger)]">{error}</p> : null}
          <button className="btn btn-primary" disabled={busy || code.length !== 6} type="submit">
            {busy ? "Checking…" : "Verify and continue"}
          </button>
          <div className="flex items-center justify-between text-sm">
            <button
              type="button"
              className="font-semibold underline"
              onClick={() => {
                setStep("mobile");
                setError("");
              }}
            >
              Change number
            </button>
            <button type="button" className="font-semibold underline disabled:no-underline disabled:opacity-50" disabled={resendIn > 0 || busy} onClick={() => sendCode()}>
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
