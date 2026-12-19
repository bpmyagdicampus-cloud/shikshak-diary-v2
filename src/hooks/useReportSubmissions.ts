import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore, selectCurrentMemberships } from "../lib/store";
import { asRows } from "../lib/crud";

export type SubmissionKind = "monthly" | "daily" | "annual";
export type SubmissionStatus = "submitted" | "returned" | "approved";

export interface ReportSubmissionRow {
  id: string;
  orgId: string;
  departmentId: string | null;
  teacherUserId: string;
  kind: SubmissionKind;
  periodKey: string;
  snapshot: Record<string, unknown>;
  status: SubmissionStatus;
  submittedAt: string;
  respondedAt: string | null;
  responseNote: string;
  isActive: boolean;
}

interface RawRow {
  id: string;
  org_id: string;
  department_id: string | null;
  teacher_user_id: string;
  kind: SubmissionKind;
  period_key: string;
  snapshot: Record<string, unknown>;
  status: SubmissionStatus;
  submitted_at: string;
  responded_at: string | null;
  response_note: string;
}

export function useReportSubmissions() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const profileName = useAuthStore((s) => s.profile?.fullName ?? "");
  const memberships = useAuthStore((s) => selectCurrentMemberships(s));
  const defaultDeptId = memberships.find((m) => m.departmentId)?.departmentId ?? null;

  const [rows, setRows] = useState<ReportSubmissionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from("report_submissions")
        .select("*")
        .eq("org_id", orgId)
        .order("submitted_at", { ascending: false })
        .limit(200);
      if (err) throw err;
      setRows(
        asRows<RawRow>(data).map((r) => ({
          id: r.id,
          orgId: r.org_id,
          departmentId: r.department_id,
          teacherUserId: r.teacher_user_id,
          kind: r.kind,
          periodKey: r.period_key,
          snapshot: r.snapshot ?? {},
          status: r.status,
          submittedAt: r.submitted_at,
          respondedAt: r.responded_at,
          responseNote: r.response_note,
          isActive: (r as { is_active?: boolean }).is_active !== false,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const submitReport = async (
    kind: SubmissionKind,
    periodKey: string,
    summary: Record<string, unknown>,
  ): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const existing = rows.find((r) => r.teacherUserId === userId && r.kind === kind && r.periodKey === periodKey);
    const snapshot = { ...summary, teacher_name: profileName };

    if (existing) {
      if (existing.status === "submitted") return "Already submitted and awaiting review";
      if (existing.status === "approved") return "Already approved";
      const { error: err } = await supabase
        .from("report_submissions")
        .update({ snapshot, status: "submitted", submitted_at: new Date().toISOString() })
        .eq("id", existing.id);
      if (err) return err.message;
    } else {
      const { error: err } = await supabase.from("report_submissions").insert({
        org_id: orgId,
        department_id: defaultDeptId,
        teacher_user_id: userId,
        kind,
        period_key: periodKey,
        snapshot,
        status: "submitted",
      });
      if (err) return err.message;
    }
    await reload();
    return null;
  };

  const respondSubmission = async (
    id: string,
    status: "approved" | "returned",
    responseNote: string,
  ): Promise<string | null> => {
    if (!userId) return "Not signed in";
    const { error: err } = await supabase
      .from("report_submissions")
      .update({
        status,
        response_note: responseNote.trim(),
        responded_by: userId,
        responded_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  return { rows, loading, error, reload, submitReport, respondSubmission, currentUserId: userId };
}
