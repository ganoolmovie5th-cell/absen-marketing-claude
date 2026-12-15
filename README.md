# Absen Marketing Toyo

Aplikasi pencatatan pekerjaan dan visit customer tim marketing. Role `spv` mengisi tugas, role `lead` menyetujui atau menolak tugas SPV. Tugas lead tidak perlu approval.

Stack: Next.js (App Router), Tailwind, Supabase (Auth, Postgres, Storage). UI dua bahasa (id default, en).

## Setup

1. Buat project di Supabase. Jalankan `supabase/schema.sql` di SQL Editor.
2. Authentication > Users: buat 1 lead dan 2 SPV (email + password). Lalu isi tabel `profiles` memakai contoh SQL di akhir `schema.sql`.
3. Salin `.env.example` ke `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. `npm install && npm run dev`

## Deploy (Vercel)

Import repo, isi dua env var di atas pada Project Settings > Environment Variables, lalu deploy. Vercel Analytics aktif otomatis setelah diaktifkan di dashboard Vercel.

## Test

`npx playwright install chromium && npm run test:e2e` (Supabase di-mock, tidak butuh project asli).

Token desain ada di `DESIGN.md`.
