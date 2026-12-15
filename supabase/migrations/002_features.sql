-- Untuk database yang SUDAH menjalankan schema.sql versi awal. Aman dijalankan sekali.

-- 1) Wajib ganti password saat login pertama.
alter table public.profiles add column if not exists must_change_password boolean not null default false;

-- User hanya boleh mematikan flag miliknya sendiri lewat fungsi ini (bukan update bebas ke profiles).
create or replace function public.clear_must_change_password() returns void
language sql security definer set search_path = public as $$
  update profiles set must_change_password = false where id = auth.uid();
$$;
revoke all on function public.clear_must_change_password() from public;
grant execute on function public.clear_must_change_password() to authenticated;

-- 2) Hapus tugas: milik sendiri; SPV hanya saat pending/rejected, lead boleh untuk tugasnya sendiri.
drop policy if exists "tasks delete own" on public.tasks;
create policy "tasks delete own" on public.tasks for delete to authenticated
  using (user_id = auth.uid() and (public.is_lead() or status in ('pending', 'rejected')));

-- 3) Akun yang sudah ada dengan password awal: wajib ganti.
update public.profiles set must_change_password = true;
