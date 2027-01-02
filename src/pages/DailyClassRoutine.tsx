import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Printer,
  Plus,
  Edit3,
  Eye,
  Trash2,
  Save,
  Info,
  X,
  FileText,
  FileSpreadsheet,
  Users,
  Copy,
  CalendarRange,
} from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { downloadWord, downloadExcel, type ExportTable } from "../lib/exporters";
import DateField, { formatYyMmDd } from "../components/common/DateField";
import RoutinePrintMatrix from "../components/routine/RoutinePrintMatrix";
import { entryMatchesDay, formatDaysBadge, ROUTINE_WEEKDAYS } from "../lib/routineDays";
import {
  entryMatchesTeacher,
  fetchStudentClassScope,
  fetchTeacherClassSubjectIds,
  fetchUserTeachingDeptIds,
  rowMatchesStudentScope,
  type StudentClassScope,
} from "../lib/routineScope";
import RoutineSmartBuilder from "../components/routine/RoutineSmartBuilder";
import {
  DEFAULT_ROUTINE_NOTE,
  useDailyRoutines,
  type RoutineDraft,
  type RoutineSeason,
  type RoutineShift,
} from "../hooks/useDailyRoutines";

export default function DailyClassRoutine() {
  const { tx, lang, pick } = useT();
  const { can, activeMemberships, profile } = useAuth();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const isFullAdmin = can.campusAdmin || can.superAdmin;
  const canCreate = isFullAdmin || can.deptHead;
  const isDeptScoped = !isFullAdmin && can.deptHead;
  const isTeacherOnly = !isFullAdmin && !can.deptHead && can.teacher;
  const isStudentOnly = !isFullAdmin && !can.deptHead && !can.teacher && can.student;
  const myDeptIds = useMemo(
    () =>
      activeMemberships
        .filter((m) => m.role === "department_head" && m.department_id)
        .map((m) => m.department_id as string),
    [activeMemberships],
  );

  const rt = useDailyRoutines();
  const [academicYearFilter, setAcademicYearFilter] = useState("");
  const [studentScope, setStudentScope] = useState<StudentClassScope | null>(null);
  const [teacherCsIds, setTeacherCsIds] = useState<Set<string>>(() => new Set());
  const [teachingDeptIds, setTeachingDeptIds] = useState<Set<string>>(() => new Set());
  const [routineScopeMode, setRoutineScopeMode] = useState<"mine" | "dept">(() => (isDeptScoped ? "dept" : "mine"));
  const [scopeLoaded, setScopeLoaded] = useState(false);

  useEffect(() => {
    if (!orgId || !userId || isFullAdmin) {
      setStudentScope(null);
      setTeacherCsIds(new Set());
      setTeachingDeptIds(new Set());
      setScopeLoaded(true);
      return;
    }
    let alive = true;
    setScopeLoaded(false);
    (async () => {
      if (isStudentOnly) {
        const sc = await fetchStudentClassScope(orgId, userId);
        if (alive) {
          setStudentScope(sc);
          setTeacherCsIds(new Set());
          setTeachingDeptIds(new Set());
          setScopeLoaded(true);
        }
      } else {
        const [csIds, deptIds] = await Promise.all([
          fetchTeacherClassSubjectIds(orgId, userId),
          fetchUserTeachingDeptIds(orgId, userId, activeMemberships),
        ]);
        if (alive) {
          setStudentScope(null);
          setTeacherCsIds(csIds);
          setTeachingDeptIds(deptIds);
          setScopeLoaded(true);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [orgId, userId, isFullAdmin, isStudentOnly, activeMemberships]);

  const myTeacherMatches = useMemo(() => {
    if (isFullAdmin || isStudentOnly) {
      return { routineIds: new Set<string>(), rowIds: new Set<string>(), entryIds: new Set<string>() };
    }
    const routineIds = new Set<string>();
    const rowIds = new Set<string>();
    const entryIds = new Set<string>();
    for (const e of rt.allEntries) {
      if (entryMatchesTeacher(e, userId, teacherCsIds, profile?.full_name)) {
        routineIds.add(e.routine_id);
        rowIds.add(e.row_id);
        entryIds.add(e.id);
      }
    }
    return { routineIds, rowIds, entryIds };
  }, [isFullAdmin, isStudentOnly, rt.allEntries, userId, teacherCsIds, profile?.full_name]);

  const studentAllowedRoutineIds = useMemo(() => {
    const ids = new Set<string>();
    if (!isStudentOnly || !studentScope) return ids;
    for (const row of rt.allRows) {
      if (rowMatchesStudentScope(row, studentScope)) {
        ids.add(row.routine_id);
      }
    }
    return ids;
  }, [isStudentOnly, studentScope, rt.allRows]);

  const showDeptWide = (isDeptScoped || isTeacherOnly) && routineScopeMode === "dept";

  const roleScopedRoutines = useMemo(() => {
    if (isFullAdmin) return rt.routines;
    if (!scopeLoaded) return [];
    if (isStudentOnly) {
      return rt.routines.filter((r) => studentAllowedRoutineIds.has(r.id));
    }
    if (showDeptWide) {
      return rt.routines.filter(
        (r) =>
          (Boolean(r.department_id) && (teachingDeptIds.has(r.department_id as string) || myDeptIds.includes(r.department_id as string))) ||
          myTeacherMatches.routineIds.has(r.id),
      );
    }
    // "आफ्नो मात्र" (My classes)
    return rt.routines.filter((r) => myTeacherMatches.routineIds.has(r.id));
  }, [isFullAdmin, scopeLoaded, isStudentOnly, showDeptWide, rt.routines, studentAllowedRoutineIds, teachingDeptIds, myDeptIds, myTeacherMatches]);

  const filteredRoutines = useMemo(() => {
    if (!academicYearFilter) return roleScopedRoutines;
    return roleScopedRoutines.filter(
      (r) => r.academic_year_id === academicYearFilter || r.academic_year_label === academicYearFilter,
    );
  }, [roleScopedRoutines, academicYearFilter]);

  const activeRoutine = useMemo(
    () =>
      filteredRoutines.find((r) => r.id === rt.selectedId) ??
      filteredRoutines[0] ??
      null,
    [filteredRoutines, rt.selectedId],
  );

  useEffect(() => {
    if (filteredRoutines.length > 0 && !filteredRoutines.some((r) => r.id === rt.selectedId)) {
      rt.setSelectedId(filteredRoutines[0].id);
    }
  }, [filteredRoutines, rt.selectedId, rt.setSelectedId]);

  const canEditActive =
    can.campusAdmin ||
    can.superAdmin ||
    (can.deptHead && !!activeRoutine?.department_id && myDeptIds.includes(activeRoutine.department_id));

  const editableDepartments = useMemo(
    () => (isDeptScoped ? rt.departments.filter((d) => myDeptIds.includes(d.id)) : rt.departments),
    [isDeptScoped, rt.departments, myDeptIds],
  );

  const [mode, setMode] = useState<"view" | "build" | "teachers">("view");
  const [yearFilter, setYearFilter] = useState("");
  const [dayFilter, setDayFilter] = useState<number | null>(null);
  const [printLayout, setPrintLayout] = useState<"auto" | "compact" | "daywise">("auto");
  const [teacherFilter, setTeacherFilter] = useState("");

  const activeBelongsToMyDept = Boolean(
    showDeptWide &&
      activeRoutine?.department_id &&
      (teachingDeptIds.has(activeRoutine.department_id) || myDeptIds.includes(activeRoutine.department_id)),
  );

  const scopedRows = useMemo(() => {
    if (isFullAdmin || activeBelongsToMyDept) return rt.rows;
    if (!scopeLoaded) return [];
    if (isStudentOnly) {
      return studentScope ? rt.rows.filter((r) => rowMatchesStudentScope(r, studentScope)) : [];
    }
    return rt.rows.filter((r) => myTeacherMatches.rowIds.has(r.id));
  }, [isFullAdmin, activeBelongsToMyDept, scopeLoaded, isStudentOnly, studentScope, rt.rows, myTeacherMatches]);

  const scopedEntries = useMemo(() => {
    if (isFullAdmin || activeBelongsToMyDept) return rt.entries;
    if (!scopeLoaded) return [];
    if (isStudentOnly) {
      const allowedRowIds = new Set(scopedRows.map((r) => r.id));
      return rt.entries.filter((e) => allowedRowIds.has(e.row_id));
    }
    return rt.entries.filter((e) => entryMatchesTeacher(e, userId, teacherCsIds, profile?.full_name));
  }, [isFullAdmin, activeBelongsToMyDept, scopeLoaded, isStudentOnly, scopedRows, rt.entries, userId, teacherCsIds, profile?.full_name]);

  const hasDaywiseEntries = useMemo(
    () => scopedEntries.some((e) => e.days_of_week && e.days_of_week.length > 0),
    [scopedEntries],
  );
  const effectivePrintLayout: "compact" | "daywise" =
    printLayout === "auto" ? (hasDaywiseEntries ? "daywise" : "compact") : printLayout;

  // Create / Edit Routine Header Modal
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [draft, setDraft] = useState<RoutineDraft>({
    department_id: null,
    program_id: null,
    academic_year_id: null,
    faculty_label: "",
    program_name: "",
    academic_year_label: "",
    title: "",
    effective_from: "",
    effective_from_date: "",
    season: "summer",
    shift: "morning",
    note: DEFAULT_ROUTINE_NOTE,
    sig_left_name: "",
    sig_left_title: "Head of Department",
    sig_mid_name: "",
    sig_mid_title: "Assistant Campus Chief",
    sig_right_name: "",
    sig_right_title: "Campus Chief",
  });

  // Copy to Another Year / Season / Shift Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyYearId, setCopyYearId] = useState("");
  const [copySeason, setCopySeason] = useState<RoutineSeason>("summer");
  const [copyShift, setCopyShift] = useState<RoutineShift>("morning");
  const [copyEffectiveIso, setCopyEffectiveIso] = useState("");
  const [copyTitle, setCopyTitle] = useState("");
  const [copyBusy, setCopyBusy] = useState(false);

  const yearOptions = useMemo(
    () => Array.from(new Set(scopedRows.map((r) => r.year_label))),
    [scopedRows],
  );

  const draftDeptPrograms = useMemo(() => {
    if (!draft.department_id) return rt.programs;
    return rt.programs.filter((p) => p.department_id === draft.department_id);
  }, [rt.programs, draft.department_id]);

  const seasonLabel = (s: RoutineSeason) =>
    ({ summer: tx("गर्मी", "Summer"), winter: tx("जाडो", "Winter"), all: tx("सधैँ", "All-year") })[s];
  const shiftLabel = (sh: RoutineShift) =>
    ({ morning: tx("बिहान", "Morning"), day: tx("दिउँसो", "Day"), evening: tx("साँझ", "Evening") })[sh];

  const teacherScheduleRows = useMemo(() => {
    const routineMap = new Map(rt.routines.map((r) => [r.id, r]));
    const slotMap = new Map(rt.allSlots.map((s) => [s.id, s]));
    const rowMap = new Map(rt.allRows.map((r) => [r.id, r]));
    const teacherNameById = new Map(rt.teachers.map((t) => [t.id, t.fullName]));

    const allowedRoutineIds = new Set(roleScopedRoutines.map((r) => r.id));
    return rt.allEntries
      .filter((e) => e.teacher_user_id || e.teacher_name.trim())
      .filter((e) => {
        if (isFullAdmin) return true;
        if (isStudentOnly) return false;
        if (showDeptWide) return allowedRoutineIds.has(e.routine_id);
        return entryMatchesTeacher(e, userId, teacherCsIds, profile?.full_name);
      })
      .map((e) => {
        const routine = routineMap.get(e.routine_id);
        const slot = slotMap.get(e.slot_id);
        const row = rowMap.get(e.row_id);
        const fullTeacher = (e.teacher_user_id && teacherNameById.get(e.teacher_user_id)) || e.teacher_name;
        return {
          id: e.id,
          teacherFull: fullTeacher,
          program: routine?.program_name ?? "—",
          academicYear: routine?.academic_year_label ?? "—",
          year: row?.year_label ?? "—",
          group: row?.group_label ?? "",
          subject: e.subject_name,
          code: e.code_no,
          room: e.room_no,
          timeRange: slot?.time_range ?? "—",
          slotOrder: slot?.slot_order ?? 99,
          isOverride: e.is_force_override,
          overrideReason: e.override_reason,
        };
      })
      .filter((x) => !teacherFilter || x.teacherFull === teacherFilter)
      .sort((a, b) => a.teacherFull.localeCompare(b.teacherFull) || a.slotOrder - b.slotOrder);
  }, [rt.routines, rt.allSlots, rt.allRows, rt.allEntries, rt.teachers, teacherFilter, roleScopedRoutines, isFullAdmin, isStudentOnly, showDeptWide, userId, teacherCsIds, profile?.full_name]);

  const teacherFilterList = useMemo(
    () => Array.from(new Set(teacherScheduleRows.map((r) => r.teacherFull))).sort(),
    [teacherScheduleRows],
  );

  const openNewRoutine = () => {
    const activeYear = rt.academicYears.find((y) => y.is_active) ?? rt.academicYears[0] ?? null;
    const firstDept = editableDepartments[0] ?? null;
    const deptProgs = firstDept ? rt.programs.filter((p) => p.department_id === firstDept.id) : rt.programs;
    const firstProg = deptProgs[0] ?? null;
    const defaultStartIso = rt.lookupDefaultClassStart(firstDept?.id ?? null, activeYear?.id ?? null);
    const progTitle = firstProg ? pick(firstProg.name, firstProg.name_en) : "";

    setDraft({
      department_id: firstDept?.id ?? null,
      program_id: firstProg?.id ?? null,
      academic_year_id: activeYear?.id ?? null,
      faculty_label: firstDept ? pick(firstDept.name, firstDept.name_en) : "",
      program_name: progTitle,
      academic_year_label: activeYear?.name ?? "",
      title: progTitle ? `Daily Class Schedule of ${progTitle}` : "",
      effective_from: defaultStartIso ? formatYyMmDd(defaultStartIso, datePref) : "",
      effective_from_date: defaultStartIso,
      season: "summer",
      shift: "morning",
      note: DEFAULT_ROUTINE_NOTE,
      sig_left_name: firstDept ? rt.deptHeadByDept[firstDept.id] ?? "" : "",
      sig_left_title: "Head of Department",
      sig_mid_name: "",
      sig_mid_title: "Assistant Campus Chief",
      sig_right_name: rt.campusChiefName,
      sig_right_title: "Campus Chief",
    });
    setRoutineModalOpen(true);
  };

  const openEditRoutine = () => {
    if (!activeRoutine) return;
    setDraft({
      id: activeRoutine.id,
      department_id: activeRoutine.department_id,
      program_id: activeRoutine.program_id,
      academic_year_id: activeRoutine.academic_year_id,
      faculty_label: activeRoutine.faculty_label,
      program_name: activeRoutine.program_name,
      academic_year_label: activeRoutine.academic_year_label,
      title: activeRoutine.title,
      effective_from: activeRoutine.effective_from,
      effective_from_date: activeRoutine.effective_from_date ?? "",
      season: activeRoutine.season,
      shift: activeRoutine.shift,
      note: activeRoutine.note,
      sig_left_name: activeRoutine.sig_left_name || (activeRoutine.department_id ? rt.deptHeadByDept[activeRoutine.department_id] ?? "" : ""),
      sig_left_title: activeRoutine.sig_left_title,
      sig_mid_name: activeRoutine.sig_mid_name,
      sig_mid_title: activeRoutine.sig_mid_title,
      sig_right_name: activeRoutine.sig_right_name || rt.campusChiefName,
      sig_right_title: activeRoutine.sig_right_title,
    });
    setRoutineModalOpen(true);
  };

  const openCopyModal = () => {
    if (!activeRoutine) return;
    const nextYear = rt.academicYears.find((y) => y.id !== activeRoutine.academic_year_id) ?? rt.academicYears[0];
    const startIso = rt.lookupDefaultClassStart(activeRoutine.department_id, nextYear?.id ?? null);
    setCopyYearId(nextYear?.id ?? "");
    setCopySeason(activeRoutine.season);
    setCopyShift(activeRoutine.shift);
    setCopyEffectiveIso(startIso);
    setCopyTitle(activeRoutine.title);
    setCopyModalOpen(true);
  };

  const handleChangeDraftDepartment = (deptId: string) => {
    const dept = rt.departments.find((d) => d.id === deptId) ?? null;
    const deptProgs = deptId ? rt.programs.filter((p) => p.department_id === deptId) : rt.programs;
    const firstProg = deptProgs[0] ?? null;
    const progName = firstProg ? pick(firstProg.name, firstProg.name_en) : "";
    const defaultStartIso = rt.lookupDefaultClassStart(deptId || null, draft.academic_year_id);

    setDraft((prev) => ({
      ...prev,
      department_id: deptId || null,
      faculty_label: dept ? pick(dept.name, dept.name_en) : prev.faculty_label,
      program_id: firstProg?.id ?? null,
      program_name: progName,
      title: progName ? `Daily Class Schedule of ${progName}` : prev.title,
      sig_left_name: deptId && rt.deptHeadByDept[deptId] ? rt.deptHeadByDept[deptId] : prev.sig_left_name,
      effective_from_date: defaultStartIso || prev.effective_from_date,
      effective_from: defaultStartIso ? formatYyMmDd(defaultStartIso, datePref) : prev.effective_from,
    }));
  };

  const handleChangeDraftProgram = (progId: string) => {
    const prog = rt.programs.find((p) => p.id === progId) ?? null;
    const progName = prog ? pick(prog.name, prog.name_en) : "";
    setDraft((prev) => ({
      ...prev,
      program_id: progId || null,
      program_name: progName,
      title: progName ? `Daily Class Schedule of ${progName}` : prev.title,
    }));
  };

  const handleChangeDraftAcademicYear = (yearId: string) => {
    const yr = rt.academicYears.find((y) => y.id === yearId) ?? null;
    const defaultStartIso = rt.lookupDefaultClassStart(draft.department_id, yearId || null);
    setDraft((prev) => ({
      ...prev,
      academic_year_id: yearId || null,
      academic_year_label: yr?.name ?? "",
      effective_from_date: defaultStartIso || prev.effective_from_date,
      effective_from: defaultStartIso ? formatYyMmDd(defaultStartIso, datePref) : prev.effective_from,
    }));
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.program_name.trim() || !draft.title.trim()) {
      toast.error(tx("कार्यक्रमको नाम र शीर्षक अनिवार्य छ।", "Program name and title are required."));
      return;
    }
    const finalDraft: RoutineDraft = {
      ...draft,
      effective_from: draft.effective_from_date
        ? formatYyMmDd(draft.effective_from_date, datePref)
        : draft.effective_from,
    };
    const res = await rt.saveRoutine(finalDraft);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(tx("दैनिक कक्षा तालिका सुरक्षित भयो।", "Daily class routine saved."));
    setRoutineModalOpen(false);
    setMode("build");
  };

  const handleConfirmCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRoutine) return;
    const yr = rt.academicYears.find((y) => y.id === copyYearId);
    setCopyBusy(true);
    const res = await rt.copyRoutineToYear({
      sourceRoutineId: activeRoutine.id,
      targetAcademicYearId: yr?.id ?? null,
      targetAcademicYearLabel: yr?.name ?? activeRoutine.academic_year_label,
      targetSeason: copySeason,
      targetShift: copyShift,
      targetTitle: copyTitle,
      targetEffectiveFrom: copyEffectiveIso ? formatYyMmDd(copyEffectiveIso, datePref) : "",
      targetEffectiveDate: copyEffectiveIso,
    });
    setCopyBusy(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(tx("रूटिन अर्को वर्ष / सिफ्टमा सफलतापूर्वक सारियो।", "Routine copied to target year/shift."));
    setCopyModalOpen(false);
    setAcademicYearFilter("");
    setMode("build");
  };

  const exportTable = (): ExportTable => {
    const visibleRows = yearFilter ? scopedRows.filter((r) => r.year_label === yearFilter) : scopedRows;
    if (effectivePrintLayout === "daywise") {
      const usedDays = new Set<number>();
      let hasSpecific = false;
      scopedEntries.forEach((e) => {
        if (e.days_of_week && e.days_of_week.length > 0) {
          hasSpecific = true;
          e.days_of_week.forEach((d) => usedDays.add(d));
        }
      });
      const wDays =
        dayFilter !== null
          ? [dayFilter]
          : hasSpecific
          ? [...(usedDays.has(0) ? [0, 1, 2, 3, 4, 5] : [1, 2, 3, 4, 5]), ...(usedDays.has(6) ? [6] : [])]
          : [0, 1, 2, 3, 4, 5];
      const dayRows: string[][] = [];
      for (const row of visibleRows) {
        const rEntries = scopedEntries.filter((x) => x.row_id === row.id);
        for (const d of wDays) {
          const wd = ROUTINE_WEEKDAYS[d];
          dayRows.push([
            `${row.year_label}${row.group_label ? ` (${row.group_label})` : ""}`,
            wd ? (lang === "ne" ? wd.ne : wd.en) : String(d),
            ...rt.slots.map((s) => {
              if (s.is_break) return s.label || "Break";
              const m = rEntries.find((x) => x.slot_id === s.id && entryMatchesDay(x.days_of_week, d));
              if (!m) return "—";
              return [m.teacher_name, `${m.subject_name}${m.code_no ? ` (${m.code_no})` : ""}`].filter(Boolean).join(" — ");
            }),
            row.effective_from || activeRoutine?.effective_from || "—",
          ]);
        }
      }
      return {
        title: activeRoutine ? `${activeRoutine.title} ${activeRoutine.academic_year_label}` : "Daily Class Routine",
        campus: campusName,
        meta: [
          [tx("कार्यक्रम", "Program"), activeRoutine?.program_name ?? "—"],
          [tx("मौसम / सिफ्ट", "Season / Shift"), activeRoutine ? `${seasonLabel(activeRoutine.season)} · ${shiftLabel(activeRoutine.shift)}` : "—"],
          [tx("लागू मिति", "Effective from"), activeRoutine?.effective_from ?? "—"],
        ],
        headers: [
          tx("सेमेस्टर / कक्षा", "Semester (Batch)"),
          tx("बार", "Day"),
          ...rt.slots.map((s) => `${s.time_range}${s.is_break ? " (Break)" : ""}`),
          tx("कैफियत", "Remarks"),
        ],
        rows: dayRows,
      };
    }
    return {
      title: activeRoutine ? `${activeRoutine.title} ${activeRoutine.academic_year_label}` : "Daily Class Routine",
      campus: campusName,
      meta: [
        [tx("कार्यक्रम", "Program"), activeRoutine?.program_name ?? "—"],
        [tx("मौसम / सिफ्ट", "Season / Shift"), activeRoutine ? `${seasonLabel(activeRoutine.season)} · ${shiftLabel(activeRoutine.shift)}` : "—"],
        [tx("लागू मिति", "Effective from"), activeRoutine?.effective_from ?? "—"],
      ],
      headers: [
        tx("वर्ष / कक्षा", "Year"),
        tx("समूह / सेक्सन", "Group"),
        ...rt.slots.map((s) => `${s.time_range}${s.is_break ? " (Break)" : ""}`),
        tx("लागू मिति", "Effective From"),
      ],
      rows: visibleRows.map((row) => [
        row.year_label,
        row.group_label || "—",
        ...rt.slots.map((s) => {
          if (s.is_break) return s.label || "Break";
          const list = scopedEntries.filter((x) => x.row_id === row.id && x.slot_id === s.id && (dayFilter === null || entryMatchesDay(x.days_of_week, dayFilter)));
          if (list.length === 0) return "—";
          return list
            .map((e) => {
              const badge = dayFilter === null ? formatDaysBadge(e.days_of_week, lang) : "";
              const info = [e.subject_name, e.code_no ? `Code:${e.code_no}` : "", e.room_no ? `R:${e.room_no}` : "", e.teacher_name].filter(Boolean).join(" | ");
              return badge ? `[${badge}] ${info}` : info;
            })
            .filter(Boolean)
            .join(" / ") || "—";
        }),
        row.effective_from || activeRoutine?.effective_from || "—",
      ]),
    };
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="page-title">{tx("दैनिक कक्षा तालिका (Daily Class Routine)", "Daily Class Routine")}</h1>
          <p className="helper mt-1">
            {tx("विभाग → कार्यक्रम → वर्ष/सेमेस्टर अनुसारको रूटिन, जाडो/गर्मी/सिफ्ट समय सेटिङ, Clash Guard र अर्को वर्षमा सार्ने सुविधा।", "Department → Program → Year/Sem routine with Season/Shift timing, Clash Guard, and copy-to-year.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canCreate && (
            <button type="button" className="btn text-xs" disabled={!rt.tableReady} onClick={openNewRoutine}>
              <Plus className="h-4 w-4" aria-hidden="true" /> {tx("नयाँ रूटिन बनाउनुहोस्", "New routine")}
            </button>
          )}
          {activeRoutine && mode === "view" && (
            <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar">
              <button type="button" className="btn-ghost btn-sm shrink-0 whitespace-nowrap" onClick={() => downloadWord(exportTable(), "daily-class-routine")}>
                <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word
              </button>
              <button type="button" className="btn-ghost btn-sm shrink-0 whitespace-nowrap" onClick={() => downloadExcel(exportTable(), "daily-class-routine")}>
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel
              </button>
              <button type="button" className="btn btn-sm shrink-0 whitespace-nowrap" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट / PDF", "Print / PDF")}
              </button>
            </div>
          )}
        </div>
      </div>

      {!rt.tableReady && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 print:hidden">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx("दैनिक कक्षा तालिका चलाउन Supabase SQL Editor मा v21 SQL migration चलाउनुहोस्।", "Run the v21 SQL migration in Supabase SQL Editor to enable unified daily class routines.")}</span>
        </div>
      )}

      {/* Navigation & Selector Bar */}
      <div className="card flex flex-wrap items-center gap-2.5 print:hidden">
        {(isFullAdmin || isDeptScoped || roleScopedRoutines.length > 1) && (
          <select
            className="field w-40 py-1.5 text-xs"
            value={academicYearFilter}
            onChange={(e) => setAcademicYearFilter(e.target.value)}
            aria-label={tx("शैक्षिक वर्ष फिल्टर", "Filter by academic year")}
          >
            <option value="">{tx("सबै शैक्षिक वर्ष", "All academic years")}</option>
            {rt.academicYears.map((y) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
          </select>
        )}

        <select
          className="field max-w-sm flex-1 py-1.5 text-xs font-medium"
          value={activeRoutine?.id ?? ""}
          onChange={(e) => { rt.setSelectedId(e.target.value); setYearFilter(""); }}
        >
          {filteredRoutines.length === 0 ? (
            <option value="">{tx("कुनै रूटिन भेटिएन", "No routines found")}</option>
          ) : (
            filteredRoutines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.program_name} · {r.academic_year_label || "—"} ({seasonLabel(r.season)}/{shiftLabel(r.shift)}) — {r.title}
              </option>
            ))
          )}
        </select>

        {activeRoutine && mode === "view" && (
          <>
            {yearOptions.length > 1 && (
              <select
                className="field w-40 py-1.5 text-xs"
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label={tx("कक्षा छान्नुहोस्", "Filter by class/year")}
              >
                <option value="">{tx("सबै कक्षाहरू", "All classes")}</option>
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            )}
            <select
              className="field w-40 py-1.5 text-xs"
              value={dayFilter === null ? "" : String(dayFilter)}
              onChange={(e) => setDayFilter(e.target.value === "" ? null : Number(e.target.value))}
              aria-label={tx("बार छान्नुहोस्", "Filter by weekday")}
            >
              <option value="">{tx("सबै बार", "All days")}</option>
              {ROUTINE_WEEKDAYS.map((wd) => (
                <option key={wd.id} value={wd.id}>{lang === "ne" ? wd.ne : wd.en}</option>
              ))}
            </select>
            {(isTeacherOnly || isDeptScoped) && (
              <div className="inline-flex rounded-lg border border-indigo-200 bg-indigo-50/60 p-0.5 text-[11px] dark:border-indigo-800 dark:bg-indigo-950/40">
                <button
                  type="button"
                  onClick={() => { setRoutineScopeMode("mine"); setYearFilter(""); }}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${routineScopeMode === "mine" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
                >
                  {tx("आफ्नो मात्र", "My classes")}
                </button>
                <button
                  type="button"
                  onClick={() => { setRoutineScopeMode("dept"); setYearFilter(""); }}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${routineScopeMode === "dept" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
                >
                  {tx("विभागको पूरा", "Department full")}
                </button>
              </div>
            )}
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setPrintLayout("compact")}
                className={`rounded-md px-2 py-1 font-medium ${effectivePrintLayout === "compact" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
              >
                {tx("फिक्स (BBS)", "Compact")}
              </button>
              <button
                type="button"
                onClick={() => setPrintLayout("daywise")}
                className={`rounded-md px-2 py-1 font-medium ${effectivePrintLayout === "daywise" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
              >
                {tx("बारअनुसार (MBS)", "Day-by-Day")}
              </button>
            </div>
          </>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMode("view")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${mode === "view" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट दृश्य", "Print view")}
            </button>
            {canEditActive && (
              <button
                type="button"
                onClick={() => setMode("build")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${mode === "build" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
              >
                <Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> {tx("स्मार्ट बिल्डर", "Smart builder")}
              </button>
            )}
            {!isStudentOnly && (
              <button
                type="button"
                onClick={() => setMode("teachers")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${mode === "teachers" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
              >
                <Users className="h-3.5 w-3.5" aria-hidden="true" /> {tx("शिक्षक तालिका", "Teacher schedule")}
              </button>
            )}
          </div>

          {activeRoutine && canEditActive && (
            <>
              <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={openCopyModal} title={tx("अर्को वर्ष वा सिफ्टमा सार्नुहोस्", "Copy to another year/shift")}>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" /> {tx("अर्को वर्षमा सार्नुहोस्", "Copy to year")}
              </button>
              <button type="button" className="btn-ghost px-2.5 py-1 text-xs" onClick={openEditRoutine}>
                {tx("शीर्षक / हस्ताक्षर", "Header / Signatures")}
              </button>
              <button
                type="button"
                className="btn-ghost px-2 py-1 text-xs text-rose-600"
                onClick={async () => {
                  if (!window.confirm(tx("यो पूरै रूटिन मेटाउने?", "Delete this entire routine?"))) return;
                  const err = await rt.deleteRoutine(activeRoutine.id);
                  if (err) toast.error(err);
                  else toast.success(tx("मेटियो", "Deleted"));
                }}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {rt.error && <div className="card text-sm text-red-700">{rt.error}</div>}

      {/* MODE 1: OFFICIAL PRINT MATRIX */}
      {mode === "view" && (
        activeRoutine ? (
          <RoutinePrintMatrix
            routine={activeRoutine}
            campusName={campusName}
            slots={rt.slots}
            rows={scopedRows}
            entries={scopedEntries}
            yearFilter={yearFilter}
            dayFilter={dayFilter}
            layoutMode={effectivePrintLayout}
            editable={false}
          />
        ) : (
          <div className="card py-12 text-center text-sm text-slate-500">
            {rt.loading || !scopeLoaded
              ? tx("लोड हुँदैछ…", "Loading…")
              : isStudentOnly
              ? tx("तपाईंको कक्षाको दैनिक तालिका अहिलेसम्म प्रकाशित भएको छैन।", "No daily class routine has been published for your class yet.")
              : isTeacherOnly
              ? tx("तपाईंको नाममा अहिलेसम्म कुनै कक्षा तालिका तोकिएको छैन।", "No classes are assigned to you in the routine yet.")
              : tx("अहिलेसम्म कुनै दैनिक कक्षा तालिका बनाइएको छैन। माथिको 'नयाँ रूटिन बनाउनुहोस्' बटनबाट सुरु गर्नुहोस्।", "No daily class routine created yet. Click 'New routine' above to get started.")}
          </div>
        )
      )}

      {/* MODE 2: SMART BUILDER */}
      {mode === "build" && activeRoutine && canEditActive && (
        <RoutineSmartBuilder
          routine={activeRoutine}
          classes={rt.classes}
          sections={rt.sections}
          classSubjects={rt.classSubjects}
          teachers={rt.teachers}
          slots={rt.slots}
          rows={rt.rows}
          entries={rt.entries}
          timeTemplates={rt.timeTemplates}
          templateTableReady={rt.templateTableReady}
          orgClashCandidates={rt.orgClashCandidates}
          onApplyTemplate={rt.applyTimeTemplate}
          onSaveTemplate={rt.saveTimeTemplate}
          onDeleteTemplate={rt.deleteTimeTemplate}
          onAddSlot={rt.addSlot}
          onDeleteSlot={rt.deleteSlot}
          onAddRow={rt.addRow}
          onDeleteRow={rt.deleteRow}
          onSaveEntry={rt.saveEntry}
          onClearEntry={rt.clearEntry}
        />
      )}

      {/* MODE 3: CROSS-CAMPUS TEACHER SCHEDULE OVERVIEW */}
      {mode === "teachers" && (
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold">{tx("क्याम्पसभरिका शिक्षकहरूको दैनिक कार्यतालिका", "Campus-wide teacher daily schedule")}</h2>
              <p className="text-xs text-slate-500">{tx("सबै विभाग र कार्यक्रमका रूटिनहरू मिलाएर देखाइएको शिक्षक कार्यभार।", "Combined daily periods across all departments and programs.")}</p>
            </div>
            {(isFullAdmin || showDeptWide) && (
              <select className="field w-56 py-1.5 text-xs" value={teacherFilter} onChange={(e) => setTeacherFilter(e.target.value)}>
                <option value="">{tx("सबै शिक्षकहरू", "All teachers")}</option>
                {teacherFilterList.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            )}
          </div>

          {!teacherScheduleRows.length ? (
            <p className="py-6 text-center text-xs text-slate-500">{tx("कुनै शिक्षकको तालिका भेटिएन।", "No teacher assignments found.")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-700">
                    <th className="py-2 pr-3">{tx("शिक्षक", "Teacher")}</th>
                    <th className="py-2 pr-3">{tx("समय", "Time")}</th>
                    <th className="py-2 pr-3">{tx("कार्यक्रम / कक्षा", "Program / Class")}</th>
                    <th className="py-2 pr-3">{tx("विषय (कोड)", "Subject (Code)")}</th>
                    <th className="py-2 pr-3">{tx("कोठा नं.", "Room")}</th>
                    <th className="py-2">{tx("स्थिति", "Status")}</th>
                  </tr>
                </thead>
                <tbody>
                  {teacherScheduleRows.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800">
                      <td className="py-2 pr-3 font-semibold">{r.teacherFull}</td>
                      <td className="py-2 pr-3 whitespace-nowrap">{r.timeRange}</td>
                      <td className="py-2 pr-3">{r.program} ({r.academicYear}) · {r.year}{r.group ? ` (${r.group})` : ""}</td>
                      <td className="py-2 pr-3">{r.subject}{r.code ? ` (${r.code})` : ""}</td>
                      <td className="py-2 pr-3">{r.room || "—"}</td>
                      <td className="py-2">
                        {r.isOverride ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300" title={r.overrideReason}>
                            {tx("ओभरराइड", "Force Override")}{r.overrideReason ? `: ${r.overrideReason}` : ""}
                          </span>
                        ) : (
                          <span className="text-emerald-700">{tx("सामान्य", "OK")}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ATTRACTIVE CREATE / EDIT ROUTINE HEADER MODAL */}
      {routineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden">
          <form onSubmit={handleSaveRoutine} className="max-h-[92vh] w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between bg-gradient-to-r from-indigo-600 to-indigo-700 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                  <CalendarRange className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {draft.id ? tx("दैनिक कक्षा तालिका सेटिङ सम्पादन", "Edit Daily Class Routine Settings") : tx("नयाँ दैनिक कक्षा तालिका बनाउनुहोस्", "Create New Daily Class Routine")}
                  </h3>
                  <p className="text-xs text-indigo-100">
                    {tx("विभाग र शैक्षिक वर्ष छान्दा विभागीय प्रमुख, क्याम्पस प्रमुख र कक्षा सुरु मिति स्वतः भरिन्छ।", "Department head, Campus Chief, and class start date auto-fill from master settings.")}
                  </p>
                </div>
              </div>
              <button type="button" className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white" onClick={() => setRoutineModalOpen(false)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[68vh] space-y-4 overflow-y-auto p-5">
              {/* Section 1: Master Hierarchy */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {tx("१. विभाग, कार्यक्रम र शैक्षिक वर्ष", "1. Department, Program & Academic Year")}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("विभाग *", "Department *")}</label>
                    <select className="field mt-1 text-sm" value={draft.department_id ?? ""} onChange={(e) => handleChangeDraftDepartment(e.target.value)}>
                      <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                      {editableDepartments.map((d) => (
                        <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("कार्यक्रम (विभाग अन्तर्गत) *", "Program (under department) *")}</label>
                    <select className="field mt-1 text-sm" value={draft.program_id ?? ""} onChange={(e) => handleChangeDraftProgram(e.target.value)}>
                      <option value="">{tx("कार्यक्रम छान्नुहोस्…", "Select program…")}</option>
                      {draftDeptPrograms.map((p) => (
                        <option key={p.id} value={p.id}>{pick(p.name, p.name_en)}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("शैक्षिक वर्ष (Master)", "Academic Year (Master)")}</label>
                    <select className="field mt-1 text-sm" value={draft.academic_year_id ?? ""} onChange={(e) => handleChangeDraftAcademicYear(e.target.value)}>
                      <option value="">{tx("शैक्षिक वर्ष छान्नुहोस्…", "Select academic year…")}</option>
                      {rt.academicYears.map((y) => (
                        <option key={y.id} value={y.id}>{y.name}{y.is_active ? " ★" : ""}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("प्रिन्ट संकाय शीर्षक", "Faculty print header")}</label>
                    <input className="field mt-1 text-sm" value={draft.faculty_label} onChange={(e) => setDraft({ ...draft, faculty_label: e.target.value })} placeholder="Faculty of Management" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("रूटिन शीर्षक *", "Routine title *")}</label>
                    <input className="field mt-1 text-sm" required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Daily Class Schedule of Bachelor in Business Studies (BBS)" />
                  </div>
                </div>
              </div>

              {/* Section 2: Effective Date (BS/AD Calendar) + Season & Shift */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {tx("२. लागू मिति, मौसम र सिफ्ट", "2. Effective Date, Season & Shift")}
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <DateField
                      label={tx("लागू मिति (Effective From)", "Effective From")}
                      value={draft.effective_from_date}
                      onChange={(iso) =>
                        setDraft((prev) => ({
                          ...prev,
                          effective_from_date: iso,
                          effective_from: iso ? formatYyMmDd(iso, datePref) : "",
                        }))
                      }
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">{tx("मौसम (समय)", "Season")}</label>
                    <select className="field h-11 text-sm" value={draft.season} onChange={(e) => setDraft({ ...draft, season: e.target.value as RoutineSeason })}>
                      <option value="summer">{tx("गर्मी (Summer)", "Summer")}</option>
                      <option value="winter">{tx("जाडो (Winter)", "Winter")}</option>
                      <option value="all">{tx("सधैँ एउटै (All-year)", "All-year")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium">{tx("सिफ्ट (Shift)", "Shift")}</label>
                    <select className="field h-11 text-sm" value={draft.shift} onChange={(e) => setDraft({ ...draft, shift: e.target.value as RoutineShift })}>
                      <option value="morning">{tx("बिहान (Morning)", "Morning")}</option>
                      <option value="day">{tx("दिउँसो (Day)", "Day")}</option>
                      <option value="evening">{tx("साँझ (Evening)", "Evening")}</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("तलको द्रष्टव्य (Footer Note)", "Footer note")}</label>
                  <textarea className="field mt-1 min-h-16 text-xs" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
                </div>
              </div>

              {/* Section 3: Auto-filled Signatories */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {tx("३. आधिकारिक हस्ताक्षर (स्वतः भरिएको, सच्याउन मिल्ने)", "3. Official Signatories (auto-filled, editable)")}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-slate-500">{tx("विभागीय प्रमुख (स्वतः)", "Head of Department (auto)")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_left_name} onChange={(e) => setDraft({ ...draft, sig_left_name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">{tx("बायाँ पद", "Left title")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_left_title} onChange={(e) => setDraft({ ...draft, sig_left_title: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">{tx("सहायक क्याम्पस प्रमुख", "Assistant Campus Chief")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_mid_name} onChange={(e) => setDraft({ ...draft, sig_mid_name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">{tx("बीच पद", "Center title")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_mid_title} onChange={(e) => setDraft({ ...draft, sig_mid_title: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">{tx("क्याम्पस प्रमुख (स्वतः)", "Campus Chief (auto)")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_right_name} onChange={(e) => setDraft({ ...draft, sig_right_name: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">{tx("दायाँ पद", "Right title")}</label>
                    <input className="field mt-1 text-sm" value={draft.sig_right_title} onChange={(e) => setDraft({ ...draft, sig_right_title: e.target.value })} />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-700 dark:bg-slate-800/60">
              <button type="button" className="btn-ghost text-xs" onClick={() => setRoutineModalOpen(false)}>{tx("रद्द गर्नुहोस्", "Cancel")}</button>
              <button type="submit" className="btn text-xs">
                <Save className="h-4 w-4" aria-hidden="true" /> {tx("सुरक्षित गर्नुहोस्", "Save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* COPY ROUTINE TO ANOTHER YEAR / SEASON / SHIFT MODAL */}
      {copyModalOpen && activeRoutine && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm print:hidden">
          <form onSubmit={handleConfirmCopy} className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-indigo-700 px-5 py-3.5 text-white">
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <Copy className="h-4 w-4" aria-hidden="true" />
                {tx("रूटिन अर्को वर्ष / सिफ्टमा सार्नुहोस्", "Copy Routine to Another Year / Shift")}
              </h3>
              <button type="button" className="rounded-lg p-1 text-white/80 hover:bg-white/15" onClick={() => setCopyModalOpen(false)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {tx("यस रूटिनका सबै घण्टी, कक्षा, विषय, कोठा र शिक्षकहरू नयाँ शैक्षिक वर्ष वा मौसम/सिफ्टमा कपी हुन्छन्।", "All periods, classes, subjects, rooms, and teachers will be copied cleanly.")}
              </p>
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("लक्षित शैक्षिक वर्ष", "Target Academic Year")}</label>
                <select
                  className="field mt-1 text-sm"
                  value={copyYearId}
                  onChange={(e) => {
                    const yId = e.target.value;
                    setCopyYearId(yId);
                    const startIso = rt.lookupDefaultClassStart(activeRoutine.department_id, yId || null);
                    if (startIso) setCopyEffectiveIso(startIso);
                  }}
                >
                  {rt.academicYears.map((y) => (
                    <option key={y.id} value={y.id}>{y.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("मौसम", "Season")}</label>
                  <select className="field mt-1 text-sm" value={copySeason} onChange={(e) => setCopySeason(e.target.value as RoutineSeason)}>
                    <option value="summer">{tx("गर्मी", "Summer")}</option>
                    <option value="winter">{tx("जाडो", "Winter")}</option>
                    <option value="all">{tx("सधैँ", "All-year")}</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("सिफ्ट", "Shift")}</label>
                  <select className="field mt-1 text-sm" value={copyShift} onChange={(e) => setCopyShift(e.target.value as RoutineShift)}>
                    <option value="morning">{tx("बिहान", "Morning")}</option>
                    <option value="day">{tx("दिउँसो", "Day")}</option>
                    <option value="evening">{tx("साँझ", "Evening")}</option>
                  </select>
                </div>
              </div>
              <DateField label={tx("नयाँ लागू मिति", "New Effective From")} value={copyEffectiveIso} onChange={setCopyEffectiveIso} />
              <div>
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("शीर्षक", "Title")}</label>
                <input className="field mt-1 text-sm" value={copyTitle} onChange={(e) => setCopyTitle(e.target.value)} required />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-slate-700 dark:bg-slate-800/60">
              <button type="button" className="btn-ghost text-xs" onClick={() => setCopyModalOpen(false)}>{tx("रद्द", "Cancel")}</button>
              <button type="submit" disabled={copyBusy} className="btn text-xs">
                <Copy className="h-4 w-4" aria-hidden="true" /> {copyBusy ? tx("सार्दैछ…", "Copying…") : tx("कपी गर्नुहोस्", "Copy routine")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
