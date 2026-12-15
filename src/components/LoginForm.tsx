"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";
import LangSwitch from "@/components/LangSwitch";
import { useT } from "@/lib/i18n";
import { hasConfig, supabase } from "@/lib/supabase";

export default function LoginForm() {
  const { t } = useT();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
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
      <div className="flex justify-end">
        <LangSwitch />
      </div>
      <div className="flex flex-col items-center gap-3 text-center">
        <Image src="/logo.png" alt="Artience Toyo Ink" width={72} height={82} priority />
        <h1 className="text-2xl font-bold text-primary">{t("appName")}</h1>
      </div>
      <form onSubmit={onSubmit} className="card flex flex-col gap-4">
        <div>
          <label htmlFor="email" className="label">{t("email")}</label>
          <input id="email" name="email" type="email" autoComplete="username" required className="input" />
        </div>
        <div>
          <label htmlFor="password" className="label">{t("password")}</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required className="input" />
        </div>
        {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? t("loggingIn") : t("login")}
        </button>
      </form>
    </main>
  );
}
