"use client";
import { useState } from "react";
import { useT } from "@/lib/i18n";

export default function PasswordField({
  id,
  label,
  autoComplete,
  onChange,
}: {
  id: string;
  label: string;
  autoComplete: string;
  onChange?: (v: string) => void;
}) {
  const { t } = useT();
  const [show, setShow] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={show ? "text" : "password"}
          autoComplete={autoComplete}
          required
          onChange={(e) => onChange?.(e.target.value)}
          className="input pr-12"
        />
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
  );
}
