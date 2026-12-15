"use client";
import { useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n";

const listeners = new Set<() => void>();
const read = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

export default function ThemeToggle({ variant = "page" }: { variant?: "page" | "header" }) {
  const { t } = useT();
  const theme = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => void listeners.delete(cb)),
    read,
    () => "light",
  );
  const dark = theme === "dark";

  function toggle() {
    const next = dark ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch {}
    listeners.forEach((cb) => cb());
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={dark ? t("lightMode") : t("darkMode")}
      title={dark ? t("lightMode") : t("darkMode")}
      className={`grid size-10 place-items-center rounded-full border transition-colors duration-(--duration-fast) ${
        variant === "header"
          ? "border-on-header/30 text-on-header hover:bg-on-header/15"
          : "border-outline bg-surface-card text-on-surface hover:bg-outline/40"
      }`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
    </button>
  );
}
