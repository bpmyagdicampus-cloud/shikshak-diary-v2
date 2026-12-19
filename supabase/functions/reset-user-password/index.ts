// Edge Function: admin/super admin ले user को पासवर्ड रिसेट गर्छ (hardened).
import { createClient } from "jsr:@supabase/supabase-js@2";
import {
  corsHeaders,
  generateTempPassword,
  hasOtherActiveCampus,
  jsonResponse,
  recordPasswordResetAudit,
} from "../_shared/security.ts";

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
    const targetId = String(body.user_id ?? "");
    const orgId = String(body.org_id ?? "");
    if (!targetId || !orgId) return jsonResponse(req, { error: "user_id र org_id आवश्यक छ" }, 400);

    const { data: tm } = await admin
      .from("memberships")
      .select("role")
      .eq("user_id", targetId)
      .eq("org_id", orgId)
      .eq("is_active", true);
    const targetRoles = (tm ?? []).map((x) => x.role as string);
    if (!targetRoles.length) return jsonResponse(req, { error: "यो user यो क्याम्पसको सदस्य होइन" }, 400);

    const { data: sa } = await admin.from("platform_roles").select("user_id").eq("user_id", me.user.id).maybeSingle();
    const isSuper = !!sa;
    if (!isSuper) {
      const { data: am } = await admin
        .from("memberships")
        .select("id")
        .eq("user_id", me.user.id)
        .eq("org_id", orgId)
        .eq("role", "admin")
        .eq("is_active", true)
        .maybeSingle();
      if (!am) return jsonResponse(req, { error: "यो क्याम्पसको admin होइनौ" }, 403);
      if (targetRoles.includes("admin")) {
        return jsonResponse(req, { error: "Admin को पासवर्ड super admin ले मात्र रिसेट गर्छ" }, 403);
      }
      if (await hasOtherActiveCampus(admin, targetId, orgId)) {
        return jsonResponse(
          req,
          { error: "यो प्रयोगकर्ता अन्य क्याम्पसमा पनि सक्रिय छन्। पासवर्ड रिसेट super admin ले मात्र गर्न सक्छ।" },
          403,
        );
      }
    }

    const password = generateTempPassword(12);
    const { error: uErr } = await admin.auth.admin.updateUserById(targetId, { password });
    if (uErr) return jsonResponse(req, { error: uErr.message }, 400);

    await admin.from("profiles").update({ must_change_password: true }).eq("id", targetId);
    await recordPasswordResetAudit(admin, orgId, me.user.id, targetId);

    return jsonResponse(req, { ok: true, temporary_password: password });
  } catch (e) {
    return jsonResponse(req, { error: String(e) }, 500);
  }
});
