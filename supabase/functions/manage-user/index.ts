// Edge Function: user व्यवस्थापन (hardened multi-tenant protection)
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  corsHeaders,
  generateTempPassword,
  hasOtherActiveCampus,
  jsonResponse,
  recordPasswordResetAudit,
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
    const actor = me.user.id;

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const body = await req.json();
    const action = String(body.action ?? "");

    const { data: sa } = await admin.from("platform_roles").select("user_id").eq("user_id", actor).maybeSingle();
    const isSuper = !!sa;

    let orgId = String(body.org_id ?? "");
    let targetId = String(body.user_id ?? "");
    if (action === "set_membership" || action === "delete_membership") {
      const { data: mem } = await admin
        .from("memberships")
        .select("user_id,org_id")
        .eq("id", String(body.membership_id ?? ""))
        .maybeSingle();
      if (!mem) return jsonResponse(req, { error: "सदस्यता भेटिएन / Membership not found" }, 404);
      orgId = mem.org_id;
      targetId = mem.user_id;
    }
    if (!targetId) return jsonResponse(req, { error: "user_id आवश्यक छ" }, 400);

    // अधिकार जाँच
    if (!isSuper) {
      if (!orgId) return jsonResponse(req, { error: "org_id आवश्यक छ" }, 400);
      const { data: am } = await admin
        .from("memberships")
        .select("id")
        .eq("user_id", actor)
        .eq("org_id", orgId)
        .eq("role", "admin")
        .eq("is_active", true)
        .maybeSingle();
      if (!am) return jsonResponse(req, { error: "यो क्याम्पसको admin होइनौ / Not an admin of this campus" }, 403);

      const { data: tm } = await admin
        .from("memberships")
        .select("role")
        .eq("user_id", targetId)
        .eq("org_id", orgId);
      if (!tm?.length) return jsonResponse(req, { error: "यो user यो क्याम्पसको सदस्य होइन" }, 400);
      if ((tm ?? []).some((x) => x.role === "admin")) {
        return jsonResponse(req, { error: "Admin को व्यवस्थापन super admin ले मात्र गर्छ / Only super admin manages admins" }, 403);
      }
      if (action === "set_membership" && body.role === "admin") {
        return jsonResponse(req, { error: "Admin बनाउने अधिकार super admin को हो" }, 403);
      }

      // ग्लोबल खाता परिवर्तनमा multi-tenant सुरक्षा (अन्य क्याम्पसमा सदस्य भए रोक्ने)
      if (action === "update_email" || action === "update_profile" || action === "reset_password") {
        const sharedAcrossCampuses = await hasOtherActiveCampus(admin, targetId, orgId);
        if (sharedAcrossCampuses) {
          return jsonResponse(
            req,
            {
              error:
                "यो प्रयोगकर्ता अन्य क्याम्पसमा पनि सक्रिय छन्। ग्लोबल खाता परिवर्तन super admin ले मात्र गर्न सक्छ। / User belongs to multiple campuses; only super admin can modify global account details.",
            },
            403,
          );
        }
      }
    }

    if (action === "update_profile") {
      const fullName = String(body.full_name ?? "").trim();
      if (!fullName) return jsonResponse(req, { error: "नाम आवश्यक छ" }, 400);
      const { error } = await admin
        .from("profiles")
        .update({ full_name: fullName, phone: String(body.phone ?? "").trim() || null })
        .eq("id", targetId);
      if (error) return jsonResponse(req, { error: error.message }, 400);
      return jsonResponse(req, { ok: true });
    }

    if (action === "update_email") {
      const email = String(body.email ?? "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return jsonResponse(req, { error: "इमेल मान्य छैन" }, 400);
      const { error } = await admin.auth.admin.updateUserById(targetId, { email, email_confirm: true });
      if (error) return jsonResponse(req, { error: error.message }, 400);
      await admin.from("profiles").update({ email }).eq("id", targetId);
      return jsonResponse(req, { ok: true });
    }

    if (action === "set_membership") {
      const patch: Record<string, unknown> = {};
      if (body.role !== undefined) {
        if (!ROLES.includes(String(body.role))) return jsonResponse(req, { error: "भूमिका मिलेन" }, 400);
        patch.role = body.role;
      }
      if (body.department_id !== undefined) {
        const nextDept = body.department_id ? String(body.department_id) : null;
        const ok = await validateDeptInOrg(admin, nextDept, orgId);
        if (!ok) return jsonResponse(req, { error: "यो विभाग छानिएको क्याम्पसको होइन" }, 400);
        patch.department_id = nextDept;
      }
      if (body.is_active !== undefined) patch.is_active = !!body.is_active;
      const { error } = await admin.from("memberships").update(patch).eq("id", String(body.membership_id));
      if (error) return jsonResponse(req, { error: error.message }, 400);
      await syncLogin(admin, targetId);
      return jsonResponse(req, { ok: true });
    }

    if (action === "toggle_campus") {
      const { error } = await admin
        .from("memberships")
        .update({ is_active: !!body.is_active })
        .eq("user_id", targetId)
        .eq("org_id", orgId);
      if (error) return jsonResponse(req, { error: error.message }, 400);
      await syncLogin(admin, targetId);
      return jsonResponse(req, { ok: true });
    }

    if (action === "reset_password") {
      const password = generateTempPassword(12);
      const { error } = await admin.auth.admin.updateUserById(targetId, { password });
      if (error) return jsonResponse(req, { error: error.message }, 400);
      await admin.from("profiles").update({ must_change_password: true }).eq("id", targetId);
      if (orgId) await recordPasswordResetAudit(admin, orgId, actor, targetId);
      return jsonResponse(req, { ok: true, temporary_password: password });
    }

    if (action === "delete_membership") {
      // यही क्याम्पस (org_id) भित्र मात्र प्रयोग जाँच गर्ने
      const { count: used } = await admin
        .from("class_subjects")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("teacher_user_id", targetId);
      const { count: diary } = await admin
        .from("diary_entries")
        .select("id", { count: "exact", head: true })
        .eq("org_id", orgId)
        .eq("teacher_user_id", targetId);
      if ((used ?? 0) > 0 || (diary ?? 0) > 0) {
        return jsonResponse(
          req,
          { error: "यो user का कक्षा-विषय वा डायरी छन्। पहिले निष्क्रिय गर्नुहोस्। / Has classes or diary; deactivate instead." },
          400,
        );
      }
      const { error } = await admin.from("memberships").delete().eq("id", String(body.membership_id));
      if (error) return jsonResponse(req, { error: error.message }, 400);
      const { count: left } = await admin
        .from("memberships")
        .select("id", { count: "exact", head: true })
        .eq("user_id", targetId);
      const { data: sa2 } = await admin.from("platform_roles").select("user_id").eq("user_id", targetId).maybeSingle();
      if ((left ?? 0) === 0 && !sa2) await admin.auth.admin.deleteUser(targetId);
      return jsonResponse(req, { ok: true });
    }

    return jsonResponse(req, { error: "अज्ञात कार्य / Unknown action" }, 400);
  } catch (e) {
    return jsonResponse(req, { error: String(e) }, 500);
  }
});

async function syncLogin(admin: ReturnType<typeof createClient>, userId: string) {
  const { count } = await admin
    .from("memberships")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_active", true);
  const { data: sa } = await admin.from("platform_roles").select("user_id").eq("user_id", userId).maybeSingle();
  const active = (count ?? 0) > 0 || !!sa;
  await admin.auth.admin.updateUserById(userId, { ban_duration: active ? "none" : "876000h" });
}
