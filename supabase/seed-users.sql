-- Buat 3 akun awal. Jalankan SEKALI di Supabase SQL Editor, setelah schema.sql.
-- Ganti GANTI_PASSWORD dengan password awal sebelum menjalankan. Jangan commit password asli.
-- Setelah login pertama, minta tiap orang memakai menu Nama > Ganti kata sandi.
do $$
declare
  u record;
  uid uuid;
begin
  for u in
    select * from (values
      ('sahara@toyo.co.id',  'Sahara',  'lead'),
      ('lucyana@toyo.co.id', 'Lucyana', 'spv'),
      ('widia@toyo.co.id',   'Widia',   'spv')
    ) as t(email, name, role)
  loop
    uid := gen_random_uuid();

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', u.email,
      extensions.crypt('GANTI_PASSWORD', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
    );

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      gen_random_uuid(), uid, uid::text,
      jsonb_build_object('sub', uid::text, 'email', u.email, 'email_verified', true),
      'email', now(), now(), now()
    );

    insert into public.profiles (id, name, role, must_change_password) values (uid, u.name, u.role, true);
  end loop;
end $$;
