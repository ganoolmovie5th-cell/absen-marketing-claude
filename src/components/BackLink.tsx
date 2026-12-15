"use client";
import Link from "next/link";
import { useT } from "@/lib/i18n";

export default function BackLink({ href = "/" }: { href?: string }) {
  const { t } = useT();
  return (
    <Link
      href={href}
      aria-label={t("back")}
      title={t("back")}
      className="grid size-11 place-items-center rounded-full border border-outline bg-surface-card text-on-surface transition-colors duration-(--duration-fast) hover:bg-outline/40"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5M11 6l-6 6 6 6" />
      </svg>
    </Link>
  );
}
