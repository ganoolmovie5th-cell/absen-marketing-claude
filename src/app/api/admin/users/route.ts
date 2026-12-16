import { createClient } from "@supabase/supabase-js";
import { isStrong } from "@/lib/password";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
export const dynamic = "force-dynamic";
// New accounts start with this password and are forced to change it on first login.
// It meets the password rules (12+ chars, capital, digit, symbol) so Supabase accepts it under a strict policy.
const DEFAULT_PASSWORD = process.env.DEFAULT_USER_PASSWORD || "ToyoMarketing#2026!";
const fail = (error: string, status: number) => Response.json({ error }, { status });

// Only a signed-in lead may call this. The service-role key never leaves the server.
async function guard(req: Request) {
  if (!url || !key) return { res: fail("disabled", 503) } as const;
  const admin = createClient(url, key, { auth: { persistSession: false } });
  const token = req.headers.get("authorization")?.replace(/^Bearer /, "");
  if (!token) return { res: fail("unauthorized", 401) } as const;
  const { data } = await admin.auth.getUser(token);
  if (!data.user) return { res: fail("unauthorized", 401) } as const;
  const { data: p } = await admin.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (p?.role !== "lead") return { res: fail("forbidden", 403) } as const;
  return { admin, me: data.user.id } as const;
}

export async function GET(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const [{ data: list }, { data: profiles }] = await Promise.all([
    g.admin.auth.admin.listUsers({ perPage: 200 }),
    g.admin.from("profiles").select("id, name, role"),
  ]);
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const users = (list?.users ?? []).flatMap((u) => {
    const p = byId.get(u.id);
    if (!p) return [];
    const banned = !!u.banned_until && new Date(u.banned_until) > new Date();
    return [{ id: u.id, email: u.email ?? "", name: p.name, role: p.role, banned, self: u.id === g.me }];
  });
  return Response.json({ users, defaultPassword: DEFAULT_PASSWORD });
}

export async function POST(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const email = String(b.email ?? "").trim().toLowerCase();
  const name = String(b.name ?? "").trim();
  const role = b.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name || name.length > 100 || !["lead", "spv"].includes(role)) return fail("invalid", 400);

  const { data, error } = await g.admin.auth.admin.createUser({ email, password: DEFAULT_PASSWORD, email_confirm: true });
  if (error?.code === "email_exists" || /already.*registered/i.test(error?.message ?? "")) return fail("exists", 409);
  if (error?.code === "weak_password") return fail("weak_default", 422);
  if (error || !data.user) return fail(error?.message ?? "create_failed", 400);
  const { error: pe } = await g.admin
    .from("profiles")
    .insert({ id: data.user.id, name, role, must_change_password: true });
  if (pe) {
    await g.admin.auth.admin.deleteUser(data.user.id);
    return fail("profile_failed", 500);
  }
  return Response.json({ id: data.user.id }, { status: 201 });
}

export async function PATCH(req: Request) {
  const g = await guard(req);
  if ("res" in g) return g.res;
  const b = await req.json().catch(() => ({}));
  const id = String(b.id ?? "");
  if (!id) return fail("invalid", 400);

  if (b.action === "reset") {
    const password = String(b.password ?? "");
    if (!isStrong(password)) return fail("invalid", 400);
    const { error } = await g.admin.auth.admin.updateUserById(id, { password });
    if (error) return fail(error.message, 400);
    await g.admin.from("profiles").update({ must_change_password: true }).eq("id", id);
    return Response.json({ ok: true });
  }
  if (b.action === "deactivate" || b.action === "activate") {
    if (id === g.me) return fail("self", 400);
    const { error } = await g.admin.auth.admin.updateUserById(id, {
      ban_duration: b.action === "deactivate" ? "876000h" : "none",
    });
    if (error) return fail(error.message, 400);
    return Response.json({ ok: true });
  }
  return fail("invalid", 400);
}
