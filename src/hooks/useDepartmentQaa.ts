import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export type DeptRecordType = "admin_task" | "meeting" | "qaa_evidence" | "audit" | "improvement";
export type DeptRecordPriority = "low" | "medium" | "high";
export type DeptRecordStatus = "pending" | "in_progress" | "completed" | "archived";

export interface DeptOption {
  id: string;
  name: string;
  nameEn: string | null;
}

export interface DeptQualityRow {
  id: string;
  orgId: string;
  departmentId: string;
  recordType: DeptRecordType;
  recordDate: string;
  dueDate: string | null;
  title: string;
  description: string;
  outcome: string;
  priority: DeptRecordPriority;
  status: DeptRecordStatus;
  isActive: boolean;
  createdAt: string;
}

export interface DeptQualityDraft {
  departmentId: string;
  recordType: DeptRecordType;
  recordDate: string;
  dueDate: string;
  title: string;
  description: string;
  outcome: string;
  priority: DeptRecordPriority;
}

interface RawRow {
  id: string;
  org_id: string;
  department_id: string;
  record_type: DeptRecordType;
  record_date: string;
  due_date: string | null;
  title: string;
  description: string;
  outcome: string;
  priority: DeptRecordPriority;
  status: DeptRecordStatus;
  created_at: string;
}

export function useDepartmentQaa() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [rows, setRows] = useState<DeptQualityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setDepartments([]);
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [deptRes, recRes] = await Promise.all([
        supabase.from("departments").select("id,name,name_en").eq("org_id", orgId).is("archived_at", null).order("name"),
        supabase
          .from("department_quality_records")
          .select("*")
          .eq("org_id", orgId)
          .order("record_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(300),
      ]);
      if (deptRes.error) throw deptRes.error;
      if (recRes.error) throw recRes.error;

      setDepartments(
        asRows<{ id: string; name: string; name_en: string | null }>(deptRes.data).map((d) => ({
          id: d.id,
          name: d.name,
          nameEn: d.name_en,
        })),
      );
      setRows(
        asRows<RawRow>(recRes.data).map((r) => ({
          id: r.id,
          orgId: r.org_id,
          departmentId: r.department_id,
          recordType: r.record_type,
          recordDate: r.record_date,
          dueDate: r.due_date,
          title: r.title,
          description: r.description,
          outcome: r.outcome,
          priority: r.priority,
          status: r.status,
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

  const addRecord = async (d: DeptQualityDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("department_quality_records").insert({
      org_id: orgId,
      department_id: d.departmentId,
      created_by: userId,
      record_type: d.recordType,
      record_date: d.recordDate,
      due_date: d.dueDate || null,
      title: d.title.trim(),
      description: d.description.trim(),
      outcome: d.outcome.trim(),
      priority: d.priority,
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const updateStatus = async (id: string, status: DeptRecordStatus, outcome?: string): Promise<string | null> => {
    const patch: Record<string, unknown> = { status };
    if (outcome !== undefined) patch.outcome = outcome.trim();
    const { error: err } = await supabase.from("department_quality_records").update(patch).eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const removeRecord = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("department_quality_records").delete().eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  return { departments, rows, loading, error, reload, addRecord, updateStatus, removeRecord };
}
