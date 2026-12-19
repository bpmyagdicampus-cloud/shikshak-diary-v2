import { supabase } from "./supabase";
import { useAuthStore } from "./store";

/**
 * हल्का audit helper: मुख्य कार्यको लागि एक लाइन लगाउन।
 * - असफल भए पनि मुख्य कार्य रोकिँदैन (console मा मात्र)।
 * - Summary मा व्यक्तिगत/संवेदनशील डाटा नराख्नु (केवल ID र छोटो वर्णन)।
 */

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "submit"
  | "approve"
  | "import"
  | "sqc_set"
  | "login_request"
  | "password_reset"
  | "resolve"
  | "status_change";

export type AuditEntity =
  | "diary"
  | "course_unit"
  | "lesson_plan"
  | "student"
  | "member"
  | "auth_user"
  | "sqc_log"
  | "sqc_issue"
  | "department_quality"
  | "leave_request"
  | "report_submission"
  | "budget_line"
  | "campus_notice"
  | "department_supervision";

export interface AuditEvent {
  action: AuditAction;
  entityType: AuditEntity;
  entityId?: string | null;
  summary: string;
}

export async function logAudit(e: AuditEvent): Promise<void> {
  try {
    const st = useAuthStore.getState();
    const orgId = st.currentCampusId;
    const userId = st.session?.user.id;
    if (!orgId || !userId) return;
    const { error } = await supabase.from("audit_logs").insert({
      org_id: orgId,
      user_id: userId,
      action: e.action,
      entity_type: e.entityType,
      entity_id: e.entityId ?? null,
      summary: e.summary.slice(0, 300),
    });
    if (error) console.warn("audit insert failed:", error.message);
  } catch (err) {
    console.warn("audit error:", err);
  }
}
