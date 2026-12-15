"use client";
import { useT } from "@/lib/i18n";
import { passwordRules } from "@/lib/password";

export default function PasswordRules({ value }: { value: string }) {
  const { t } = useT();
  return (
    <ul className="flex flex-col gap-1 text-[13px]">
      {(Object.keys(passwordRules) as (keyof typeof passwordRules)[]).map((k) => {
        const ok = passwordRules[k](value);
        return (
          <li key={k} className={ok ? "text-on-success" : "text-muted"}>
            <span aria-hidden="true">{ok ? "✓" : "○"}</span> {t(k)}
          </li>
        );
      })}
    </ul>
  );
}
