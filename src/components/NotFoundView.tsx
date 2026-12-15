"use client";
import Image from "next/image";
import Link from "next/link";
import { useT } from "@/lib/i18n";

export default function NotFoundView() {
  const { t } = useT();
  return (
    <main className="mx-auto flex min-h-screen max-w-112 flex-col items-center justify-center gap-4 p-6 text-center">
      <Image src="/logo.png" alt="" width={72} height={82} />
      <h1 className="text-2xl font-bold">{t("notFoundTitle")}</h1>
      <p className="text-muted">{t("notFoundText")}</p>
      <Link href="/" className="btn btn-primary">
        {t("home")}
      </Link>
    </main>
  );
}
