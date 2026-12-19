import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export type TeacherStatus = "taught" | "not_taught" | "substitute" | "holiday" | "cancelled";
export type SqcIssueCategory = "teaching" | "punctuality" | "syllabus" | "resources" | "environment" | "other";
export type SqcIssuePriority = "low" | "medium" | "high";
export type SqcIssueStatus = "open" | "in_review" | "resolved" | "rejected";

export interface SqcClassOption {
  classSubjectId: string;
  sectionId: string;
  label: string;
}

export interface SqcLogRow {
  id: string;
  orgId: string;
  classSubjectId: string;
  sectionId: string;
  reporterUserId: string;
  logDate: string;
  periodNo: number;
  teacherStatus: TeacherStatus;
  scheduledStart: string | null;
  actualArrival: string | null;
  actualDeparture: string | null;
  topicCovered: string;
  creativeActivities: string;
  qualityRating: number | null;
  remarks: string;
  isActive: boolean;
  createdAt: string;
}

export interface SqcIssueRow {
  id: string;
  orgId: string;
  classSubjectId: string | null;
  sectionId: string | null;
  reporterUserId: string;
  category: SqcIssueCategory;
  priority: SqcIssuePriority;
  title: string;
  description: string;
  requestedSolution: string;
  status: SqcIssueStatus;
  resolutionNote: string;
  resolvedAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface SqcLogDraft {
  classSubjectId: string;
  sectionId: string;
  logDate: string;
  periodNo: number;
  teacherStatus: TeacherStatus;
  scheduledStart: string;
  actualArrival: string;
  actualDeparture: string;
  topicCovered: string;
  creativeActivities: string;
  qualityRating: number;
  remarks: string;
}

export interface SqcIssueDraft {
  classSubjectId: string;
  sectionId: string;
  category: SqcIssueCategory;
  priority: SqcIssuePriority;
  title: string;
  description: string;
  requestedSolution: string;
}

interface RawSqcLog {
  id: string;
  org_id: string;
  class_subject_id: string;
  section_id: string;
  reporter_user_id: string;
  log_date: string;
  period_no: number;
  teacher_status: TeacherStatus;
  scheduled_start: string | null;
  actual_arrival: string | null;
  actual_departure: string | null;
  topic_covered: string;
  creative_activities: string;
  quality_rating: number | null;
  remarks: string;
  created_at: string;
}

interface RawSqcIssue {
  id: string;
  org_id: string;
  class_subject_id: string | null;
  section_id: string | null;
  reporter_user_id: string;
  category: SqcIssueCategory;
  priority: SqcIssuePriority;
  title: string;
  description: string;
  requested_solution: string;
  status: SqcIssueStatus;
  resolution_note: string;
  resolved_at: string | null;
  created_at: string;
}

export function useSqc() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [logs, setLogs] = useState<SqcLogRow[]>([]);
  const [issues, setIssues] = useState<SqcIssueRow[]>([]);
  const [options, setOptions] = useState<SqcClassOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setLogs([]);
      setIssues([]);
      setOptions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [logsRes, issuesRes, csRes, secRes] = await Promise.all([
        supabase
          .from("sqc_logs")
          .select("*")
          .eq("org_id", orgId)
          .order("log_date", { ascending: false })
          .order("period_no", { ascending: true })
          .limit(300),
        supabase
          .from("sqc_issues")
          .select("*")
          .eq("org_id", orgId)
          .order("created_at", { ascending: false })
          .limit(200),
        supabase
          .from("class_subjects")
          .select("id,class_id,classes(name),subjects(name)")
          .eq("org_id", orgId)
          .is("archived_at", null),
        supabase
          .from("sections")
          .select("id,class_id,name")
          .eq("org_id", orgId)
          .is("archived_at", null),
      ]);

      if (logsRes.error) throw logsRes.error;
      if (issuesRes.error) throw issuesRes.error;

