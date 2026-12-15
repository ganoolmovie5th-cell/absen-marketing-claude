"use client";
import { useRef, useState } from "react";
import CameraCapture from "@/components/CameraCapture";
import { useT } from "@/lib/i18n";
import { supabase, type Profile, type Task } from "@/lib/supabase";

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export default function TaskForm({
  profile,
  customers = [],
  editing,
  existingUrl,
  onDone,
  onCancel,
}: {
  profile: Profile;
  customers?: string[];
  editing?: Task;
  existingUrl?: string;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { t } = useT();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | undefined>(existingUrl);
  const [busy, setBusy] = useState(false);
  const [cam, setCam] = useState(false);
  const [err, setErr] = useState("");
  const isLead = profile.role === "lead";

  function pick(f?: File) {
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const v = (k: string) => String(f.get(k) ?? "").trim();
    if (!v("task_date") || !v("start_time") || !v("end_time") || !v("description") || !v("customer"))
      return setErr(t("errRequired"));
    if (v("end_time") <= v("start_time")) return setErr(t("errTime"));

    setBusy(true);
    setErr("");
    let uploaded: string | null = null;
    try {
      let photo_path = preview ? (editing?.photo_path ?? null) : null;
      if (file) {
        const { default: compress } = await import("browser-image-compression");
        const small = await compress(file, { maxWidthOrHeight: 1280, maxSizeMB: 0.4, useWebWorker: false /* the worker script would be fetched from a public CDN */ });
        const path = `${profile.id}/${crypto.randomUUID()}.jpg`;
        const up = await supabase().storage.from("task-photos").upload(path, small, { contentType: "image/jpeg" });
        if (up.error) throw up.error;
        uploaded = photo_path = path;
      }

      const row = {
        task_date: v("task_date"),
        start_time: v("start_time"),
        end_time: v("end_time"),
        description: v("description"),
        customer: v("customer"),
        photo_path,
        status: isLead ? "approved" : "pending",
        lead_note: null,
      };
      const q = editing
        ? supabase().from("tasks").update(row).eq("id", editing.id)
        : supabase().from("tasks").insert({ ...row, user_id: profile.id });
      const { error } = await q;
      if (error) throw error;
      // Only drop the old photo once the row points at the new one.
      if (editing?.photo_path && editing.photo_path !== photo_path)
        await supabase().storage.from("task-photos").remove([editing.photo_path]);
      if (!editing) {
        form.reset();
        setFile(null);
        setPreview(undefined);
      }
      onDone();
    } catch {
      if (uploaded) await supabase().storage.from("task-photos").remove([uploaded]);
      setErr(t("errGeneric"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{editing ? t("editTask") : t("newTask")}</h2>
      <div>
        <label htmlFor="task_date" className="label">{t("date")}</label>
        <input id="task_date" name="task_date" type="date" required defaultValue={editing?.task_date ?? today()} className="input" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="start_time" className="label">{t("start")}</label>
          <input id="start_time" name="start_time" type="time" required defaultValue={editing?.start_time.slice(0, 5)} className="input" />
        </div>
        <div>
          <label htmlFor="end_time" className="label">{t("end")}</label>
          <input id="end_time" name="end_time" type="time" required defaultValue={editing?.end_time.slice(0, 5)} className="input" />
        </div>
      </div>
      <div>
        <label htmlFor="description" className="label">{t("job")}</label>
        <textarea id="description" name="description" rows={3} required maxLength={1000} placeholder={t("jobPh")} defaultValue={editing?.description} className="input" />
      </div>
      <div>
        <label htmlFor="customer" className="label">{t("customer")}</label>
        <input id="customer" name="customer" maxLength={150} list="customers" autoComplete="off" required placeholder={t("customerPh")} defaultValue={editing?.customer} className="input" />
      </div>
      <datalist id="customers">
        {customers.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <div>
        <span className="label">{t("photo")}</span>
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={t("photoAlt")} className="mb-2 max-h-56 w-full rounded-md object-cover" />
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-ghost flex-1" onClick={() => setCam(true)}>{t("camera")}</button>
          <button type="button" className="btn btn-ghost flex-1" onClick={() => gallery.current?.click()}>{t("gallery")}</button>
          {preview && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setFile(null);
                setPreview(undefined);
              }}
            >
              {t("removePhoto")}
            </button>
          )}
        </div>
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden aria-label={t("camera")} onChange={(e) => pick(e.target.files?.[0])} />
        <input ref={gallery} type="file" accept="image/*" hidden aria-label={t("gallery")} onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {cam && (
        <CameraCapture
          onClose={() => setCam(false)}
          onCapture={(f) => {
            pick(f);
            setCam(false);
          }}
          onUnavailable={() => {
            setCam(false);
            camera.current?.click();
          }}
        />
      )}
      {err && <p role="alert" className="text-[13px] font-semibold text-error">{err}</p>}
      <div className="flex gap-2">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel}>{t("cancel")}</button>
        )}
        <button className="btn btn-primary flex-1" disabled={busy}>
          {busy ? t("saving") : editing ? t(isLead ? "saveChanges" : "saveEdit") : isLead ? t("submitLead") : t("submit")}
        </button>
      </div>
    </form>
  );
}
