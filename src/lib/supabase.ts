import { createBrowserClient } from "@supabase/ssr";

export const hasConfig = !!process.env.NEXT_PUBLIC_SUPABASE_URL && !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: ReturnType<typeof createBrowserClient> | undefined;
export function supabase() {
  client ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  return client;
}

export type Role = "lead" | "spv";
export type Status = "pending" | "approved" | "rejected";
export type Profile = { id: string; name: string; role: Role; must_change_password: boolean };
export type Task = {
  id: string;
  user_id: string;
  task_date: string;
  start_time: string;
  end_time: string;
  description: string;
  customer: string;
  photo_path: string | null;
  status: Status;
  lead_note: string | null;
  profiles: { name: string } | null;
};
