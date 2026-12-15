-- Jalankan di Supabase Dashboard > SQL Editor.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  role text not null check (role in ('lead', 'spv')),
  must_change_password boolean not null default false
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  task_date date not null,
  start_time time not null,
  end_time time not null check (end_time > start_time),
  description text not null check (char_length(btrim(description)) between 1 and 1000),
  customer text not null check (char_length(btrim(customer)) between 1 and 150),
  photo_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  lead_note text,
  created_at timestamptz not null default now()
);
create index on public.tasks (user_id, task_date desc);

create function public.is_lead() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'lead');
$$;

alter table public.profiles enable row level security;
alter table public.tasks enable row level security;

create policy "profiles read" on public.profiles for select to authenticated using (true);

create policy "tasks read" on public.tasks for select to authenticated
  using (user_id = auth.uid() or public.is_lead());

-- Lead: tugas sendiri langsung approved. SPV: selalu pending.
create policy "tasks insert" on public.tasks for insert to authenticated
  with check (
    user_id = auth.uid()
    and status = case when public.is_lead() then 'approved' else 'pending' end
  );

-- Pemilik edit tugasnya: SPV hanya saat pending/rejected, dan hasilnya kembali pending.
create policy "tasks update own" on public.tasks for update to authenticated
  using (user_id = auth.uid() and (public.is_lead() or status in ('pending', 'rejected')))
  with check (
    user_id = auth.uid()
    and status = case when public.is_lead() then 'approved' else 'pending' end
  );

-- Lead approve/tolak tugas orang lain.
create policy "tasks review" on public.tasks for update to authenticated
  using (public.is_lead() and user_id <> auth.uid())
  with check (public.is_lead() and user_id <> auth.uid());

create policy "tasks delete own" on public.tasks for delete to authenticated
  using (user_id = auth.uid() and (public.is_lead() or status in ('pending', 'rejected')));

create function public.clear_must_change_password() returns void
language sql security definer set search_path = public as $$
  update profiles set must_change_password = false where id = auth.uid();
$$;
revoke all on function public.clear_must_change_password() from public;
grant execute on function public.clear_must_change_password() to authenticated;

-- Foto: bucket privat, folder per user.
insert into storage.buckets (id, name, public) values ('task-photos', 'task-photos', false);

create policy "photos insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'task-photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_lead()));
create policy "photos delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'task-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Setelah membuat 3 user di Authentication > Users, isi profil (ganti email & nama):
-- insert into public.profiles (id, name, role)
-- select id, 'Nama Lead', 'lead' from auth.users where email = 'lead@contoh.com';
-- insert into public.profiles (id, name, role)
-- select id, 'Nama SPV 1', 'spv' from auth.users where email = 'spv1@contoh.com';
-- insert into public.profiles (id, name, role)
-- select id, 'Nama SPV 2', 'spv' from auth.users where email = 'spv2@contoh.com';
