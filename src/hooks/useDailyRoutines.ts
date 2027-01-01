import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import {
  formatRangeDisplay,
  generateSlotsFromTemplate,
  parseSlotSpan,
  type OrgClashCandidate,
} from "../lib/routineHelpers";

export type RoutineSeason = "summer" | "winter" | "all";
export type RoutineShift = "morning" | "day" | "evening";

export interface DeptOption {
  id: string;
  name: string;
  name_en: string | null;
}

export interface ProgramOption {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string | null;
}

export interface AcademicYearOption {
  id: string;
  name: string;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
}

export interface ClassOption {
  id: string;
  name: string;
  name_en: string | null;
  department_id: string | null;
  program_id: string | null;
}

export interface SectionOption {
  id: string;
  class_id: string;
  name: string;
}

export interface TeacherOption {
  id: string;
  fullName: string;
}

export interface ClassSubjectOption {
  id: string;
  classId: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  teacherUserId: string | null;
  teacherName: string;
}

export interface DailyRoutine {
  id: string;
  org_id: string;
  department_id: string | null;
  program_id: string | null;
  academic_year_id: string | null;
  faculty_label: string;
  program_name: string;
  academic_year_label: string;
  title: string;
  effective_from: string;
  effective_from_date: string | null;
  season: RoutineSeason;
  shift: RoutineShift;
  note: string;
  sig_left_name: string;
  sig_left_title: string;
  sig_mid_name: string;
  sig_mid_title: string;
  sig_right_name: string;
  sig_right_title: string;
  is_active: boolean;
  created_at: string;
}

export interface RoutineSlot {
  id: string;
  routine_id: string;
  slot_order: number;
  label: string;
  time_range: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
}

export interface RoutineRow {
  id: string;
  routine_id: string;
  row_order: number;
  year_label: string;
  group_label: string;
  effective_from: string;
  effective_from_date: string | null;
  class_id: string | null;
  section_id: string | null;
  default_room: string;
}

export interface RoutineEntry {
  id: string;
  routine_id: string;
  row_id: string;
  slot_id: string;
  class_subject_id: string | null;
  teacher_user_id: string | null;
  subject_name: string;
  code_no: string;
  room_no: string;
  teacher_name: string;
  is_force_override: boolean;
  override_reason: string;
  days_of_week: number[] | null;
}

export interface RoutineDraft {
  id?: string;
  department_id: string | null;
  program_id: string | null;
  academic_year_id: string | null;
  faculty_label: string;
  program_name: string;
  academic_year_label: string;
  title: string;
  effective_from: string;
  effective_from_date: string;
  season: RoutineSeason;
  shift: RoutineShift;
  note: string;
  sig_left_name: string;
  sig_left_title: string;
  sig_mid_name: string;
  sig_mid_title: string;
  sig_right_name: string;
  sig_right_title: string;
}

export interface SaveEntryInput {
  id?: string;
  rowId: string;
  slotId: string;
  daysOfWeek?: number[] | null;
  classSubjectId: string | null;
  teacherUserId: string | null;
  subjectName: string;
  codeNo: string;
  roomNo: string;
  teacherName: string;
  isForceOverride: boolean;
  overrideReason: string;
}

export interface RoutineTimeTemplate {
  id: string;
  org_id: string;
  name: string;
  name_ne?: string;
  season: RoutineSeason;
  shift: RoutineShift;
  start_time: string;
  period_minutes: number;
  total_periods: number;
  break_after_period: number;
  break_minutes: number;
  sort_order: number;
  isDefault?: boolean;
}

export interface TimeTemplateDraft {
  id?: string;
  name: string;
  season: RoutineSeason;
  shift: RoutineShift;
  start_time: string;
  period_minutes: number;
  total_periods: number;
  break_after_period: number;
  break_minutes: number;
}

export const DEFAULT_ROUTINE_NOTE =
  "Time schedule and subjects allotment to teachers may be changed as per need of campus. All the teachers are requested to submit their annual work plan within a week after the classes start. Taking attendance of the students of each class.";

