"use client";
import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";

const dict = {
  id: {
    appName: "Absen Marketing Toyo",
    email: "Email",
    password: "Kata sandi",
    login: "Masuk",
    loggingIn: "Memproses...",
    logout: "Keluar",
    loginFailed: "Email atau kata sandi salah.",
    configMissing: "Supabase belum dikonfigurasi. Isi .env.local.",
    noProfile: "Akun belum terdaftar sebagai lead/spv. Hubungi admin.",
    loading: "Memuat...",
    darkMode: "Aktifkan mode gelap",
    lightMode: "Aktifkan mode terang",
    showPassword: "Tampilkan kata sandi",
    hidePassword: "Sembunyikan kata sandi",
    roleLead: "Lead",
    roleSpv: "SPV",
    tabMine: "Tugas saya",
    tabReview: "Perlu approval",
    tabAll: "Semua tugas",
    newTask: "Isi tugas",
    editTask: "Edit tugas",
    date: "Tanggal",
    start: "Jam mulai",
    end: "Jam selesai",
    job: "Pekerjaan",
    jobPh: "Contoh: presentasi produk tinta",
    customer: "Visit customer",
    customerPh: "Nama customer",
    photo: "Foto (opsional)",
    camera: "Ambil foto",
    gallery: "Pilih dari galeri",
    removePhoto: "Hapus foto",
    submit: "Kirim tugas",
    submitLead: "Simpan tugas",
    saveEdit: "Simpan & kirim ulang",
    cancel: "Batal",
    saving: "Menyimpan...",
    errTime: "Jam selesai harus setelah jam mulai.",
    errRequired: "Semua kolom wajib diisi.",
    errGeneric: "Gagal menyimpan. Coba lagi.",
    pending: "Menunggu",
    approved: "Disetujui",
    rejected: "Ditolak",
    approve: "Setujui",
    reject: "Tolak",
    rejectNote: "Alasan penolakan",
    confirmReject: "Tolak tugas",
    note: "Catatan lead",
    edit: "Edit",
    empty: "Belum ada tugas.",
    emptyReview: "Tidak ada tugas yang menunggu.",
    filterAll: "Semua SPV",
    photoAlt: "Foto kunjungan",
    notFoundTitle: "Halaman tidak ditemukan",
    notFoundText: "Alamat yang dibuka tidak ada.",
    home: "Kembali ke beranda",
  },
  en: {
    appName: "Absen Marketing Toyo",
    email: "Email",
    password: "Password",
    login: "Sign in",
    loggingIn: "Signing in...",
    logout: "Sign out",
    loginFailed: "Wrong email or password.",
    configMissing: "Supabase is not configured. Fill in .env.local.",
    noProfile: "This account has no lead/spv role. Contact the admin.",
    loading: "Loading...",
    darkMode: "Switch to dark mode",
    lightMode: "Switch to light mode",
    showPassword: "Show password",
    hidePassword: "Hide password",
    roleLead: "Lead",
    roleSpv: "SPV",
    tabMine: "My tasks",
    tabReview: "Needs approval",
    tabAll: "All tasks",
    newTask: "Log a task",
    editTask: "Edit task",
    date: "Date",
    start: "Start time",
    end: "End time",
    job: "Work done",
    jobPh: "e.g. ink product presentation",
    customer: "Customer visited",
    customerPh: "Customer name",
    photo: "Photo (optional)",
    camera: "Take photo",
    gallery: "Choose from gallery",
    removePhoto: "Remove photo",
    submit: "Submit task",
    submitLead: "Save task",
    saveEdit: "Save & resubmit",
    cancel: "Cancel",
    saving: "Saving...",
    errTime: "End time must be after start time.",
    errRequired: "All fields are required.",
    errGeneric: "Could not save. Try again.",
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected",
    approve: "Approve",
    reject: "Reject",
    rejectNote: "Reason for rejection",
    confirmReject: "Reject task",
    note: "Lead note",
    edit: "Edit",
    empty: "No tasks yet.",
    emptyReview: "Nothing waiting for approval.",
    filterAll: "All SPV",
    photoAlt: "Visit photo",
    notFoundTitle: "Page not found",
    notFoundText: "That address does not exist.",
    home: "Back to home",
  },
} as const;

export type Lang = keyof typeof dict;
type Key = keyof (typeof dict)["id"];

const Ctx = createContext<{ lang: Lang; t: (k: Key) => string; setLang: (l: Lang) => void }>({
  lang: "id",
  t: (k) => dict.id[k],
  setLang: () => {},
});

const listeners = new Set<() => void>();
const readLang = (): Lang => (/(?:^|; )lang=en/.test(document.cookie) ? "en" : "id");

export function LangProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => void listeners.delete(cb)),
    readLang,
    () => "id" as Lang,
  );
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
    listeners.forEach((cb) => cb());
  };
  return <Ctx.Provider value={{ lang, setLang, t: (k) => dict[lang][k] }}>{children}</Ctx.Provider>;
}

export const useT = () => useContext(Ctx);
