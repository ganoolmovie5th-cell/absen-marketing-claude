"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";

export default function AccountMenu({ name, role, isLead, onLogout }: { name: string; role: string; isLead: boolean; onLogout: () => void }) {
  const { t } = useT();
  const ref = useRef<HTMLDetailsElement>(null);
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

  useEffect(() => {
    const close = (e: Event) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  return (
    <details ref={ref} className="relative">
      <summary
        aria-label={t("accountMenu")}
        className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-accent text-[13px] font-bold text-on-accent [&::-webkit-details-marker]:hidden"
      >
        {initials}
      </summary>
      <div className="absolute right-0 top-12 z-20 flex w-60 flex-col rounded-md border border-outline bg-surface-card p-1 text-on-surface">
        <div className="border-b border-outline px-3 py-2">
          <p className="truncate font-semibold">{name}</p>
          <p className="text-[13px] text-muted">{role}</p>
        </div>
        <Link href="/password" className="mt-1 rounded-sm px-3 py-2.5 text-[13px] font-semibold hover:bg-outline/40">
          {t("changePassword")}
        </Link>
        {isLead && (
          <Link href="/admin" className="rounded-sm px-3 py-2.5 text-[13px] font-semibold hover:bg-outline/40">
            {t("adminPage")}
          </Link>
        )}
        <button onClick={onLogout} className="rounded-sm px-3 py-2.5 text-left text-[13px] font-semibold hover:bg-outline/40">
          {t("logout")}
        </button>
      </div>
    </details>
  );
}
