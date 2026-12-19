import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore, selectCurrentMemberships } from "../lib/store";
import { asRows } from "../lib/crud";

export type LeaveType = "casual" | "sick" | "official" | "academic" | "other";
export type LeaveStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface LeaveRow {
  id: string;
  orgId: string;
  departmentId: string | null;
  userId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  substituteNote: string;
  status: LeaveStatus;
  decisionNote: string;
  decidedAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface LeaveDraft {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  substituteNote: string;
}

interface RawLeave {
  id: string;
  org_id: string;
  department_id: string | null;
  user_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string;
  substitute_note: string;
  status: LeaveStatus;
  decision_note: string;
  decided_at: string | null;
  created_at: string;
}

export function useLeaveRequests() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const memberships = useAuthStore((s) => selectCurrentMemberships(s));
  const defaultDeptId = memberships.find((m) => m.departmentId)?.departmentId ?? null;

  const [rows, setRows] = useState<LeaveRow[]>([]);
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
        .from("leave_requests")
        .select("*")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (err) throw err;
      setRows(
        asRows<RawLeave>(data).map((r) => ({
          id: r.id,
          orgId: r.org_id,
          departmentId: r.department_id,
          userId: r.user_id,
          leaveType: r.leave_type,
          startDate: r.start_date,
          endDate: r.end_date,
          reason: r.reason,
          substituteNote: r.substitute_note,
          status: r.status,
          decisionNote: r.decision_note,
          decidedAt: r.decided_at,
          isActive: (r as { is_active?: boolean }).is_active !== false,
          createdAt: r.created_at,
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

  const submitLeave = async (d: LeaveDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("leave_requests").insert({
      org_id: orgId,
      department_id: defaultDeptId,
      user_id: userId,
      leave_type: d.leaveType,
      start_date: d.startDate,
      end_date: d.endDate,
      reason: d.reason.trim(),
      substitute_note: d.substituteNote.trim(),
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const decideLeave = async (id: string, status: LeaveStatus, decisionNote: string): Promise<string | null> => {
    if (!userId) return "Not signed in";
    const { error: err } = await supabase
      .from("leave_requests")
      .update({
        status,
        decision_note: decisionNote.trim(),
        decided_by: status === "approved" || status === "rejected" ? userId : null,
        decided_at: status === "approved" || status === "rejected" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  return { rows, loading, error, reload, submitLeave, decideLeave, currentUserId: userId };
}
