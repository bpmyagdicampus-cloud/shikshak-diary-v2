// Shared security helpers for Supabase Edge Functions
import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

const DEFAULT_ORIGINS = ["http://localhost:5173", "http://localhost:4173"];

export function corsHeaders(req: Request): Record<string, string> {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowlist = configured.length ? configured : DEFAULT_ORIGINS;
  const origin = req.headers.get("Origin") ?? "";
  const allowedOrigin = allowlist.includes("*")
    ? origin || "*"
    : allowlist.includes(origin)
      ? origin
      : allowlist[0];
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), "Content-Type": "application/json" },
  });
}

/** Modulo-bias-free CSPRNG temporary password generator (min 12 chars) */
export function generateTempPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%";
  const limit = 256 - (256 % chars.length);
  const result: string[] = [];
  while (result.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const b of bytes) {
      if (b < limit) {
        result.push(chars[b % chars.length]);
        if (result.length === length) break;
      }
    }
  }
  return result.join("");
}

/** Verify that department_id belongs to org_id (prevents cross-tenant assignment) */
export async function validateDeptInOrg(
  admin: SupabaseClient,
  deptId: string | null,
  orgId: string,
): Promise<boolean> {
  if (!deptId) return true;
  const { data } = await admin
    .from("departments")
    .select("id")
    .eq("id", deptId)
    .eq("org_id", orgId)
    .maybeSingle();
  return !!data;
}

/** Check whether a user belongs to any other active campus besides orgId */
export async function hasOtherActiveCampus(
  admin: SupabaseClient,
  userId: string,
  orgId: string,
): Promise<boolean> {
  const { count } = await admin
    .from("memberships")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("is_active", true)
    .neq("org_id", orgId);
  return (count ?? 0) > 0;
}

/** Write password_reset event cleanly to unified audit_logs table */
export async function recordPasswordResetAudit(
  admin: SupabaseClient,
  orgId: string,
  actorId: string,
  targetId: string,
): Promise<void> {
  const { error } = await admin.from("audit_logs").insert({
    org_id: orgId,
    user_id: actorId,
    action: "password_reset",
    entity_type: "auth_user",
    entity_id: targetId,
    summary: `Password reset issued for user ${targetId}`,
  });
  if (error) console.error("audit_logs insert failed:", error.message);
}
