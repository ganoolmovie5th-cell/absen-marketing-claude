# Absen Marketing Toyo

Aplikasi pencatatan pekerjaan dan visit customer tim marketing. Role `spv` mengisi tugas, role `lead` menyetujui atau menolak tugas SPV. Tugas lead tidak perlu approval.

Stack: Next.js (App Router), Tailwind, Supabase (Auth, Postgres, Storage). UI dua bahasa (id default, en).

## Setup

1. Buat project di Supabase. Jalankan `supabase/schema.sql` di SQL Editor.
2. Jalankan `supabase/seed-users.sql` (ganti `GANTI_PASSWORD` dulu) untuk membuat 1 lead dan 2 SPV beserta profilnya.
3. Authentication > Policies (Password): min length 12, centang lowercase, uppercase, digits, symbols. Aturan ini berlaku saat user mengganti sandi.
4. Salin `.env.example` ke `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
5. `npm install && npm run dev`

## Deploy (Vercel)

Import repo, isi dua env var di atas pada Project Settings > Environment Variables, lalu deploy. Vercel Analytics aktif otomatis setelah diaktifkan di dashboard Vercel.

## Test

`npx playwright install chromium && npm run test:e2e` (Supabase di-mock, tidak butuh project asli).

Token desain ada di `DESIGN.md`.
