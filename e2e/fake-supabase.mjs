// Minimal in-memory Supabase stand-in for e2e (Auth, PostgREST, Storage, admin API).
// RLS rules mirror supabase/schema.sql; they were verified against real Postgres in a separate harness.
import http from "node:http";
import { randomUUID } from "node:crypto";

const SERVICE_KEY = "test"; // same value playwright.config.ts gives the Next server
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

let S;
const fresh = () => ({
  users: [
    { id: "00000000-0000-4000-8000-000000000001", email: "sahara@toyo.co.id", password: "Password1234", name: "Sahara", role: "lead", must: false, banned: false },
    { id: "00000000-0000-4000-8000-000000000002", email: "lucyana@toyo.co.id", password: "Password1234", name: "Lucyana", role: "spv", must: false, banned: false },
    { id: "00000000-0000-4000-8000-000000000003", email: "widia@toyo.co.id", password: "Password1234", name: "Widia", role: "spv", must: false, banned: false },
  ],
  tasks: [],
  objects: {}, // path -> true
  log: [], // write log for assertions
  failNext: {}, // e.g. { "DELETE /rest/v1/tasks": 1 } force a 500
  jwtExpired: false,
  passwordPolicy: false, // true: admin createUser rejects weak passwords like GoTrue with a strict policy
});
S = fresh();

const userById = (id) => S.users.find((u) => u.id === id);
const tokenFor = (u) => `h.${u.id}.s`;
const uidFromToken = (t) => (t && t.split(".").length === 3 ? t.split(".")[1] : null);
const sessionFor = (u) => ({
  access_token: tokenFor(u),
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: `r-${u.id}`,
  user: authUser(u),
});
const authUser = (u) => ({
  id: u.id, aud: "authenticated", role: "authenticated", email: u.email, app_metadata: {}, user_metadata: {},
  created_at: "2026-01-01T00:00:00Z", banned_until: u.banned ? "2126-01-01T00:00:00Z" : null,
});