/** Built-in campus defaults (editable/deletable from UI once saved to routine_time_templates). */
export const DEFAULT_TIME_TEMPLATES: RoutineTimeTemplate[] = [
  {
    id: "default_winter_morning",
    org_id: "",
    name: "Winter · Morning (5:45, 40m)",
    season: "winter",
    shift: "morning",
    start_time: "05:45",
    period_minutes: 40,
    total_periods: 5,
    break_after_period: 2,
    break_minutes: 20,
    sort_order: 1,
    isDefault: true,
  },
  {
    id: "default_winter_day",
    org_id: "",
    name: "Winter · Day (10:45, 40m)",
    season: "winter",
    shift: "day",
    start_time: "10:45",
    period_minutes: 40,
    total_periods: 5,
    break_after_period: 3,
    break_minutes: 20,
    sort_order: 2,
    isDefault: true,
  },
  {
    id: "default_evening",
    org_id: "",
    name: "Evening Shift (5:00PM, 60m x 3)",
    season: "all",
    shift: "evening",
    start_time: "17:00",
    period_minutes: 60,
    total_periods: 3,
    break_after_period: 0,
    break_minutes: 0,
    sort_order: 3,
    isDefault: true,
  },
  {
    id: "default_summer_morning",
    org_id: "",
    name: "Summer · Morning (5:30, 50m)",
    season: "summer",
    shift: "morning",
    start_time: "05:30",
    period_minutes: 50,
    total_periods: 5,
    break_after_period: 2,
    break_minutes: 20,
    sort_order: 4,
    isDefault: true,
  },
  {
    id: "default_summer_day",
    org_id: "",
    name: "Summer · Day (10:30, 45m)",
    season: "summer",
    shift: "day",
    start_time: "10:30",
    period_minutes: 45,
    total_periods: 5,
    break_after_period: 3,
    break_minutes: 25,
    sort_order: 5,
    isDefault: true,
  },
];

