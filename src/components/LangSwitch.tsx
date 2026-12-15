"use client";
import { useT } from "@/lib/i18n";

export default function LangSwitch({ dark = false }: { dark?: boolean }) {
  const { lang, setLang } = useT();
  return (
    <div className="flex gap-1" role="group" aria-label="Language">
      {(["id", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          aria-pressed={lang === l}
          className={`h-9 min-w-11 rounded-sm px-2 text-[13px] font-semibold uppercase transition-colors duration-(--duration-fast) ${
            lang === l
              ? "bg-accent text-on-accent"
              : dark
                ? "text-on-primary hover:bg-on-primary/15"
                : "text-primary hover:bg-outline/50"
          }`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}
