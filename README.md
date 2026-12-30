# Absen Marketing Toyo

Aplikasi pencatatan pekerjaan dan visit customer tim marketing. Role `spv` mengisi tugas, role `lead` menyetujui atau menolak tugas SPV. Tugas lead tidak perlu approval.

Stack: Next.js (App Router), Tailwind, Supabase (Auth, Postgres, Storage). UI dua bahasa (id default, en).

## Setup

1. Buat project di Supabase. Jalankan `supabase/schema.sql` di SQL Editor.
2. Jalankan `supabase/seed-users.sql` (ganti `GANTI_PASSWORD` dulu) untuk membuat 1 lead dan 2 SPV beserta profilnya.
3. Authentication > Policies (Password): min length 12, centang lowercase, uppercase, digits, symbols. Aturan ini berlaku saat user mengganti sandi.
4. Database lama (sudah menjalankan `schema.sql` versi awal): jalankan `supabase/migrations/002_features.sql`, lalu `003_limits.sql`. Database baru tidak perlu, `schema.sql` sudah lengkap.
5. Salin `.env.example` ke `.env.local`, isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Untuk halaman admin, isi juga `SUPABASE_SERVICE_ROLE_KEY` (Settings > API). Kunci ini rahasia: hanya di env server, jangan diberi awalan `NEXT_PUBLIC_`. Akun baru dari halaman admin memakai kata sandi awal `ToyoMarketing#2026!` dan wajib menggantinya saat login pertama. Untuk mengubahnya, isi env server `DEFAULT_USER_PASSWORD`. Sandi awal ini memenuhi kebijakan kata sandi (12+ karakter, kapital, angka, simbol).
6. `npm install && npm run dev`

## Deploy (Vercel)

Import repo, isi tiga env var di atas pada Project Settings > Environment Variables, lalu deploy. Vercel Analytics aktif otomatis setelah diaktifkan di dashboard Vercel.

## Test

`npx playwright install chromium && npm run test:e2e`. Playwright menjalankan server Supabase palsu (`e2e/fake-supabase.mjs`, port 54321) dan aplikasi sendiri, jadi tidak butuh project Supabase asli. Selain Chromium desktop/mobile, tes layar kecil memakai WebKit (iPhone 13, iPhone SE) dan Chromium (Pixel 5): `npx playwright install webkit`. Cakupan: login/sesi, form tugas, foto/kamera, persetujuan, filter/ekspor, admin, ganti sandi, bahasa/tema, aksesibilitas (axe), dan tampilan 320-1280px.

Token desain ada di `DESIGN.md`.

## QA

```bash
./node_modules/.bin/tsc --noEmit
npm run lint
npm run build
npm run test:e2e
```
