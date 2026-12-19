import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export type NoticeSeverity = "info" | "warning" | "urgent";
export type NoticeType = "general" | "urgent" | "holiday" | "exam" | "warning";
export type NoticeAudience = "all" | "department" | "students";
export type NoticeFrequency = "once" | "daily" | "always";

export interface CampusNoticeRow {
  id: string;
  title: string;
  body: string;
  severity: NoticeSeverity;
  noticeType: NoticeType;
  audience: NoticeAudience;
  targetDepartmentId: string | null;
  frequency: NoticeFrequency;
  startsOn: string;
  endsOn: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface NoticeDraft {
  title: string;
  body: string;
  noticeType: NoticeType;
  audience: NoticeAudience;
  targetDepartmentId: string;
  frequency: NoticeFrequency;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
}

export const NOTICE_TYPE_META: Record<
  NoticeType,
  { ne: string; en: string; headerGradient: string; badgeClass: string; severity: NoticeSeverity }
> = {
  general: {
    ne: "सामान्य सूचना",
    en: "General notice",
    headerGradient: "from-indigo-600 via-violet-600 to-purple-600",
    badgeClass: "bg-violet-100 text-violet-800 border-violet-200",
    severity: "info",
  },
  holiday: {
    ne: "बिदा सम्बन्धी",
    en: "Holiday notice",
    headerGradient: "from-emerald-600 via-teal-600 to-cyan-600",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    severity: "info",
  },
  exam: {
    ne: "परीक्षा सम्बन्धी",
    en: "Exam notice",
    headerGradient: "from-blue-600 via-indigo-600 to-sky-600",
    badgeClass: "bg-blue-100 text-blue-800 border-blue-200",
    severity: "warning",
  },
  warning: {
    ne: "ध्यानाकर्षण",
    en: "Warning notice",
    headerGradient: "from-amber-500 via-orange-500 to-amber-600",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    severity: "warning",
  },
  urgent: {
    ne: "अति जरुरी",
    en: "Urgent notice",
    headerGradient: "from-rose-600 via-red-600 to-orange-600",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    severity: "urgent",
  },
};

export function useCampusNotices() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [rows, setRows] = useState<CampusNoticeRow[]>([]);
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
        .from("campus_notices")
        .select("*")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (err) throw err;
      setRows(
        asRows<{
          id: string;
          title: string;
          body: string;
          severity: NoticeSeverity;
          notice_type?: NoticeType;
          audience?: NoticeAudience;
          target_department_id?: string | null;
          frequency?: NoticeFrequency;
          starts_on: string;
          ends_on: string | null;
          is_active: boolean;
          created_at: string;
        }>(data).map((r) => ({
          id: r.id,
          title: r.title,
          body: r.body,
          severity: r.severity,
          noticeType: r.notice_type ?? (r.severity === "urgent" ? "urgent" : r.severity === "warning" ? "warning" : "general"),
          audience: r.audience ?? "all",
          targetDepartmentId: r.target_department_id ?? null,
          frequency: r.frequency ?? "once",
          startsOn: r.starts_on,
          endsOn: r.ends_on,
          isActive: r.is_active,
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

  const addNotice = async (d: NoticeDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const meta = NOTICE_TYPE_META[d.noticeType];
    const targetRoles =
      d.audience === "students" ? ["student"] : ["admin", "department_head", "teacher", "student"];
    const { error: err } = await supabase.from("campus_notices").insert({
      org_id: orgId,
      title: d.title.trim(),
      body: d.body.trim(),
      severity: meta.severity,
      notice_type: d.noticeType,
      audience: d.audience,
      target_department_id: d.audience === "department" && d.targetDepartmentId ? d.targetDepartmentId : null,
      frequency: d.frequency,
      target_roles: targetRoles,
      starts_on: d.startsOn,
      ends_on: d.endsOn || null,
      is_active: d.isActive,
      created_by: userId,
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const updateNotice = async (id: string, d: NoticeDraft): Promise<string | null> => {
    const meta = NOTICE_TYPE_META[d.noticeType];
    const targetRoles =
      d.audience === "students" ? ["student"] : ["admin", "department_head", "teacher", "student"];
    const { error: err } = await supabase
      .from("campus_notices")
      .update({
        title: d.title.trim(),
        body: d.body.trim(),
        severity: meta.severity,
        notice_type: d.noticeType,
        audience: d.audience,
        target_department_id: d.audience === "department" && d.targetDepartmentId ? d.targetDepartmentId : null,
        frequency: d.frequency,
        target_roles: targetRoles,
        starts_on: d.startsOn,
        ends_on: d.endsOn || null,
        is_active: d.isActive,
      })
      .eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const toggleNotice = async (id: string, isActive: boolean): Promise<string | null> => {
    const { error: err } = await supabase.from("campus_notices").update({ is_active: isActive }).eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const removeNotice = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("campus_notices").delete().eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  return { rows, loading, error, reload, addNotice, updateNotice, toggleNotice, removeNotice };
}
