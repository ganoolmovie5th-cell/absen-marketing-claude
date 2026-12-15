"use client";
import Logo from "@/components/Logo";
import PasswordField from "@/components/PasswordField";
import ThemeToggle from "@/components/ThemeToggle";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import { useT } from "@/lib/i18n";
import { hasConfig, supabase } from "@/lib/supabase";

export default function LoginForm() {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  // Already signed in: skip the form.
  useEffect(() => {
    if (!hasConfig) return;
    (async () => {
      const { data } = await supabase().auth.getSession();
      if (data.session) router.replace("/");
    })();
  }, [router]);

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
      setErr(/banned/i.test(error.message) ? t("accountInactive") : t("loginFailed"));
      setBusy(false);
    } else router.replace("/");
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-96 flex-col justify-center gap-6 p-4">
      <div className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] flex items-center gap-2">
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
        <PasswordField id="password" label={t("password")} autoComplete="current-password" />
        {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t("loggingIn") : t("login")}
        </button>
      </form>
    </main>
  );
}