const json = (res, status, body, headers = {}) => {
  res.writeHead(status, { "Content-Type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const rls = { code: "42501", message: 'new row violates row-level security policy for table "tasks"' };

function filters(url) {
  const out = [];
  for (const [k, v] of url.searchParams) {
    const m = /^(eq|neq)\.(.*)$/.exec(v);
    if (m && !["select", "order", "limit", "offset"].includes(k)) out.push([k, m[1], m[2]]);
  }
  return out;
}
const match = (row, fs) => fs.every(([k, op, v]) => (op === "eq" ? String(row[k]) === v : String(row[k]) !== v));
const withProfile = (t) => ({ ...t, profiles: { name: userById(t.user_id)?.name ?? "" } });

async function body(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", req.headers.origin ?? "*");
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "Content-Range,Link");
  if (req.method === "OPTIONS") return json(res, 204);

  const url = new URL(req.url, "http://x");
  const path = url.pathname;
  const raw = await body(req);
  const text = raw.toString("utf8");
  const bearer = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  const admin = bearer === SERVICE_KEY;
  const me = userById(uidFromToken(bearer));
  const key = `${req.method} ${path}`;

  // ---- test control
  if (path === "/__health") return json(res, 200, { ok: true });
  if (path === "/__reset") {
    S = fresh();
    const seed = text ? JSON.parse(text) : {};
    if (seed.users) S.users = seed.users;
    if (seed.tasks) S.tasks = seed.tasks;
    if (seed.objects) S.objects = Object.fromEntries(seed.objects.map((p) => [p, true]));
    return json(res, 200, { ok: true });
  }
  if (path === "/__state") return json(res, 200, S);
  if (path === "/__set") {
    Object.assign(S, JSON.parse(text));
    return json(res, 200, { ok: true });
  }
  if (path === "/__fail") {
    Object.assign(S.failNext, JSON.parse(text));
    return json(res, 200, { ok: true });
  }
  if (S.failNext[key] > 0) {
    S.failNext[key]--;
    return json(res, 500, { message: "forced failure" });
  }
  if (S.jwtExpired && path.startsWith("/rest/v1/")) return json(res, 401, { code: "PGRST301", message: "JWT expired" });

  // ---- Auth
  if (key === "POST /auth/v1/token") {
    const b = JSON.parse(text);
    if (url.searchParams.get("grant_type") === "refresh_token") {
      const u = userById(String(b.refresh_token).replace(/^r-/, ""));
      return u ? json(res, 200, sessionFor(u)) : json(res, 400, { code: "refresh_token_not_found", message: "bad refresh" });
    }
    const u = S.users.find((x) => x.email === String(b.email).toLowerCase());
    if (u?.banned && u.password === b.password) return json(res, 400, { code: "user_banned", message: "User is banned", error_code: "user_banned" });
    if (!u || u.password !== b.password)
      return json(res, 400, { code: "invalid_credentials", message: "Invalid login credentials", error_code: "invalid_credentials" });
    return json(res, 200, sessionFor(u));
  }
  if (key === "POST /auth/v1/logout") return json(res, 204);
  if (key === "GET /auth/v1/user") return me ? json(res, 200, authUser(me)) : json(res, 401, { code: "bad_jwt", message: "invalid JWT" });
  if (key === "PUT /auth/v1/user") {
    if (!me) return json(res, 401, { message: "invalid JWT" });
    const b = JSON.parse(text);
    S.log.push({ op: "updateUser", uid: me.id });
    if (b.password) {
      if (b.password.length < 12) return json(res, 422, { code: "weak_password", message: "Password should be at least 12 characters." });
      me.password = b.password;
    }
    return json(res, 200, authUser(me));
  }

  // ---- Auth admin (service key only)
  if (path.startsWith("/auth/v1/admin/")) {
    if (!admin) return json(res, 403, { message: "not admin" });
    if (key === "GET /auth/v1/admin/users") return json(res, 200, { users: S.users.map(authUser), aud: "authenticated" });
    if (key === "POST /auth/v1/admin/users") {
      const b = JSON.parse(text);
      if (S.users.some((u) => u.email === b.email))
        return json(res, 422, { code: "email_exists", message: "A user with this email address has already been registered", error_code: "email_exists" });
      if (S.passwordPolicy && !(b.password?.length >= 12 && /[A-Z]/.test(b.password) && /\d/.test(b.password) && /[^A-Za-z0-9]/.test(b.password)))
        return json(res, 422, { code: "weak_password", message: "Password should contain upper case letters, symbols", error_code: "weak_password" });
      const u = { id: randomUUID(), email: b.email, password: b.password, name: "", role: null, must: false, banned: false, pending: true };
      S.users.push(u);
      S.log.push({ op: "admin.createUser", email: b.email });
      return json(res, 200, authUser(u));
    }
    const m = /^\/auth\/v1\/admin\/users\/([^/]+)$/.exec(path);
    if (m) {
      const u = userById(m[1]);
      if (!u) return json(res, 404, { message: "User not found" });
      if (req.method === "PUT") {
        const b = JSON.parse(text);
        if (b.password) u.password = b.password;
        if (b.ban_duration) u.banned = b.ban_duration !== "none";
        S.log.push({ op: "admin.updateUser", id: u.id, ...b });
        return json(res, 200, authUser(u));
      }
      if (req.method === "DELETE") {
        S.users = S.users.filter((x) => x.id !== u.id);
        S.log.push({ op: "admin.deleteUser", id: u.id });
        return json(res, 200, {});
      }
    }
  }

  // ---- PostgREST
  const single = /pgrst\.object/.test(req.headers.accept ?? "");
  const reply = (rows) =>
    single ? (rows.length === 1 ? json(res, 200, rows[0]) : json(res, 406, { code: "PGRST116", message: "no rows" })) : json(res, 200, rows);

  if (path === "/rest/v1/profiles") {
    const profiles = S.users.filter((u) => u.role).map((u) => ({ id: u.id, name: u.name, role: u.role, must_change_password: u.must }));
    if (req.method === "GET") return reply(profiles.filter((p) => match(p, filters(url))));
    if (req.method === "POST" && admin) {
      const b = JSON.parse(text);
      const u = userById(b.id);
      if (!u) return json(res, 409, { message: "fk violation" });
      Object.assign(u, { name: b.name, role: b.role, must: !!b.must_change_password, pending: false });
      S.log.push({ op: "admin.insertProfile", ...b });
      return json(res, 201);
    }
    if (req.method === "PATCH" && admin) {
      const b = JSON.parse(text);
      for (const u of S.users) if (match({ id: u.id }, filters(url))) if ("must_change_password" in b) u.must = b.must_change_password;
      S.log.push({ op: "admin.updateProfile", ...b });
      return json(res, 204);
    }
    return json(res, 403, rls);
  }
  if (key === "POST /rest/v1/rpc/clear_must_change_password") {
    if (me) me.must = false;
    S.log.push({ op: "rpc.clear_must_change_password", uid: me?.id });
    return json(res, 204);
  }
  if (path === "/rest/v1/tasks") {
    if (!me && !admin) return json(res, 401, { code: "PGRST301", message: "JWT required" });
    const isLead = me?.role === "lead";
    const fs = filters(url);
    if (req.method === "GET") {
      let rows = S.tasks.filter((t) => (admin || isLead || t.user_id === me.id) && match(t, fs));
      rows = rows.sort((a, b) => (a.task_date + a.start_time < b.task_date + b.start_time ? 1 : -1));
      return reply(rows.map(withProfile));
    }
    if (req.method === "POST") {
      const b = JSON.parse(text);
      const ok = b.user_id === me.id && b.status === (isLead ? "approved" : "pending") && b.end_time > b.start_time && String(b.description).trim() && String(b.customer).trim();
      if (!ok) return json(res, 403, rls);
      const row = { id: `t-${randomUUID().slice(0, 8)}`, lead_note: null, photo_path: null, ...b };
      S.tasks.push(row);
      S.log.push({ op: "insertTask", ...b });
      return json(res, 201);
    }
    if (req.method === "PATCH") {
      const b = JSON.parse(text);
      for (const t of S.tasks.filter((x) => match(x, fs))) {
        const own = t.user_id === me.id && (isLead || ["pending", "rejected"].includes(t.status)) && b.status === (isLead ? "approved" : "pending");
        const review = isLead && t.user_id !== me.id;
        if (own || review) {
          Object.assign(t, b);
          S.log.push({ op: "updateTask", id: t.id, ...b });
        }
      }
      return json(res, 204);
    }
    if (req.method === "DELETE") {
      const before = S.tasks.length;
      S.tasks = S.tasks.filter((t) => !(match(t, fs) && t.user_id === me.id && (isLead || ["pending", "rejected"].includes(t.status))));
      S.log.push({ op: "deleteTask", removed: before - S.tasks.length });
      return json(res, 204);
    }
  }

  // ---- Storage
  let m;
  if (req.method === "POST" && (m = /^\/storage\/v1\/object\/task-photos\/(.+)$/.exec(path))) {
    const p = decodeURIComponent(m[1]);
    if (!me || p.split("/")[0] !== me.id) return json(res, 403, { message: "new row violates row-level security policy", statusCode: "403" });
    S.objects[p] = true;
    S.log.push({ op: "upload", path: p, bytes: raw.length });
    return json(res, 200, { Key: `task-photos/${p}`, Id: randomUUID() });
  }
  if (key === "POST /storage/v1/object/sign/task-photos") {
    const { paths } = JSON.parse(text);
    return json(res, 200, paths.map((p) => ({ path: p, signedURL: `/object/sign/task-photos/${p}?token=t`, error: null })));
  }
  if (req.method === "GET" && path.startsWith("/storage/v1/object/sign/task-photos/")) {
    res.writeHead(200, { "Content-Type": "image/png" });
    return res.end(PNG);
  }
  if (key === "DELETE /storage/v1/object/task-photos") {
    const { prefixes } = JSON.parse(text);
    for (const p of prefixes) delete S.objects[p];
    S.log.push({ op: "removeObjects", prefixes });
    return json(res, 200, prefixes.map((name) => ({ name })));
  }

  json(res, 404, { message: `fake-supabase: unhandled ${key}` });
});

server.listen(54321, () => console.log("fake-supabase on :54321"));