export function useDailyRoutines() {
  const orgId = useAuthStore((s) => s.currentCampusId);

  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [programs, setPrograms] = useState<ProgramOption[]>([]);
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([]);
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [sections, setSections] = useState<SectionOption[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [classSubjects, setClassSubjects] = useState<ClassSubjectOption[]>([]);

  const [campusChiefName, setCampusChiefName] = useState("");
  const [deptHeadByDept, setDeptHeadByDept] = useState<Record<string, string>>({});
  const [classStartByDeptYear, setClassStartByDeptYear] = useState<Record<string, string>>({});

  const [routines, setRoutines] = useState<DailyRoutine[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");

  const [allSlots, setAllSlots] = useState<RoutineSlot[]>([]);
  const [allRows, setAllRows] = useState<RoutineRow[]>([]);
  const [allEntries, setAllEntries] = useState<RoutineEntry[]>([]);

  const [timeTemplates, setTimeTemplates] = useState<RoutineTimeTemplate[]>(DEFAULT_TIME_TEMPLATES);
  const [templateTableReady, setTemplateTableReady] = useState(true);

  const [tableReady, setTableReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!orgId) {
      setRoutines([]);
      setDepartments([]);
      setPrograms([]);
      setAcademicYears([]);
      setClasses([]);
      setSections([]);
      setTeachers([]);
      setClassSubjects([]);
      setAllSlots([]);
      setAllRows([]);
      setAllEntries([]);
      setTimeTemplates(DEFAULT_TIME_TEMPLATES);
      setSelectedId("");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [deptRes, progRes, yearRes, clsRes, secRes, csRes, memRes, orgRes, calRes, rRes, tplRes] = await Promise.all([
        supabase
          .from("departments")
          .select("id,name,name_en")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("programs")
          .select("id,name,name_en,department_id")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("academic_years")
          .select("id,name,start_date,end_date,is_active")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name", { ascending: false }),
        supabase
          .from("classes")
          .select("id,name,name_en,department_id,program_id")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("sections")
          .select("id,class_id,name")
          .eq("org_id", orgId)
          .is("archived_at", null)
          .order("name"),
        supabase
          .from("class_subjects")
          .select("id,class_id,subject_id,teacher_user_id,subjects(name,name_en,code)")
          .eq("org_id", orgId)
          .is("archived_at", null),
        supabase
          .from("memberships")
          .select("user_id,role,department_id")
          .eq("org_id", orgId)
          .eq("is_active", true),
        supabase
          .from("organizations")
          .select("head_name")
          .eq("id", orgId)
          .maybeSingle(),
        supabase
          .from("academic_calendars")
          .select("department_id,academic_year_id,class_start")
          .eq("org_id", orgId),
        supabase
          .from("daily_routines")
          .select("*")
          .eq("org_id", orgId)
          .order("created_at", { ascending: false }),
        supabase
          .from("routine_time_templates")
          .select("*")
          .eq("org_id", orgId)
          .order("sort_order", { ascending: true }),
      ]);

      setDepartments(asRows<DeptOption>(deptRes.data));
      setPrograms(asRows<ProgramOption>(progRes.data));
      setAcademicYears(asRows<AcademicYearOption>(yearRes.data));
      setClasses(asRows<ClassOption>(clsRes.data));
      setSections(asRows<SectionOption>(secRes.data));
      setCampusChiefName(((orgRes.data as { head_name?: string | null } | null)?.head_name ?? "").trim());

      // Load UI-editable Period Time Templates (fallback to 5 campus defaults)
      if (tplRes.error) {
        if (/relation .* does not exist/i.test(tplRes.error.message)) {
          setTemplateTableReady(false);
        }
        setTimeTemplates(DEFAULT_TIME_TEMPLATES);
      } else {
        setTemplateTableReady(true);
        const rowsT = asRows<RoutineTimeTemplate>(tplRes.data);
        if (rowsT.length > 0) {
          setTimeTemplates(
            rowsT.map((t) => ({
              ...t,
              season: (t.season ?? "all") as RoutineSeason,
              shift: (t.shift ?? "morning") as RoutineShift,
              period_minutes: Number(t.period_minutes) || 45,
              total_periods: Number(t.total_periods) || 5,
              break_after_period: Number(t.break_after_period) || 0,
              break_minutes: Number(t.break_minutes) || 0,
              sort_order: Number(t.sort_order) || 1,
              isDefault: false,
            })),
          );
        } else {
          setTimeTemplates(DEFAULT_TIME_TEMPLATES);
        }
      }

      // Map academic_calendars.class_start by dept+year and by year
      const startMap: Record<string, string> = {};
      if (!calRes.error && calRes.data) {
        asRows<{ department_id: string | null; academic_year_id: string | null; class_start: string | null }>(calRes.data).forEach((c) => {
          if (!c.class_start) return;
          if (c.department_id && c.academic_year_id) {
            startMap[`${c.department_id}|${c.academic_year_id}`] = c.class_start;
          }
          if (c.academic_year_id && !startMap[`|${c.academic_year_id}`]) {
            startMap[`|${c.academic_year_id}`] = c.class_start;
          }
        });
      }
      setClassStartByDeptYear(startMap);

      // Resolve staff profiles + HOD per department
      const memRows = asRows<{ user_id: string; role: string; department_id: string | null }>(memRes.data);
      const staffUserIds = Array.from(
        new Set(memRows.filter((m) => m.role !== "student").map((m) => m.user_id)),
      );
      const teacherNameMap = new Map<string, string>();
      if (staffUserIds.length > 0) {
        const profRes = await supabase.from("profiles").select("id,full_name").in("id", staffUserIds);
        const tList: TeacherOption[] = [];
        asRows<{ id: string; full_name: string | null }>(profRes.data).forEach((p) => {
          const name = (p.full_name ?? "").trim();
          if (name) {
            teacherNameMap.set(p.id, name);
            tList.push({ id: p.id, fullName: name });
          }
        });
        tList.sort((a, b) => a.fullName.localeCompare(b.fullName));
        setTeachers(tList);
      } else {
        setTeachers([]);
      }

      const hodMap: Record<string, string> = {};
      memRows.forEach((m) => {
        if (m.role === "department_head" && m.department_id) {
          const nm = teacherNameMap.get(m.user_id);
          if (nm) hodMap[m.department_id] = nm;
        }
      });
      setDeptHeadByDept(hodMap);

      const csList: ClassSubjectOption[] = asRows<{
        id: string;
        class_id: string;
        subject_id: string;
        teacher_user_id: string | null;
        subjects: { name: string; name_en?: string | null; code?: string | null } | { name: string; name_en?: string | null; code?: string | null }[] | null;
      }>(csRes.data).map((cs) => {
        const sub = Array.isArray(cs.subjects) ? cs.subjects[0] : cs.subjects;
        return {
          id: cs.id,
          classId: cs.class_id,
          subjectId: cs.subject_id,
          subjectName: sub?.name ?? "",
          subjectCode: sub?.code ?? "",
          teacherUserId: cs.teacher_user_id,
          teacherName: cs.teacher_user_id ? teacherNameMap.get(cs.teacher_user_id) ?? "" : "",
        };
      });
      setClassSubjects(csList);

      if (rRes.error) {
        if (/relation .* does not exist/i.test(rRes.error.message)) {
          setTableReady(false);
          setRoutines([]);
          setAllSlots([]);
          setAllRows([]);
          setAllEntries([]);
          setSelectedId("");
        } else {
          setError(rRes.error.message);
        }
      } else {
        setTableReady(true);
        const list = asRows<Partial<DailyRoutine> & { id: string; org_id: string; program_name: string; title: string; created_at: string }>(rRes.data).map((r) => ({
          id: r.id,
          org_id: r.org_id,
          department_id: r.department_id ?? null,
          program_id: r.program_id ?? null,
          academic_year_id: r.academic_year_id ?? null,
          faculty_label: r.faculty_label ?? "",
          program_name: r.program_name,
          academic_year_label: r.academic_year_label ?? "",
          title: r.title,
          effective_from: r.effective_from ?? "",
          effective_from_date: r.effective_from_date ?? null,
          season: (r.season ?? "all") as RoutineSeason,
          shift: (r.shift ?? "morning") as RoutineShift,
          note: r.note ?? "",
          sig_left_name: r.sig_left_name ?? "",
          sig_left_title: r.sig_left_title ?? "Head of Department",
          sig_mid_name: r.sig_mid_name ?? "",
          sig_mid_title: r.sig_mid_title ?? "Assistant Campus Chief",
          sig_right_name: r.sig_right_name ?? "",
          sig_right_title: r.sig_right_title ?? "Campus Chief",
          is_active: r.is_active !== false,
          created_at: r.created_at,
        }));
        setRoutines(list);
        setSelectedId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0]?.id ?? ""));

        const rIds = list.map((r) => r.id);
        if (rIds.length > 0) {
          const [sRes, rowRes, eRes] = await Promise.all([
            supabase.from("daily_routine_slots").select("*").in("routine_id", rIds).order("slot_order", { ascending: true }),
            supabase.from("daily_routine_rows").select("*").in("routine_id", rIds).order("row_order", { ascending: true }),
            supabase.from("daily_routine_entries").select("*").in("routine_id", rIds),
          ]);
          if (!sRes.error) {
            setAllSlots(
              asRows<Partial<RoutineSlot> & { id: string; routine_id: string; slot_order: number; time_range: string }>(sRes.data).map((s) => ({
                id: s.id,
                routine_id: s.routine_id,
                slot_order: s.slot_order,
                label: s.label ?? "",
                time_range: s.time_range,
                start_time: s.start_time ?? "",
                end_time: s.end_time ?? "",
                is_break: Boolean(s.is_break),
              })),
            );
          }
          if (!rowRes.error) {
            setAllRows(
              asRows<Partial<RoutineRow> & { id: string; routine_id: string; row_order: number; year_label: string }>(rowRes.data).map((r) => ({
                id: r.id,
                routine_id: r.routine_id,
                row_order: r.row_order,
                year_label: r.year_label,
                group_label: r.group_label ?? "",
                effective_from: r.effective_from ?? "",
                effective_from_date: r.effective_from_date ?? null,
                class_id: r.class_id ?? null,
                section_id: r.section_id ?? null,
                default_room: r.default_room ?? "",
              })),
            );
          }
          if (!eRes.error) {
            setAllEntries(
              asRows<Partial<RoutineEntry> & { id: string; routine_id: string; row_id: string; slot_id: string }>(eRes.data).map((e) => ({
                id: e.id,
                routine_id: e.routine_id,
                row_id: e.row_id,
                slot_id: e.slot_id,
                class_subject_id: e.class_subject_id ?? null,
                teacher_user_id: e.teacher_user_id ?? null,
                subject_name: e.subject_name ?? "",
                code_no: e.code_no ?? "",
                room_no: e.room_no ?? "",
                teacher_name: e.teacher_name ?? "",
                is_force_override: Boolean(e.is_force_override),
                override_reason: e.override_reason ?? "",
                days_of_week: Array.isArray(e.days_of_week) && e.days_of_week.length > 0 ? e.days_of_week.map(Number) : null,
              })),
            );
          }
        } else {
          setAllSlots([]);
          setAllRows([]);
          setAllEntries([]);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const slots = useMemo(
    () => allSlots.filter((s) => s.routine_id === selectedId).sort((a, b) => a.slot_order - b.slot_order),
    [allSlots, selectedId],
  );
  const rows = useMemo(
    () => allRows.filter((r) => r.routine_id === selectedId).sort((a, b) => a.row_order - b.row_order),
    [allRows, selectedId],
  );
  const entries = useMemo(
    () => allEntries.filter((e) => e.routine_id === selectedId),
    [allEntries, selectedId],
  );

  // Org-wide clash detection index
  const orgClashCandidates = useMemo<OrgClashCandidate[]>(() => {
    const activeRoutineMap = new Map(routines.filter((r) => r.is_active !== false).map((r) => [r.id, r]));
    const slotMap = new Map(allSlots.map((s) => [s.id, s]));
    const rowMap = new Map(allRows.map((r) => [r.id, r]));

    const list: OrgClashCandidate[] = [];
    for (const e of allEntries) {
      const rt = activeRoutineMap.get(e.routine_id);
      const sl = slotMap.get(e.slot_id);
      const rw = rowMap.get(e.row_id);
      if (!rt || !sl || !rw || sl.is_break) continue;
      if (!e.teacher_user_id && !e.teacher_name.trim() && !e.room_no.trim()) continue;
      list.push({
        entryId: e.id,
        routineId: e.routine_id,
        rowId: e.row_id,
        slotId: e.slot_id,
        daysOfWeek: e.days_of_week ?? null,
        teacherUserId: e.teacher_user_id,
        teacherName: e.teacher_name,
        roomNo: e.room_no,
        subjectName: e.subject_name,
        timeRange: sl.time_range,
        span: parseSlotSpan(sl.start_time, sl.end_time, sl.time_range),
        routineTitle: rt.title,
        programName: rt.program_name,
        yearLabel: rw.year_label,
        groupLabel: rw.group_label,
      });
    }
    return list;
  }, [routines, allSlots, allRows, allEntries]);

  const lookupDefaultClassStart = useCallback(
    (deptId: string | null, yearId: string | null): string => {
      if (deptId && yearId && classStartByDeptYear[`${deptId}|${yearId}`]) {
        return classStartByDeptYear[`${deptId}|${yearId}`];
      }
      if (yearId && classStartByDeptYear[`|${yearId}`]) {
        return classStartByDeptYear[`|${yearId}`];
      }
      if (yearId) {
        const y = academicYears.find((a) => a.id === yearId);
        if (y?.start_date) return y.start_date;
      }
      return "";
    },
    [classStartByDeptYear, academicYears],
  );

  const saveTimeTemplate = async (draft: TimeTemplateDraft): Promise<string | null> => {
    if (!orgId) return "No campus selected";
    if (!templateTableReady) return "Run v22 SQL migration in Supabase SQL Editor first.";

    const cleanBreakAfter = Math.max(0, Math.min(draft.total_periods - 1, Number(draft.break_after_period) || 0));
    const cleanBreakMin = cleanBreakAfter === 0 ? 0 : Math.max(0, Math.min(120, Number(draft.break_minutes) || 0));
    const payload = {
      org_id: orgId,
      name: draft.name.trim(),
      season: draft.season,
      shift: draft.shift,
      start_time: draft.start_time,
      period_minutes: Math.max(15, Math.min(180, Number(draft.period_minutes) || 45)),
      total_periods: Math.max(1, Math.min(10, Number(draft.total_periods) || 5)),
      break_after_period: cleanBreakAfter,
      break_minutes: cleanBreakMin,
      updated_at: new Date().toISOString(),
    };

    const usingDefaultsOnly = timeTemplates.every((t) => t.isDefault);

    // If editing a built-in default before DB has any rows, seed all defaults with the edited item updated
    if (usingDefaultsOnly) {
      const rowsToInsert = DEFAULT_TIME_TEMPLATES.map((t, idx) => {
        if (draft.id && t.id === draft.id) {
          return { ...payload, sort_order: idx + 1 };
        }
        return {
          org_id: orgId,
          name: t.name,
          season: t.season,
          shift: t.shift,
          start_time: t.start_time,
          period_minutes: t.period_minutes,
          total_periods: t.total_periods,
          break_after_period: t.break_after_period,
          break_minutes: t.break_minutes,
          sort_order: idx + 1,
        };
      });
      if (!draft.id) {
        rowsToInsert.push({ ...payload, sort_order: rowsToInsert.length + 1 });
      }
      const { error: insErr } = await supabase.from("routine_time_templates").insert(rowsToInsert);
      if (insErr) return insErr.message;
      await loadAll();
      return null;
    }

    if (draft.id && !draft.id.startsWith("default_")) {
      const { error: updErr } = await supabase
        .from("routine_time_templates")
        .update(payload)
        .eq("id", draft.id);
      if (updErr) return updErr.message;
    } else {
      const maxOrder = timeTemplates.reduce((m, t) => Math.max(m, t.sort_order), 0);
      const { error: insErr } = await supabase
        .from("routine_time_templates")
        .insert({ ...payload, sort_order: maxOrder + 1 });
      if (insErr) return insErr.message;
    }

    await loadAll();
    return null;
  };

  const deleteTimeTemplate = async (id: string): Promise<string | null> => {
    if (!orgId) return "No campus selected";
    if (!templateTableReady) return "Run v22 SQL migration in Supabase SQL Editor first.";

    if (id.startsWith("default_")) {
      // Seed the remaining defaults into DB so the deleted one stays removed
      const remaining = DEFAULT_TIME_TEMPLATES.filter((t) => t.id !== id).map((t, idx) => ({
        org_id: orgId,
        name: t.name,
        season: t.season,
        shift: t.shift,
        start_time: t.start_time,
        period_minutes: t.period_minutes,
        total_periods: t.total_periods,
        break_after_period: t.break_after_period,
        break_minutes: t.break_minutes,
        sort_order: idx + 1,
      }));
      if (remaining.length > 0) {
        const { error: insErr } = await supabase.from("routine_time_templates").insert(remaining);
        if (insErr) return insErr.message;
      }
      await loadAll();
      return null;
    }

    const { error: delErr } = await supabase.from("routine_time_templates").delete().eq("id", id);
    if (delErr) return delErr.message;
    await loadAll();
    return null;
  };

  const saveRoutine = async (d: RoutineDraft): Promise<{ id?: string; error: string | null }> => {
    if (!orgId) return { error: "No campus selected" };
    const basePayload = {
      org_id: orgId,
      department_id: d.department_id || null,
      faculty_label: d.faculty_label.trim(),
      program_name: d.program_name.trim(),
      academic_year_label: d.academic_year_label.trim(),
      title: d.title.trim(),
      effective_from: d.effective_from.trim(),
      note: d.note.trim(),
      sig_left_name: d.sig_left_name.trim(),
      sig_left_title: d.sig_left_title.trim(),
      sig_mid_name: d.sig_mid_name.trim(),
      sig_mid_title: d.sig_mid_title.trim(),
      sig_right_name: d.sig_right_name.trim(),
      sig_right_title: d.sig_right_title.trim(),
      updated_at: new Date().toISOString(),
    };
    const extendedPayload = {
      ...basePayload,
      program_id: d.program_id || null,
      academic_year_id: d.academic_year_id || null,
      effective_from_date: d.effective_from_date || null,
      season: d.season,
      shift: d.shift,
    };

    if (d.id) {
      let { error: err } = await supabase.from("daily_routines").update(extendedPayload).eq("id", d.id);
      if (err && /column .* does not exist/i.test(err.message)) {
        const retry = await supabase.from("daily_routines").update(basePayload).eq("id", d.id);
        err = retry.error;
      }
      if (err) return { error: err.message };
      await loadAll();
      return { id: d.id, error: null };
    }

    let ins = await supabase.from("daily_routines").insert(extendedPayload).select("id").single();
    if (ins.error && /column .* does not exist/i.test(ins.error.message)) {
      ins = await supabase.from("daily_routines").insert(basePayload).select("id").single();
    }
    if (ins.error) return { error: ins.error.message };
    const newId = (ins.data as { id: string }).id;

    // Seed slots from matching UI-editable Time Template
    const tpl =
      timeTemplates.find((t) => t.season === d.season && t.shift === d.shift) ??
      timeTemplates.find((t) => t.shift === d.shift) ??
      timeTemplates[0] ??
      DEFAULT_TIME_TEMPLATES[0];

    const generated = generateSlotsFromTemplate(tpl);
    const seedSlots = generated.map((s, idx) => ({
      routine_id: newId,
      slot_order: idx + 1,
      label: s.label,
      start_time: s.start,
      end_time: s.end,
      time_range: s.timeRange,
      is_break: s.isBreak,
    }));
    const seedRes = await supabase.from("daily_routine_slots").insert(seedSlots);
    if (seedRes.error && /column .* does not exist/i.test(seedRes.error.message)) {
      await supabase.from("daily_routine_slots").insert(
        seedSlots.map(({ routine_id, slot_order, label, time_range, is_break }) => ({
          routine_id,
          slot_order,
          label,
          time_range,
          is_break,
        })),
      );
    }

    await loadAll();
    setSelectedId(newId);
    return { id: newId, error: null };
  };

  /** Applies a Time Template to an existing routine while preserving subject/teacher entries by period order! */
  const applyTimeTemplate = async (routineId: string, tpl: RoutineTimeTemplate): Promise<string | null> => {
    const generated = generateSlotsFromTemplate(tpl);
    if (!generated.length) return "Invalid template timing";

    const curSlots = allSlots
      .filter((s) => s.routine_id === routineId)
      .sort((a, b) => a.slot_order - b.slot_order);

    const samePattern =
      curSlots.length === generated.length &&
      curSlots.every((s, idx) => s.is_break === generated[idx].isBreak);

    if (samePattern) {
      // Exact structural match — update times in-place
      for (let i = 0; i < curSlots.length; i++) {
        const s = generated[i];
        const { error: err } = await supabase
          .from("daily_routine_slots")
          .update({
            label: s.label,
            start_time: s.start,
            end_time: s.end,
            time_range: s.timeRange,
            is_break: s.isBreak,
          })
          .eq("id", curSlots[i].id);
        if (err) return err.message;
      }
    } else {
      // Structure changed (e.g. break moved from P2 -> P3 or period count changed)
      // Preserve existing period entries by 1-based non-break period index!
      const oldPeriodIndexBySlotId = new Map<string, number>();
      let pIdx = 0;
      for (const s of curSlots) {
        if (!s.is_break) {
          pIdx += 1;
          oldPeriodIndexBySlotId.set(s.id, pIdx);
        }
      }
      const savedEntries = allEntries
        .filter((e) => e.routine_id === routineId && oldPeriodIndexBySlotId.has(e.slot_id))
        .map((e) => ({
          periodIdx: oldPeriodIndexBySlotId.get(e.slot_id)!,
          entry: e,
        }));

      await supabase.from("daily_routine_slots").delete().eq("routine_id", routineId);

      const newSlotIdByPeriodIdx = new Map<number, string>();
      let newPIdx = 0;
      for (let i = 0; i < generated.length; i++) {
        const s = generated[i];
        const ins = await supabase
          .from("daily_routine_slots")
          .insert({
            routine_id: routineId,
            slot_order: i + 1,
            label: s.label,
            start_time: s.start,
            end_time: s.end,
            time_range: s.timeRange,
            is_break: s.isBreak,
          })
          .select("id")
          .single();
        if (ins.error) return ins.error.message;
        if (!s.isBreak && ins.data) {
          newPIdx += 1;
          newSlotIdByPeriodIdx.set(newPIdx, (ins.data as { id: string }).id);
        }
      }

      // Restore entries onto matching new period slots (P1->P1, P2->P2, etc.)
      const restored = savedEntries
        .map(({ periodIdx, entry }) => {
          const newSlotId = newSlotIdByPeriodIdx.get(periodIdx);
          if (!newSlotId) return null;
          return {
            routine_id: routineId,
            row_id: entry.row_id,
            slot_id: newSlotId,
            class_subject_id: entry.class_subject_id,
            teacher_user_id: entry.teacher_user_id,
            subject_name: entry.subject_name,
            code_no: entry.code_no,
            room_no: entry.room_no,
            teacher_name: entry.teacher_name,
            is_force_override: entry.is_force_override,
            override_reason: entry.override_reason,
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));

      if (restored.length > 0) {
        await supabase.from("daily_routine_entries").insert(restored);
      }
    }

    await supabase
      .from("daily_routines")
      .update({ season: tpl.season, shift: tpl.shift, updated_at: new Date().toISOString() })
      .eq("id", routineId);

    await loadAll();
    return null;
  };

  const copyRoutineToYear = async (params: {
    sourceRoutineId: string;
    targetAcademicYearId: string | null;
    targetAcademicYearLabel: string;
    targetSeason: RoutineSeason;
    targetShift: RoutineShift;
    targetTitle: string;
    targetEffectiveFrom: string;
    targetEffectiveDate: string;
  }): Promise<{ id?: string; error: string | null }> => {
    if (!orgId) return { error: "No campus selected" };
    const src = routines.find((r) => r.id === params.sourceRoutineId);
    if (!src) return { error: "Source routine not found" };

    const ins = await supabase
      .from("daily_routines")
      .insert({
        org_id: orgId,
        department_id: src.department_id,
        program_id: src.program_id,
        academic_year_id: params.targetAcademicYearId || null,
        faculty_label: src.faculty_label,
        program_name: src.program_name,
        academic_year_label: params.targetAcademicYearLabel.trim(),
        title: params.targetTitle.trim() || src.title,
        effective_from: params.targetEffectiveFrom.trim(),
        effective_from_date: params.targetEffectiveDate || null,
        season: params.targetSeason,
        shift: params.targetShift,
        note: src.note,
        sig_left_name: src.sig_left_name,
        sig_left_title: src.sig_left_title,
        sig_mid_name: src.sig_mid_name,
        sig_mid_title: src.sig_mid_title,
        sig_right_name: src.sig_right_name,
        sig_right_title: src.sig_right_title,
      })
      .select("id")
      .single();
    if (ins.error) return { error: ins.error.message };
    const newId = (ins.data as { id: string }).id;

    // Copy slots and keep old->new ID mapping
    const srcSlots = allSlots.filter((s) => s.routine_id === src.id).sort((a, b) => a.slot_order - b.slot_order);
    const slotIdMap = new Map<string, string>();
    for (const s of srcSlots) {
      const sIns = await supabase
        .from("daily_routine_slots")
        .insert({
          routine_id: newId,
          slot_order: s.slot_order,
          label: s.label,
          time_range: s.time_range,
          start_time: s.start_time,
          end_time: s.end_time,
          is_break: s.is_break,
        })
        .select("id")
        .single();
      if (!sIns.error && sIns.data) slotIdMap.set(s.id, (sIns.data as { id: string }).id);
    }

    // Copy rows and keep old->new ID mapping
    const srcRows = allRows.filter((r) => r.routine_id === src.id).sort((a, b) => a.row_order - b.row_order);
    const rowIdMap = new Map<string, string>();
    for (const r of srcRows) {
      const rIns = await supabase
        .from("daily_routine_rows")
        .insert({
          routine_id: newId,
          row_order: r.row_order,
          year_label: r.year_label,
          group_label: r.group_label,
          effective_from: params.targetEffectiveFrom.trim() || r.effective_from,
          effective_from_date: params.targetEffectiveDate || r.effective_from_date,
          class_id: r.class_id,
          section_id: r.section_id,
          default_room: r.default_room,
        })
        .select("id")
        .single();
      if (!rIns.error && rIns.data) rowIdMap.set(r.id, (rIns.data as { id: string }).id);
    }

    // Copy entries
    const srcEntries = allEntries.filter((e) => e.routine_id === src.id);
    const newEntries = srcEntries
      .map((e) => {
        const newRowId = rowIdMap.get(e.row_id);
        const newSlotId = slotIdMap.get(e.slot_id);
        if (!newRowId || !newSlotId) return null;
        return {
          routine_id: newId,
          row_id: newRowId,
          slot_id: newSlotId,
          class_subject_id: e.class_subject_id,
          teacher_user_id: e.teacher_user_id,
          subject_name: e.subject_name,
          code_no: e.code_no,
          room_no: e.room_no,
          teacher_name: e.teacher_name,
          is_force_override: e.is_force_override,
          override_reason: e.override_reason,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (newEntries.length > 0) {
      await supabase.from("daily_routine_entries").insert(newEntries);
    }

    await loadAll();
    setSelectedId(newId);
    return { id: newId, error: null };
  };

  const deleteRoutine = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routines").delete().eq("id", id);
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const addSlot = async (startTime: string, endTime: string, label: string, isBreak: boolean): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const maxOrder = slots.reduce((m, s) => Math.max(m, s.slot_order), 0);
    const display = formatRangeDisplay(startTime, endTime) || `${startTime}-${endTime}`;
    const base = {
      routine_id: selectedId,
      slot_order: maxOrder + 1,
      label: label.trim() || (isBreak ? "Break" : `P${slots.filter((s) => !s.is_break).length + 1}`),
      time_range: display,
      is_break: isBreak,
    };
    let { error: err } = await supabase.from("daily_routine_slots").insert({
      ...base,
      start_time: startTime,
      end_time: endTime,
    });
    if (err && /column .* does not exist/i.test(err.message)) {
      const retry = await supabase.from("daily_routine_slots").insert(base);
      err = retry.error;
    }
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const deleteSlot = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_slots").delete().eq("id", id);
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const addRow = async (
    yearLabel: string,
    groupLabel: string,
    effectiveFrom: string,
    effectiveFromDate: string,
    classId: string | null,
    sectionId: string | null,
    defaultRoom: string,
  ): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const maxOrder = rows.reduce((m, r) => Math.max(m, r.row_order), 0);
    const base = {
      routine_id: selectedId,
      row_order: maxOrder + 1,
      year_label: yearLabel.trim(),
      group_label: groupLabel.trim(),
      effective_from: effectiveFrom.trim(),
    };
    let { error: err } = await supabase.from("daily_routine_rows").insert({
      ...base,
      effective_from_date: effectiveFromDate || null,
      class_id: classId || null,
      section_id: sectionId || null,
      default_room: defaultRoom.trim(),
    });
    if (err && /column .* does not exist/i.test(err.message)) {
      const retry = await supabase.from("daily_routine_rows").insert(base);
      err = retry.error;
    }
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const deleteRow = async (id: string): Promise<string | null> => {
    const { error: err } = await supabase.from("daily_routine_rows").delete().eq("id", id);
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const saveEntry = async (input: SaveEntryInput): Promise<string | null> => {
    if (!selectedId) return "Select a routine first";
    const targetId = input.id || (
      !input.daysOfWeek || input.daysOfWeek.length === 0
        ? entries.find((e) => e.row_id === input.rowId && e.slot_id === input.slotId && (!e.days_of_week || e.days_of_week.length === 0))?.id
        : undefined
    );
    const base = {
      routine_id: selectedId,
      row_id: input.rowId,
      slot_id: input.slotId,
      subject_name: input.subjectName.trim(),
      code_no: input.codeNo.trim(),
      room_no: input.roomNo.trim(),
      teacher_name: input.teacherName.trim(),
    };
    const extendedNoDays = {
      ...base,
      class_subject_id: input.classSubjectId || null,
      teacher_user_id: input.teacherUserId || null,
      is_force_override: input.isForceOverride,
      override_reason: input.overrideReason.trim(),
    };
    const extended = {
      ...extendedNoDays,
      days_of_week: input.daysOfWeek && input.daysOfWeek.length > 0 ? input.daysOfWeek : null,
    };
    let { error: err } = targetId
      ? await supabase.from("daily_routine_entries").update(extended).eq("id", targetId)
      : await supabase.from("daily_routine_entries").insert(extended);
    if (err && /column .* does not exist/i.test(err.message)) {
      const retry1 = targetId
        ? await supabase.from("daily_routine_entries").update(extendedNoDays).eq("id", targetId)
        : await supabase.from("daily_routine_entries").insert(extendedNoDays);
      err = retry1.error;
      if (err && /column .* does not exist/i.test(err.message)) {
        const retry2 = targetId
          ? await supabase.from("daily_routine_entries").update(base).eq("id", targetId)
          : await supabase.from("daily_routine_entries").insert(base);
        err = retry2.error;
      }
    }
    if (err) return err.message;
    await loadAll();
    return null;
  };

  const clearEntry = async (rowId: string, slotId: string, entryId?: string): Promise<string | null> => {
    if (entryId) {
      const { error: err } = await supabase.from("daily_routine_entries").delete().eq("id", entryId);
      if (err) return err.message;
      await loadAll();
      return null;
    }
    const matching = entries.filter((e) => e.row_id === rowId && e.slot_id === slotId);
    if (matching.length === 0) return null;
    const { error: err } = await supabase
      .from("daily_routine_entries")
      .delete()
      .in("id", matching.map((m) => m.id));
    if (err) return err.message;
    await loadAll();
    return null;
  };

  return {
    departments,
    programs,
    academicYears,
    classes,
    sections,
    teachers,
    classSubjects,
    campusChiefName,
    deptHeadByDept,
    lookupDefaultClassStart,
    routines,
    selectedId,
    setSelectedId,
    slots,
    rows,
    entries,
    allSlots,
    allRows,
    allEntries,
    timeTemplates,
    templateTableReady,
    orgClashCandidates,
    tableReady,
    loading,
    error,
    reload: loadAll,
    saveRoutine,
    saveTimeTemplate,
    deleteTimeTemplate,
    applyTimeTemplate,
    copyRoutineToYear,
    deleteRoutine,
    addSlot,
    deleteSlot,
    addRow,
    deleteRow,
    saveEntry,
    clearEntry,
  };
}
