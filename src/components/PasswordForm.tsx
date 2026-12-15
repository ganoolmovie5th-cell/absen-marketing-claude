"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import Logo from "@/components/Logo";
import PasswordRules from "@/components/PasswordRules";
import PasswordField from "@/components/PasswordField";
import ThemeToggle from "@/components/ThemeToggle";
import { useT } from "@/lib/i18n";
import { isStrong } from "@/lib/password";
import { hasConfig, supabase } from "@/lib/supabase";

export default function PasswordForm() {
  const { t } = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [next, setNext] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forced, setForced] = useState(false);

  useEffect(() => {
    if (!hasConfig) return router.replace("/login");
    (async () => {
      const { data } = await supabase().auth.getSession();
      if (!data.session) router.replace("/login");
      else {
        setEmail(data.session.user.email ?? "");
        setForced(new URLSearchParams(window.location.search).has("force"));
      }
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
    if (error) {
      setBusy(false);
      return setErr(t("errGeneric"));
    }
    await supabase().rpc("clear_must_change_password");
    if (forced) return router.replace("/");
    setDone(true);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-96 flex-col justify-center gap-6 p-4">
      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center gap-2">
        <LangSwitch />
        <ThemeToggle />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={64} />
        <h1 className="text-2xl font-bold text-primary">{t("changePassword")}</h1>
        {forced && !done && <p role="status" className="rounded-md bg-warning-bg p-3 text-[13px] font-semibold text-on-warning">{t("forcePw")}</p>}
      </div>
      {done ? (
        <div className="card flex flex-col gap-4">
          <p role="status" className="font-semibold text-on-success rounded-md bg-success-bg p-3">{t("pwChanged")}</p>
          <Link href="/" className="btn btn-primary">{t("home")}</Link>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="card flex flex-col gap-4">
          <PasswordField id="current" label={t("currentPassword")} autoComplete="current-password" />
          <PasswordField id="next" label={t("newPassword")} autoComplete="new-password" onChange={setNext} />
          <PasswordRules value={next} />
          <PasswordField id="again" label={t("confirmPassword")} autoComplete="new-password" />
          {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
          <div className="flex gap-2">
            {!forced && <Link href="/" className="btn btn-ghost">{t("cancel")}</Link>}
            <button className="btn btn-primary flex-1" disabled={busy || !isStrong(next)}>
              {busy ? t("saving") : t("savePassword")}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
