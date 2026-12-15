"use client";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/ThemeToggle";
import { useRouter } from "next/navigation";
import { useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import { useT } from "@/lib/i18n";
import { hasConfig, supabase } from "@/lib/supabase";

export default function LoginForm() {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!hasConfig) return setErr(t("configMissing"));
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setErr("");
    const { error } = await supabase().auth.signInWithPassword({
      email: String(f.get("email")),
      password: String(f.get("password")),
    });
    if (error) {
      setErr(t("loginFailed"));
      setBusy(false);
    } else router.replace("/");
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-96 flex-col justify-center gap-6 p-4">
      <div className="flex items-center justify-end gap-2">
        <LangSwitch />
        <ThemeToggle />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={82} priority />
        <h1 className="text-2xl font-bold text-primary">{t("appName")}</h1>
      </div>
      <form onSubmit={onSubmit} className="card flex flex-col gap-4">
        <div>
          <label htmlFor="email" className="label">{t("email")}</label>
          <input id="email" name="email" type="email" autoComplete="username" required className="input" />
        </div>
        <div>
          <label htmlFor="password" className="label">{t("password")}</label>
          <div className="relative">
            <input id="password" name="password" type={show ? "text" : "password"} autoComplete="current-password" required className="input pr-12" />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? t("hidePassword") : t("showPassword")}
              aria-pressed={show}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-md text-muted hover:text-on-surface"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
                <circle cx="12" cy="12" r="3" />
                {show && <path d="M4 4l16 16" />}
              </svg>
            </button>
          </div>
        </div>
        {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t("loggingIn") : t("login")}
        </button>
      </form>
    </main>
  );
}