      setLogs(
        asRows<RawSqcLog>(logsRes.data).map((r) => ({
          id: r.id,
          orgId: r.org_id,
          classSubjectId: r.class_subject_id,
          sectionId: r.section_id,
          reporterUserId: r.reporter_user_id,
          logDate: r.log_date,
          periodNo: r.period_no,
          teacherStatus: r.teacher_status,
          scheduledStart: r.scheduled_start,
          actualArrival: r.actual_arrival,
          actualDeparture: r.actual_departure,
          topicCovered: r.topic_covered,
          creativeActivities: r.creative_activities,
          qualityRating: r.quality_rating,
          remarks: r.remarks,
          isActive: (r as { is_active?: boolean }).is_active !== false,
          isActive: (r as { is_active?: boolean }).is_active !== false,
          createdAt: r.created_at,
        })),
      );

      setIssues(
        asRows<RawSqcIssue>(issuesRes.data).map((r) => ({
          id: r.id,
          orgId: r.org_id,
          classSubjectId: r.class_subject_id,
          sectionId: r.section_id,
          reporterUserId: r.reporter_user_id,
          category: r.category,
          priority: r.priority,
          title: r.title,
          description: r.description,
          requestedSolution: r.requested_solution,
          status: r.status,
          resolutionNote: r.resolution_note,
          resolvedAt: r.resolved_at,
          createdAt: r.created_at,
        })),
      );

      const sectionsByClass = new Map<string, { id: string; name: string }[]>();
      asRows<{ id: string; class_id: string; name: string }>(secRes.data).forEach((s) => {
        const list = sectionsByClass.get(s.class_id) ?? [];
        list.push({ id: s.id, name: s.name });
        sectionsByClass.set(s.class_id, list);
      });

      const opts: SqcClassOption[] = [];
      asRows<{
        id: string;
        class_id: string;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string } | { name: string }[] | null;
      }>(csRes.data).forEach((cs) => {
        const clsName = Array.isArray(cs.classes) ? cs.classes[0]?.name ?? "" : cs.classes?.name ?? "";
        const subName = Array.isArray(cs.subjects) ? cs.subjects[0]?.name ?? "" : cs.subjects?.name ?? "";
        const secs = sectionsByClass.get(cs.class_id) ?? [];
        secs.forEach((sec) => {
          opts.push({
            classSubjectId: cs.id,
            sectionId: sec.id,
            label: `${clsName} (${sec.name}) · ${subName}`,
          });
        });
      });
      setOptions(opts);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addLog = async (d: SqcLogDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("sqc_logs").insert({
      org_id: orgId,
      class_subject_id: d.classSubjectId,
      section_id: d.sectionId,
      reporter_user_id: userId,
      log_date: d.logDate,
      period_no: d.periodNo,
      teacher_status: d.teacherStatus,
      scheduled_start: d.scheduledStart || null,
      actual_arrival: d.actualArrival || null,
      actual_departure: d.actualDeparture || null,
      topic_covered: d.topicCovered.trim(),
      creative_activities: d.creativeActivities.trim(),
      quality_rating: d.qualityRating || null,
      remarks: d.remarks.trim(),
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const addIssue = async (d: SqcIssueDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("sqc_issues").insert({
      org_id: orgId,
      class_subject_id: d.classSubjectId || null,
      section_id: d.sectionId || null,
      reporter_user_id: userId,
      category: d.category,
      priority: d.priority,
      title: d.title.trim(),
      description: d.description.trim(),
      requested_solution: d.requestedSolution.trim(),
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const updateIssueStatus = async (
    id: string,
    status: SqcIssueStatus,
    resolutionNote: string,
  ): Promise<string | null> => {
    if (!userId) return "Not signed in";
    const { error: err } = await supabase
      .from("sqc_issues")
      .update({
        status,
        resolution_note: resolutionNote.trim(),
        resolved_by: status === "resolved" || status === "rejected" ? userId : null,
        resolved_at: status === "resolved" || status === "rejected" ? new Date().toISOString() : null,
      })
      .eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  return { logs, issues, options, loading, error, reload, addLog, addIssue, updateIssueStatus };
}
