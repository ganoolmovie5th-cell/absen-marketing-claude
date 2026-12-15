"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import BackLink from "@/components/BackLink";
import { Select } from "@/components/FilterBar";
import LangSwitch from "@/components/LangSwitch";
import PasswordField from "@/components/PasswordField";
import PasswordRules from "@/components/PasswordRules";
import ThemeToggle from "@/components/ThemeToggle";
import { useT } from "@/lib/i18n";
import { isStrong } from "@/lib/password";
import { hasConfig, supabase, type Role } from "@/lib/supabase";

type U = { id: string; email: string; name: string; role: Role; banned: boolean; self: boolean };

export default function AdminPanel() {
  const { t } = useT();
  const router = useRouter();
  const [users, setUsers] = useState<U[] | null>(null);
  const [off, setOff] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [defaultPw, setDefaultPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [role, setRole] = useState<Role>("spv");
  const [busy, setBusy] = useState(false);

  const call = useCallback(async (method: string, body?: unknown) => {
    const { data } = await supabase().auth.getSession();
    return fetch("/api/admin/users", {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: body ? JSON.stringify(body) : undefined,
    });
  }, []);

  const load = useCallback(async () => {
    const res = await call("GET");
    if (res.status === 503) return setOff(true);
    if (!res.ok) return router.replace("/");
    const data = await res.json();
    setUsers(data.users);
    setDefaultPw(data.defaultPassword);
  }, [call, router]);

  useEffect(() => {
    (async () => {
      if (!hasConfig) return router.replace("/login");
      const { data } = await supabase().auth.getSession();
      if (!data.session) return router.replace("/login");
      load();
    })();
  }, [router, load]);

  async function run(fn: () => Promise<Response>, okText: string) {
    setBusy(true);
    setMsg(null);
    const res = await fn();
    setBusy(false);
    if (!res.ok) return setMsg({ ok: false, text: res.status === 409 ? t("userExists") : res.status === 422 ? t("errDefaultWeak") : t("errGeneric") });
    setMsg({ ok: true, text: okText });
    return true;
  }

  async function onCreate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const ok = await run(
      () => call("POST", { email: f.get("email"), name: f.get("name"), role }),
      t("userCreated"),
    );
    if (ok) {
      form.reset();
      load();
    }
  }

  return (
    <main className="mx-auto flex max-w-160 flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <BackLink />
        <div className="flex items-center gap-2">
          <LangSwitch />
          <ThemeToggle />
        </div>
      </div>
      <h1 className="text-2xl font-bold text-primary">{t("adminPage")}</h1>

      {off && <p role="alert" className="rounded-md bg-warning-bg p-3 text-[13px] font-semibold text-on-warning">{t("adminOff")}</p>}
      {msg && (
        <p role={msg.ok ? "status" : "alert"} className={`rounded-md p-3 text-[13px] font-semibold ${msg.ok ? "bg-success-bg text-on-success" : "bg-danger-bg text-on-danger"}`}>
          {msg.text}
        </p>
      )}

      <form onSubmit={onCreate} className="card flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t("addUser")}</h2>
        <div>
          <label htmlFor="a-email" className="label">{t("email")}</label>
          <input id="a-email" name="email" type="email" required className="input" />
        </div>
        <div>
          <label htmlFor="a-name" className="label">{t("fullName")}</label>
          <input id="a-name" name="name" required className="input" />
        </div>
        <div>
          <span className="label">{t("role")}</span>
          <Select label={t("role")} value={role} onChange={(v) => setRole(v as Role)}>
            <option value="spv">{t("roleSpv")}</option>
            <option value="lead">{t("roleLead")}</option>
          </Select>
        </div>
        {defaultPw && (
          <p className="rounded-md bg-surface p-3 text-[13px] text-muted">
            {t("defaultPwInfo")} <strong data-testid="default-pw" className="select-all text-on-surface">{defaultPw}</strong>. {t("defaultPwNote")}
          </p>
        )}
        <button className="btn btn-primary" disabled={busy || off}>{t("createAccount")}</button>
      </form>

      <h2 className="text-lg font-semibold">{t("users")}</h2>
      {!users && !off && <p className="text-muted">{t("loading")}</p>}
      <ul className="flex flex-col gap-3">
        {users?.map((u) => (
          <li key={u.id} className="card flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold">{u.name} {u.self && <span className="text-muted">{t("you")}</span>}</p>
                <p className="truncate text-[13px] text-muted">{u.email}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="badge badge-approved">{u.role === "lead" ? t("roleLead") : t("roleSpv")}</span>
                {u.banned && <span className="badge badge-rejected">{t("inactive")}</span>}
              </div>
            </div>
            {resetId === u.id ? (
              <form
                className="flex flex-col gap-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await run(() => call("PATCH", { id: u.id, action: "reset", password: newPw }), t("pwResetDone"));
                  if (ok) {
                    setResetId(null);
                    setNewPw("");
                  }
                }}
              >
                <PasswordField id={`r-${u.id}`} label={t("newPw")} autoComplete="new-password" onChange={setNewPw} />
                <PasswordRules value={newPw} />
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost" onClick={() => setResetId(null)}>{t("cancel")}</button>
                  <button className="btn btn-primary flex-1" disabled={busy || !isStrong(newPw)}>{t("resetPw")}</button>
                </div>
              </form>
            ) : (
              <div className="flex gap-2">
                <button className="btn btn-ghost" onClick={() => { setResetId(u.id); setNewPw(""); }}>{t("resetPw")}</button>
                {!u.self && (
                  <button
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={async () => {
                      const ok = await run(() => call("PATCH", { id: u.id, action: u.banned ? "activate" : "deactivate" }), u.banned ? t("userActivated") : t("userDeactivated"));
                      if (ok) load();
                    }}
                  >
                    {u.banned ? t("activate") : t("deactivate")}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </main>
  );
}
