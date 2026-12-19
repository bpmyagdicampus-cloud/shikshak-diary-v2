// Supabase Edge Function: नयाँ user बनाएर क्याम्पसमा सदस्यता दिने (hardened).
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  corsHeaders,
  generateTempPassword,
  jsonResponse,
  validateDeptInOrg,
} from "../_shared/security.ts";

const ROLES = ["admin", "department_head", "teacher", "student"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(req) });
  if (req.method !== "POST") return jsonResponse(req, { error: "Method not allowed" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const caller = createClient(url, anon, {
      global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    });
    const { data: me, error: meErr } = await caller.auth.getUser();
    if (meErr || !me.user) return jsonResponse(req, { error: "Unauthorized" }, 401);

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });

    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const fullName = String(body.full_name ?? "").trim();
    const phone = String(body.phone ?? "").trim() || null;
    const role = String(body.role ?? "");
    const orgId = String(body.org_id ?? "");
    const deptId = body.department_id ? String(body.department_id) : null;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse(req, { error: "इमेल मान्य छैन / Invalid email" }, 400);
    if (!fullName) return jsonResponse(req, { error: "नाम आवश्यक छ / Name is required" }, 400);
    if (!ROLES.includes(role)) return jsonResponse(req, { error: "भूमिका मिलेन / Invalid role" }, 400);
    if (!orgId) return jsonResponse(req, { error: "क्याम्पस छनोट गर्नुहोस् / Select a campus" }, 400);
    if ((role === "department_head" || role === "teacher") && !deptId) {
      return jsonResponse(req, { error: "विभाग अनिवार्य छ / Department is required" }, 400);
    }

    // अधिकार जाँच
    const { data: sa } = await admin.from("platform_roles").select("user_id").eq("user_id", me.user.id).maybeSingle();
    const isSuper = !!sa;
    if (!isSuper) {
      const { data: m } = await admin
        .from("memberships")
        .select("id")
        .eq("user_id", me.user.id)
        .eq("org_id", orgId)
        .eq("role", "admin")
        .eq("is_active", true)
        .maybeSingle();
      if (!m) return jsonResponse(req, { error: "यो क्याम्पसको admin होइनौ / Not an admin of this campus" }, 403);
      if (role === "admin") {
        return jsonResponse(req, { error: "Admin सिर्फ super admin ले बनाउँछ / Only super admin can create admins" }, 403);
      }
    }

    // विभाग त्यही क्याम्पसको हो कि जाँच (cross-tenant protection)
    const deptOk = await validateDeptInOrg(admin, deptId, orgId);
    if (!deptOk) {
      return jsonResponse(req, { error: "यो विभाग छानिएको क्याम्पसको होइन / Department does not belong to this campus" }, 400);
    }

    const givenPw = String(body.password ?? "").trim();
    if (givenPw && givenPw.length < 8) {
      return jsonResponse(req, { error: "पासवर्ड कम्तीमा ८ अक्षरको हुनुपर्छ / Password must be at least 8 characters" }, 400);
    }
    const password = givenPw || generateTempPassword(12);

    // स्केलेबल email खोज (RPC — १,००० user सीमा छैन)
    const { data: foundId, error: rpcErr } = await admin.rpc("find_user_id_by_email", { p_email: email });
    if (rpcErr) return jsonResponse(req, { error: `User खोज्न सकिएन: ${rpcErr.message}` }, 500);

    let userId: string | null = foundId ? String(foundId) : null;
    let created = false;

    if (!userId) {
      const { data: newUser, error: cErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (cErr || !newUser?.user) {
        return jsonResponse(req, { error: `User बनाउन सकिएन: ${cErr?.message ?? "unknown error"}` }, 400);
      }
      userId = newUser.user.id;
      created = true;
    }

    // नयाँ user भए मात्र profile सिर्जना गर्ने (पुरानो user को ग्लोबल प्रोफाइल ओभरराइट हुँदैन)
    if (created) {
      const { error: pErr } = await admin
        .from("profiles")
        .upsert({ id: userId, full_name: fullName, email, phone }, { onConflict: "id" });
      if (pErr) return jsonResponse(req, { error: `Profile: ${pErr.message}` }, 400);
    }

    const { error: mErr } = await admin.from("memberships").insert({
      user_id: userId,
      org_id: orgId,
      role,
      department_id: deptId,
    });
    if (mErr) return jsonResponse(req, { error: `सदस्यता: ${mErr.message}` }, 400);

    return jsonResponse(req, {
      ok: true,
      user_id: userId,
      created,
      temporary_password: created ? password : null,
    });
  } catch (e) {
    return jsonResponse(req, { error: String(e) }, 500);
  }
});
