"use client";
import { useEffect, useRef } from "react";
import { useT } from "@/lib/i18n";

// Live camera via getUserMedia so "Ambil foto" never falls back to the gallery picker.
export default function CameraCapture({
  onCapture,
  onClose,
  onUnavailable,
}: {
  onCapture: (f: File) => void;
  onClose: () => void;
  onUnavailable: () => void;
}) {
  const { t } = useT();
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (!live) return s.getTracks().forEach((x) => x.stop());
        stream.current = s;
        if (video.current) video.current.srcObject = s;
      } catch {
        if (live) onUnavailable();
      }
    })();
    return () => {
      live = false;
      stream.current?.getTracks().forEach((x) => x.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  function snap() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    c.toBlob((b) => b && onCapture(new File([b], `foto-${Date.now()}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.9);
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t("camera")} className="fixed inset-0 z-50 flex h-dvh flex-col bg-black">
      <video ref={video} autoPlay playsInline muted className="min-h-0 flex-1 object-contain" />
      <div className="flex gap-2 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <button type="button" className="btn btn-ghost" onClick={onClose}>{t("cancel")}</button>
        <button type="button" className="btn btn-accent flex-1" onClick={snap}>{t("capture")}</button>
      </div>
    </div>
  );
}
