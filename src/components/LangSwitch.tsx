"use client";
import { useT } from "@/lib/i18n";

const OPTIONS = [
  { code: "id", label: "ID", name: "Bahasa Indonesia" },
  { code: "en", label: "EN", name: "English" },
] as const;

export default function LangSwitch({ variant = "page" }: { variant?: "page" | "header" }) {
  const { lang, setLang } = useT();
  const header = variant === "header";
  return (
    <div
      role="group"
      aria-label="Language"
      className={`inline-flex h-10 items-center gap-0.5 rounded-full border p-1 ${
        header ? "border-on-header/30" : "border-outline bg-surface-card"
      }`}
    >
      {OPTIONS.map((o) => {
        const active = lang === o.code;
        return (
          <button
            key={o.code}
            type="button"
            lang={o.code}
            aria-label={o.name}
            aria-pressed={active}
            onClick={() => setLang(o.code)}
            className={`h-8 min-w-10 rounded-full px-2 text-[13px] font-semibold transition-colors duration-(--duration-fast) ${
              active
                ? "bg-accent text-on-accent"
                : header
                  ? "text-on-header hover:bg-on-header/15"
                  : "text-muted hover:bg-outline/40"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
