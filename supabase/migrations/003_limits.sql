-- Batas panjang teks di sisi database (melengkapi maxLength di form). Aman dijalankan sekali.
alter table public.tasks
  add constraint tasks_description_len check (char_length(btrim(description)) between 1 and 1000),
  add constraint tasks_customer_len check (char_length(btrim(customer)) between 1 and 150);
alter table public.profiles
  add constraint profiles_name_len check (char_length(btrim(name)) between 1 and 100);
