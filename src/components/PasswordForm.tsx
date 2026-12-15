"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import Logo from "@/components/Logo";
import PasswordField from "@/components/PasswordField";
import ThemeToggle from "@/components/ThemeToggle";
import { useT } from "@/lib/i18n";
import { isStrong, passwordRules } from "@/lib/password";
import { hasConfig, supabase } from "@/lib/supabase";

export default function PasswordForm() {
  const { t } = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!hasConfig) return router.replace("/login");
    (async () => {
      const { data } = await supabase().auth.getSession();
      if (!data.session) router.replace("/login");
      else setEmail(data.session.user.email ?? "");
    })();
  }, [router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const current = String(f.get("current"));
    const again = String(f.get("again"));
    setErr("");
    if (!isStrong(next)) return setErr(t("pwRuleLen"));
    if (next !== again) return setErr(t("pwMismatch"));
    if (next === current) return setErr(t("pwSame"));
    setBusy(true);
    const re = await supabase().auth.signInWithPassword({ email, password: current });
    if (re.error) {
      setBusy(false);
      return setErr(t("pwWrongCurrent"));
    }
    const { error } = await supabase().auth.updateUser({ password: next });
    setBusy(false);
    if (error) return setErr(t("errGeneric"));
    setDone(true);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-96 flex-col justify-center gap-6 p-4">
      <div className="absolute right-4 top-4 flex items-center gap-2">
        <LangSwitch />
        <ThemeToggle />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={64} />
        <h1 className="text-2xl font-bold text-primary">{t("changePassword")}</h1>
      </div>
      {done ? (
        <div className="card flex flex-col gap-4">
          <p role="status" className="font-semibold text-on-success rounded-md bg-success-bg p-3">{t("pwChanged")}</p>
          <Link href="/" className="btn btn-primary">{t("back")}</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="card flex flex-col gap-4">
          <PasswordField id="current" label={t("currentPassword")} autoComplete="current-password" />
          <PasswordField id="next" label={t("newPassword")} autoComplete="new-password" onChange={setNext} />
          <ul className="flex flex-col gap-1 text-[13px]">
            {(Object.keys(passwordRules) as (keyof typeof passwordRules)[]).map((k) => {
              const ok = passwordRules[k](next);
              return (
                <li key={k} className={ok ? "text-on-success" : "text-muted"}>
                  <span aria-hidden="true">{ok ? "✓" : "○"}</span> {t(k)}
                </li>
              );
            })}
          </ul>
          <PasswordField id="again" label={t("confirmPassword")} autoComplete="new-password" />
          {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
          <div className="flex gap-2">
            <Link href="/" className="btn btn-ghost">{t("cancel")}</Link>
            <button className="btn btn-primary flex-1" disabled={busy || !isStrong(next)}>
              {busy ? t("saving") : t("savePassword")}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
