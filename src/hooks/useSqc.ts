import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { entryMatchesDay } from "../lib/routineDays";
import { parseSlotSpan } from "../lib/routineHelpers";

export type TeacherStatus = "taught" | "not_taught" | "substitute" | "holiday" | "cancelled";
export type SqcIssueCategory = "teaching" | "punctuality" | "syllabus" | "resources" | "environment" | "other";
export type SqcIssuePriority = "low" | "medium" | "high";
export type SqcIssueStatus = "open" | "in_review" | "resolved" | "rejected";
export type SqcAdminStatus = "pending" | "noted" | "action_taken" | "resolved";

export interface SqcClassItem {
  id: string;
  name: string;
}

export interface SqcClassOption {
  classSubjectId: string;
  sectionId: string;
  classId: string;
  className: string;
  sectionName: string;
  subjectName: string;
  teacherUserId: string | null;
  teacherName: string;
  label: string;
}

export interface SqcPeriodTimeRow {
  id: string;
  orgId: string;
  classId: string | null;
  periodNo: number;
  startTime: string;
  endTime: string;
}

export interface RoutinePeriodCard {
  rowId: string;
  slotId: string;
  periodNo: number;
  classId: string | null;
  sectionId: string | null;
  classSubjectId: string | null;
  yearLabel: string;
  groupLabel: string;
  timeRange: string;
  start24: string;
  end24: string;
  subjectName: string;
  codeNo: string;
  roomNo: string;
  teacherName: string;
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
  scheduledEnd: string | null;
  actualArrival: string | null;
  actualDeparture: string | null;
  presentStudents: number | null;
  totalStudents: number | null;
  topicCovered: string;
  creativeActivities: string;
  qualityRating: number | null;
  remarks: string;
  issueNote: string;
  adminResponse: string;
  responsiblePerson: string;
  actionTaken: string;
  adminStatus: SqcAdminStatus;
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
  scheduledEnd?: string;
  actualArrival: string;
  actualDeparture: string;
  presentStudents?: number | null;
  totalStudents?: number | null;
  topicCovered: string;
  creativeActivities: string;
  qualityRating: number;
  remarks: string;
  issueNote?: string;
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

export interface SqcResponsePayload {
  adminStatus: SqcAdminStatus;
  responsiblePerson: string;
  adminResponse: string;
  actionTaken: string;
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
  scheduled_end?: string | null;
  actual_arrival: string | null;
  actual_departure: string | null;
  present_students?: number | null;
  total_students?: number | null;
  topic_covered: string;
  creative_activities: string;
  quality_rating: number | null;
  remarks: string;
  issue_note?: string | null;
  admin_response?: string | null;
  responsible_person?: string | null;
  action_taken?: string | null;
  admin_status?: SqcAdminStatus | null;
  is_active?: boolean;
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
  is_active?: boolean;
  created_at: string;
}

export function useSqc() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [logs, setLogs] = useState<SqcLogRow[]>([]);
  const [issues, setIssues] = useState<SqcIssueRow[]>([]);
  const [options, setOptions] = useState<SqcClassOption[]>([]);
  const [classes, setClasses] = useState<SqcClassItem[]>([]);
  const [periodTimes, setPeriodTimes] = useState<SqcPeriodTimeRow[]>([]);
  const [routineCards, setRoutineCards] = useState<RoutinePeriodCard[]>([]);
  const [periodTableReady, setPeriodTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setLogs([]);
      setIssues([]);
      setOptions([]);
      setClasses([]);
      setPeriodTimes([]);
      setRoutineCards([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [logsRes, issuesRes, csRes, secRes, clsRes, ptRes, rtRes] = await Promise.all([
        supabase
          .from("sqc_logs")
          .select("*")
          .eq("org_id", orgId)
          .order("log_date", { ascending: false })
          .order("period_no", { ascending: true })
          .limit(500),
        supabase
          .from("sqc_issues")
          .select("*")
          .eq("org_id", orgId)
          .order("created_at", { ascending: false })
          .limit(300),
        supabase
          .from("class_subjects")
          .select("id,class_id,teacher_user_id,classes(name),subjects(name)")
          .eq("org_id", orgId)
          .is("archived_at", null),
        supabase
          .from("sections")
          .select("id,class_id,name")
          .eq("org_id", orgId)
          .is("archived_at", null),
        supabase
          .from("classes")
          .select("id,name")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("sqc_period_times")
          .select("id,org_id,class_id,period_no,start_time,end_time")
          .eq("org_id", orgId)
          .order("period_no"),
        supabase
          .from("daily_routines")
          .select("id")
          .eq("org_id", orgId)
          .eq("is_active", true),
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
          scheduledEnd: r.scheduled_end ?? null,
          actualArrival: r.actual_arrival,
          actualDeparture: r.actual_departure,
          presentStudents: r.present_students ?? null,
          totalStudents: r.total_students ?? null,
          topicCovered: r.topic_covered,
          creativeActivities: r.creative_activities,
          qualityRating: r.quality_rating,
          remarks: r.remarks,
          issueNote: r.issue_note ?? "",
          adminResponse: r.admin_response ?? "",
          responsiblePerson: r.responsible_person ?? "",
          actionTaken: r.action_taken ?? "",
          adminStatus: r.admin_status ?? "pending",
          isActive: r.is_active !== false,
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
          isActive: r.is_active !== false,
          createdAt: r.created_at,
        })),
      );

      setClasses(asRows<SqcClassItem>(clsRes.data));

      if (ptRes.error) {
        setPeriodTableReady(false);
        setPeriodTimes([]);
      } else {
        setPeriodTableReady(true);
        setPeriodTimes(
          asRows<{
            id: string;
            org_id: string;
            class_id: string | null;
            period_no: number;
            start_time: string;
            end_time: string;
          }>(ptRes.data).map((r) => ({
            id: r.id,
            orgId: r.org_id,
            classId: r.class_id,
            periodNo: r.period_no,
            startTime: r.start_time,
            endTime: r.end_time,
          })),
        );
      }

      // Resolve teacher names from class_subjects.teacher_user_id + profiles
      const rawCs = asRows<{
        id: string;
        class_id: string;
        teacher_user_id: string | null;
        classes: { name: string } | { name: string }[] | null;
        subjects: { name: string } | { name: string }[] | null;
      }>(csRes.data);

      const teacherIds = Array.from(
        new Set(rawCs.map((c) => c.teacher_user_id).filter((id): id is string => Boolean(id))),
      );
      const teacherNameMap = new Map<string, string>();
      if (teacherIds.length > 0) {
        const profRes = await supabase.from("profiles").select("id,full_name").in("id", teacherIds);
        asRows<{ id: string; full_name: string | null }>(profRes.data).forEach((p) => {
          if (p.full_name) teacherNameMap.set(p.id, p.full_name);
        });
      }

      const sectionsByClass = new Map<string, { id: string; name: string }[]>();
      asRows<{ id: string; class_id: string; name: string }>(secRes.data).forEach((s) => {
        const list = sectionsByClass.get(s.class_id) ?? [];
        list.push({ id: s.id, name: s.name });
        sectionsByClass.set(s.class_id, list);
      });

      const opts: SqcClassOption[] = [];
      rawCs.forEach((cs) => {
        const clsName = Array.isArray(cs.classes) ? cs.classes[0]?.name ?? "" : cs.classes?.name ?? "";
        const subName = Array.isArray(cs.subjects) ? cs.subjects[0]?.name ?? "" : cs.subjects?.name ?? "";
        const tName = cs.teacher_user_id ? teacherNameMap.get(cs.teacher_user_id) ?? "" : "";
        const secs = sectionsByClass.get(cs.class_id) ?? [];
        secs.forEach((sec) => {
          opts.push({
            classSubjectId: cs.id,
            sectionId: sec.id,
            classId: cs.class_id,
            className: clsName,
            sectionName: sec.name,
            subjectName: subName,
            teacherUserId: cs.teacher_user_id,
            teacherName: tName,
            label: `${clsName} (${sec.name}) · ${subName}`,
          });
        });
      });
      setOptions(opts);

      // Load active Daily Class Routine cards for One-Tap SQC Checklist & auto period times
      if (!rtRes.error && rtRes.data && rtRes.data.length > 0) {
        const rIds = asRows<{ id: string }>(rtRes.data).map((r) => r.id);
        const [sRes, rowRes, eRes] = await Promise.all([
          supabase.from("daily_routine_slots").select("*").in("routine_id", rIds).order("slot_order"),
          supabase.from("daily_routine_rows").select("*").in("routine_id", rIds).order("row_order"),
          supabase.from("daily_routine_entries").select("*").in("routine_id", rIds),
        ]);
        if (!sRes.error && !rowRes.error && !eRes.error) {
          const slotsByRoutine = new Map<string, { id: string; periodNo: number; timeRange: string; start24: string; end24: string }[]>();
          const rawSlots = asRows<{
            id: string;
            routine_id: string;
            slot_order: number;
            time_range: string;
            start_time?: string;
            end_time?: string;
            is_break: boolean;
          }>(sRes.data);
          // Assign sequential teaching periodNo (ignoring breaks) per routine
          const counter = new Map<string, number>();
          rawSlots.forEach((s) => {
            if (s.is_break) return;
            const pNo = (counter.get(s.routine_id) ?? 0) + 1;
            counter.set(s.routine_id, pNo);
            const span = parseSlotSpan(s.start_time, s.end_time, s.time_range);
            const arr = slotsByRoutine.get(s.routine_id) ?? [];
            arr.push({
              id: s.id,
              periodNo: pNo,
              timeRange: s.time_range,
              start24: span?.start24 ?? "",
              end24: span?.end24 ?? "",
            });
            slotsByRoutine.set(s.routine_id, arr);
          });

          const slotLookup = new Map<string, { periodNo: number; timeRange: string; start24: string; end24: string }>();
          slotsByRoutine.forEach((arr) => arr.forEach((s) => slotLookup.set(s.id, s)));

          const rowLookup = new Map(
            asRows<{
              id: string;
              routine_id: string;
              year_label: string;
              group_label: string;
              class_id?: string | null;
              section_id?: string | null;
            }>(rowRes.data).map((r) => [r.id, r]),
          );

          const todayDow = new Date().getDay();
          const cards: RoutinePeriodCard[] = [];
          asRows<{
            row_id: string;
            slot_id: string;
            class_subject_id?: string | null;
            subject_name: string;
            code_no: string;
            room_no: string;
            teacher_name: string;
            days_of_week?: number[] | null;
          }>(eRes.data).filter((e) => entryMatchesDay(e.days_of_week, todayDow)).forEach((e) => {
            const rw = rowLookup.get(e.row_id);
            const sl = slotLookup.get(e.slot_id);
            if (!rw || !sl || !e.subject_name.trim()) return;
            cards.push({
              rowId: e.row_id,
              slotId: e.slot_id,
              periodNo: sl.periodNo,
              classId: rw.class_id ?? null,
              sectionId: rw.section_id ?? null,
              classSubjectId: e.class_subject_id ?? null,
              yearLabel: rw.year_label,
              groupLabel: rw.group_label ?? "",
              timeRange: sl.timeRange,
              start24: sl.start24,
              end24: sl.end24,
              subjectName: e.subject_name,
              codeNo: e.code_no ?? "",
              roomNo: e.room_no ?? "",
              teacherName: e.teacher_name ?? "",
            });
          });
          cards.sort((a, b) => a.periodNo - b.periodNo);
          setRoutineCards(cards);
        }
      } else {
        setRoutineCards([]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const getPeriodTime = useCallback(
    (classId: string | null, periodNo: number): { startTime: string; endTime: string; source: "program" | "default" | "routine" } | null => {
      if (classId) {
        const specific = periodTimes.find((p) => p.classId === classId && p.periodNo === periodNo);
        if (specific) return { startTime: specific.startTime, endTime: specific.endTime, source: "program" };
      }
      const def = periodTimes.find((p) => p.classId === null && p.periodNo === periodNo);
      if (def) return { startTime: def.startTime, endTime: def.endTime, source: "default" };
      // Automatically fall back to Daily Class Routine slot time!
      const rtCard =
        (classId ? routineCards.find((c) => c.classId === classId && c.periodNo === periodNo && c.start24 && c.end24) : undefined) ??
        routineCards.find((c) => c.periodNo === periodNo && c.start24 && c.end24);
      if (rtCard) {
        return { startTime: rtCard.start24, endTime: rtCard.end24, source: "routine" };
      }
      return null;
    },
    [periodTimes, routineCards],
  );

  const savePeriodTime = async (
    classId: string | null,
    periodNo: number,
    startTime: string,
    endTime: string,
  ): Promise<string | null> => {
    if (!orgId) return "No campus selected";
    const existing = periodTimes.find((p) => p.classId === classId && p.periodNo === periodNo);
    const { error: err } = existing
      ? await supabase
          .from("sqc_period_times")
          .update({ start_time: startTime, end_time: endTime, updated_at: new Date().toISOString() })
          .eq("id", existing.id)
      : await supabase.from("sqc_period_times").insert({
          org_id: orgId,
          class_id: classId,
          period_no: periodNo,
          start_time: startTime,
          end_time: endTime,
        });
    if (err) return err.message;
    await reload();
    return null;
  };

  const clearPeriodTime = async (classId: string | null, periodNo: number): Promise<string | null> => {
    const existing = periodTimes.find((p) => p.classId === classId && p.periodNo === periodNo);
    if (!existing) return null;
    const { error: err } = await supabase.from("sqc_period_times").delete().eq("id", existing.id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const addLog = async (d: SqcLogDraft): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const basePayload = {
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
    };
    const extendedPayload = {
      ...basePayload,
      scheduled_end: d.scheduledEnd || null,
      present_students: d.presentStudents ?? null,
      total_students: d.totalStudents ?? null,
      issue_note: (d.issueNote ?? "").trim(),
    };
    let { error: err } = await supabase.from("sqc_logs").insert(extendedPayload);
    if (err && /column .* does not exist/i.test(err.message)) {
      const retry = await supabase.from("sqc_logs").insert(basePayload);
      err = retry.error;
    }
    if (err) return err.message;
    await reload();
    return null;
  };

  const respondToLog = async (id: string, payload: SqcResponsePayload): Promise<string | null> => {
    const { error: err } = await supabase
      .from("sqc_logs")
      .update({
        admin_status: payload.adminStatus,
        responsible_person: payload.responsiblePerson.trim(),
        admin_response: payload.adminResponse.trim(),
        action_taken: payload.actionTaken.trim(),
      })
      .eq("id", id);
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

  return {
    logs,
    issues,
    options,
    classes,
    periodTimes,
    routineCards,
    periodTableReady,
    loading,
    error,
    reload,
    getPeriodTime,
    savePeriodTime,
    clearPeriodTime,
    addLog,
    respondToLog,
    addIssue,
    updateIssueStatus,
  };
}
