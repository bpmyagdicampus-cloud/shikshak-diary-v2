import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Clock,
  Plus,
  X,
  Save,
  AlertTriangle,
  ShieldAlert,
  Trash2,
  Sparkles,
  Sun,
  BookOpen,
  Settings2,
} from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import DateField, { formatYyMmDd } from "../common/DateField";
import TimeTemplatesModal from "./TimeTemplatesModal";
import { daysOverlap, formatDaysBadge, normalizeDays, ROUTINE_WEEKDAYS } from "../../lib/routineDays";
import {
  detectOrgClashes,
  makeTeacherInitials,
  parseSlotSpan,
  type OrgClashCandidate,
} from "../../lib/routineHelpers";
import type {
  ClassOption,
  ClassSubjectOption,
  DailyRoutine,
  RoutineEntry,
  RoutineRow,
  RoutineSlot,
  RoutineTimeTemplate,
  SaveEntryInput,
  SectionOption,
  TeacherOption,
  TimeTemplateDraft,
} from "../../hooks/useDailyRoutines";

interface Props {
  routine: DailyRoutine;
  classes: ClassOption[];
  sections: SectionOption[];
  classSubjects: ClassSubjectOption[];
  teachers: TeacherOption[];
  slots: RoutineSlot[];
  rows: RoutineRow[];
  entries: RoutineEntry[];
  timeTemplates: RoutineTimeTemplate[];
  templateTableReady: boolean;
  orgClashCandidates: OrgClashCandidate[];
  onApplyTemplate: (routineId: string, tpl: RoutineTimeTemplate) => Promise<string | null>;
  onSaveTemplate: (draft: TimeTemplateDraft) => Promise<string | null>;
  onDeleteTemplate: (id: string) => Promise<string | null>;
  onAddSlot: (startTime: string, endTime: string, label: string, isBreak: boolean) => Promise<string | null>;
  onDeleteSlot: (id: string) => Promise<string | null>;
  onAddRow: (
    yearLabel: string,
    groupLabel: string,
    effectiveFrom: string,
    effectiveFromDate: string,
    classId: string | null,
    sectionId: string | null,
    defaultRoom: string,
  ) => Promise<string | null>;
  onDeleteRow: (id: string) => Promise<string | null>;
  onSaveEntry: (input: SaveEntryInput) => Promise<string | null>;
  onClearEntry: (rowId: string, slotId: string, entryId?: string) => Promise<string | null>;
}

export default function RoutineSmartBuilder({
  routine,
  classes,
  sections,
  classSubjects,
  teachers,
  slots,
  rows,
  entries,
  timeTemplates,
  templateTableReady,
  orgClashCandidates,
  onApplyTemplate,
  onSaveTemplate,
  onDeleteTemplate,
  onAddSlot,
  onDeleteSlot,
  onAddRow,
  onDeleteRow,
  onSaveEntry,
  onClearEntry,
}: Props) {
  const { tx, lang, pick } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");

  // Slot creator & Time Templates Modal
  const [slotStart, setSlotStart] = useState("09:50");
  const [slotEnd, setSlotEnd] = useState("10:35");
  const [slotLabel, setSlotLabel] = useState("");
  const [slotIsBreak, setSlotIsBreak] = useState(false);
  const [applyingPreset, setApplyingPreset] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  // Row creator strictly filtered to this routine's Program -> Classes
  const [rowClassId, setRowClassId] = useState("");
  const [rowSectionId, setRowSectionId] = useState("");
  const [rowYearLabel, setRowYearLabel] = useState("");
  const [rowGroupLabel, setRowGroupLabel] = useState("");
  const [rowDefaultRoom, setRowDefaultRoom] = useState("");
  const [rowEffectiveIso, setRowEffectiveIso] = useState(routine.effective_from_date ?? "");

  // Cell editor modal (Static = Fixed period all days, Flexible = Day + Period rows)
  const [editing, setEditing] = useState<{ row: RoutineRow; slot: RoutineSlot } | null>(null);
  const [cellCsId, setCellCsId] = useState("");
  const [cellEntryId, setCellEntryId] = useState<string | null>(null);
  const [cellMode, setCellMode] = useState<"static" | "flexible">("static");
  const [flexRows, setFlexRows] = useState<{ id?: string; slotId: string; days: number[] }[]>([]);
  const [initialFlexEntries, setInitialFlexEntries] = useState<{ id: string; slotId: string }[]>([]);
  const [cellSubject, setCellSubject] = useState("");
  const [cellCode, setCellCode] = useState("");
  const [cellRoom, setCellRoom] = useState("");
  const [cellTeacherId, setCellTeacherId] = useState("");
  const [cellTeacherName, setCellTeacherName] = useState("");
  const [forceOverride, setForceOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [savingCell, setSavingCell] = useState(false);

  const nonBreakSlots = useMemo(() => slots.filter((sl) => !sl.is_break), [slots]);

  // Strictly filter Classes by routine's program_id first, then department_id
  const eligibleClasses = useMemo(() => {
    if (routine.program_id) {
      const byProg = classes.filter((c) => c.program_id === routine.program_id);
      if (byProg.length > 0) return byProg;
    }
    if (routine.department_id) {
      const byDept = classes.filter((c) => c.department_id === routine.department_id);
      if (byDept.length > 0) return byDept;
    }
    return classes;
  }, [classes, routine.program_id, routine.department_id]);

  const rowClassSections = useMemo(
    () => (rowClassId ? sections.filter((s) => s.class_id === rowClassId) : []),
    [sections, rowClassId],
  );

  const entriesByCell = useMemo(() => {
    const m = new Map<string, RoutineEntry[]>();
    entries.forEach((e) => {
      const k = `${e.row_id}|${e.slot_id}`;
      const list = m.get(k) ?? [];
      list.push(e);
      m.set(k, list);
    });
    for (const list of m.values()) {
      list.sort((a, b) => (a.days_of_week?.[0] ?? -1) - (b.days_of_week?.[0] ?? -1));
    }
    return m;
  }, [entries]);

  const loadEntryIntoForm = (row: RoutineRow, slot: RoutineSlot, ex?: RoutineEntry) => {
    setCellEntryId(ex?.id ?? null);
    const norm = normalizeDays(ex?.days_of_week);
    if (norm && ex) {
      // Flexible mode: load this entry + any other flexible entries of the same subject in this row
      const siblingFlex = entries.filter(
        (e) =>
          e.row_id === row.id &&
          normalizeDays(e.days_of_week) !== null &&
          ((ex.class_subject_id && e.class_subject_id === ex.class_subject_id) ||
            (!ex.class_subject_id && e.subject_name.trim().toLowerCase() === ex.subject_name.trim().toLowerCase())),
      );
      const list = siblingFlex.length > 0 ? siblingFlex : [ex];
      setCellMode("flexible");
      setFlexRows(
        list.map((item) => ({
          id: item.id,
          slotId: item.slot_id,
          days: normalizeDays(item.days_of_week) ?? [],
        })),
      );
      setInitialFlexEntries(list.map((item) => ({ id: item.id, slotId: item.slot_id })));
    } else {
      setCellMode("static");
      setFlexRows([{ id: ex?.id, slotId: slot.id, days: [1, 2, 3] }]);
      setInitialFlexEntries(ex ? [{ id: ex.id, slotId: slot.id }] : []);
    }
    setCellCsId(ex?.class_subject_id ?? "");
    setCellSubject(ex?.subject_name ?? "");
    setCellCode(ex?.code_no ?? "");
    setCellRoom(ex?.room_no || row.default_room || "");
    setCellTeacherId(ex?.teacher_user_id ?? "");
    setCellTeacherName(ex?.teacher_name ?? "");
    setForceOverride(Boolean(ex?.is_force_override));
    setOverrideReason(ex?.override_reason ?? "");
  };

  const openEditor = (row: RoutineRow, slot: RoutineSlot) => {
    if (slot.is_break) return;
    const list = entriesByCell.get(`${row.id}|${slot.id}`) ?? [];
    setEditing({ row, slot });
    loadEntryIntoForm(row, slot, list[0]);
  };

  const editingCellEntries = useMemo(() => {
    if (!editing) return [];
    return entriesByCell.get(`${editing.row.id}|${editing.slot.id}`) ?? [];
  }, [editing, entriesByCell]);

  const toggleFlexDay = (rowIdx: number, dayId: number) => {
    setFlexRows((prev) =>
      prev.map((fr, idx) =>
        idx !== rowIdx
          ? fr
          : {
              ...fr,
              days: fr.days.includes(dayId)
                ? fr.days.filter((d) => d !== dayId)
                : [...fr.days, dayId].sort((a, b) => a - b),
            },
      ),
    );
  };

  const updateFlexSlot = (rowIdx: number, newSlotId: string) => {
    setFlexRows((prev) => prev.map((fr, idx) => (idx === rowIdx ? { ...fr, slotId: newSlotId } : fr)));
  };

  const addFlexRow = () => {
    if (!editing) return;
    const usedDays = new Set(flexRows.flatMap((fr) => fr.days));
    const nextDay = [1, 2, 3, 4, 5, 0].find((d) => !usedDays.has(d));
    const otherSlot = nonBreakSlots.find((sl) => sl.id !== (flexRows[flexRows.length - 1]?.slotId ?? editing.slot.id)) ?? editing.slot;
    setFlexRows((prev) => [...prev, { slotId: otherSlot.id, days: nextDay !== undefined ? [nextDay] : [] }]);
  };

  const removeFlexRow = (rowIdx: number) => {
    setFlexRows((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== rowIdx) : prev));
  };

  const totalFlexPeriodsPerWeek = useMemo(() => {
    const uniq = new Set<string>();
    flexRows.forEach((fr) => fr.days.forEach((d) => uniq.add(`${fr.slotId}|${d}`)));
    return uniq.size;
  }, [flexRows]);

  const cellDayConflict = useMemo(() => {
    if (!editing) return false;
    if (cellMode === "static") {
      return editingCellEntries.some((other) => other.id !== cellEntryId && daysOverlap(other.days_of_week, null));
    }
    const editingIds = new Set(flexRows.map((fr) => fr.id).filter(Boolean) as string[]);
    // Check internal duplicate (slotId + day) within flexRows
    const seen = new Set<string>();
    for (const fr of flexRows) {
      for (const d of fr.days) {
        const key = `${fr.slotId}|${d}`;
        if (seen.has(key)) return true;
        seen.add(key);
      }
      const norm = normalizeDays(fr.days);
      if (!norm) continue;
      const othersInTargetCell = entriesByCell.get(`${editing.row.id}|${fr.slotId}`) ?? [];
      if (othersInTargetCell.some((other) => !editingIds.has(other.id) && daysOverlap(other.days_of_week, norm))) {
        return true;
      }
    }
    return false;
  }, [editing, editingCellEntries, entriesByCell, cellEntryId, cellMode, flexRows]);

  // STRICT subject filtering: ONLY subjects belonging to this exact class/year (program + year/sem)!
  const editorSubjects = useMemo(() => {
    if (!editing) return [];
    if (editing.row.class_id) {
      return classSubjects.filter((cs) => cs.classId === editing.row.class_id);
    }
    // Fallback if row wasn't linked to a master class_id: filter to classes of this routine's program
    const progClassIds = new Set(eligibleClasses.map((c) => c.id));
    return classSubjects.filter((cs) => progClassIds.has(cs.classId));
  }, [editing, classSubjects, eligibleClasses]);

  const handlePickClassSubject = (csId: string) => {
    setCellCsId(csId);
    const found = classSubjects.find((c) => c.id === csId);
    if (!found) return;
    setCellSubject(found.subjectName);
    if (found.subjectCode) setCellCode(found.subjectCode);
    if (found.teacherUserId) {
      setCellTeacherId(found.teacherUserId);
      setCellTeacherName(found.teacherName);
    }
    setForceOverride(false);
  };

  const handlePickTeacher = (tId: string) => {
    setCellTeacherId(tId);
    const found = teachers.find((t) => t.id === tId);
    if (found) setCellTeacherName(found.fullName);
    setForceOverride(false);
  };

  const liveClashes = useMemo(() => {
    if (!editing) return [];
    if (cellMode === "static") {
      const span = parseSlotSpan(editing.slot.start_time, editing.slot.end_time, editing.slot.time_range);
      return detectOrgClashes(
        {
          entryId: cellEntryId,
          routineId: routine.id,
          rowId: editing.row.id,
          slotId: editing.slot.id,
          daysOfWeek: null,
          span,
          teacherUserId: cellTeacherId || null,
          teacherName: cellTeacherName,
          roomNo: cellRoom,
        },
        orgClashCandidates,
      );
    }
    const editingIds = new Set(flexRows.map((fr) => fr.id).filter(Boolean) as string[]);
    const filteredCandidates = orgClashCandidates.filter((c) => !c.entryId || !editingIds.has(c.entryId));
    const slotById = new Map(slots.map((sl) => [sl.id, sl]));
    const combined: ReturnType<typeof detectOrgClashes> = [];
    const dedup = new Set<string>();
    for (const fr of flexRows) {
      const norm = normalizeDays(fr.days);
      if (!norm) continue;
      const targetSlot = slotById.get(fr.slotId);
      if (!targetSlot) continue;
      const span = parseSlotSpan(targetSlot.start_time, targetSlot.end_time, targetSlot.time_range);
      const found = detectOrgClashes(
        {
          entryId: fr.id ?? null,
          routineId: routine.id,
          rowId: editing.row.id,
          slotId: fr.slotId,
          daysOfWeek: norm,
          span,
          teacherUserId: cellTeacherId || null,
          teacherName: cellTeacherName,
          roomNo: cellRoom,
        },
        filteredCandidates,
      );
      for (const item of found) {
        const key = `${item.kind}|${item.routineTitle}|${item.yearLabel}|${item.subjectName}|${item.timeRange}`;
        if (!dedup.has(key)) {
          dedup.add(key);
          combined.push(item);
        }
      }
    }
    return combined;
  }, [editing, cellMode, cellEntryId, flexRows, slots, routine.id, cellTeacherId, cellTeacherName, cellRoom, orgClashCandidates]);

  const hasClash = liveClashes.length > 0;
  const canSubmitCell = !hasClash || forceOverride;

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (hasClash && !forceOverride) {
      toast.error(tx("समय जुधेको छ! जबरजस्ती सेभ गर्न तलको Force Save विकल्पमा चेक गर्नुहोस्।", "Schedule clash detected! Check Force Save below to override."));
      return;
    }
    if (cellMode === "flexible") {
      if (flexRows.length === 0 || flexRows.some((fr) => fr.days.length === 0 || !fr.slotId)) {
        toast.error(tx("हरेक पङ्क्तिमा पिरियड समय र कम्तीमा एउटा बार छान्नुहोस्।", "Select a period time and at least one weekday in each row."));
        return;
      }
      if (cellDayConflict) {
        toast.error(tx("छानिएको बार र समयमा अर्को विषय जुधेको छ। फरक बार वा समय छान्नुहोस्।", "Selected day and period overlaps with another subject. Pick non-overlapping days or periods."));
        return;
      }
      setSavingCell(true);
      // Remove any flexible entries of this subject that were deleted from the list
      const keptIds = new Set(flexRows.map((fr) => fr.id).filter(Boolean) as string[]);
      for (const old of initialFlexEntries) {
        if (!keptIds.has(old.id)) {
          await onClearEntry(editing.row.id, old.slotId, old.id);
        }
      }
      for (const fr of flexRows) {
        const err = await onSaveEntry({
          id: fr.id,
          rowId: editing.row.id,
          slotId: fr.slotId,
          daysOfWeek: normalizeDays(fr.days),
          classSubjectId: cellCsId || null,
          teacherUserId: cellTeacherId || null,
          subjectName: cellSubject,
          codeNo: cellCode,
          roomNo: cellRoom,
          teacherName: cellTeacherName,
          isForceOverride: hasClash && forceOverride,
          overrideReason: hasClash && forceOverride ? overrideReason : "",
        });
        if (err) {
          setSavingCell(false);
          toast.error(err);
          return;
        }
      }
      setSavingCell(false);
      toast.success(
        hasClash && forceOverride
          ? tx("चेतावनी सहित जबरजस्ती सुरक्षित गरियो।", "Saved with force-override.")
          : tx("बार र समय अनुसार तालिका सुरक्षित भयो।", "Flexible schedule saved."),
      );
      setEditing(null);
      return;
    }

    // Static mode
    if (cellDayConflict) {
      toast.error(tx("यो पिरियडमा पहिले नै अर्को विषय छ। फरक बार राख्न Flexible मोड छान्नुहोस्।", "Another subject already exists in this period. Switch to Flexible mode for day-wise scheduling."));
      return;
    }
    setSavingCell(true);
    const err = await onSaveEntry({
      id: cellEntryId ?? undefined,
      rowId: editing.row.id,
      slotId: editing.slot.id,
      daysOfWeek: null,
      classSubjectId: cellCsId || null,
      teacherUserId: cellTeacherId || null,
      subjectName: cellSubject,
      codeNo: cellCode,
      roomNo: cellRoom,
      teacherName: cellTeacherName,
      isForceOverride: hasClash && forceOverride,
      overrideReason: hasClash && forceOverride ? overrideReason : "",
    });
    setSavingCell(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(
      hasClash && forceOverride
        ? tx("चेतावनी सहित जबरजस्ती सुरक्षित गरियो।", "Saved with force-override.")
        : tx("कक्ष सुरक्षित भयो।", "Period saved."),
    );
    setEditing(null);
  };

  return (
    <div className="space-y-5 print:hidden">
      {/* STEP 1 & 2 */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Step 1: UI-Editable Season/Shift Time Templates + Custom Slots */}
        <div className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              {tx("१. पिरियड समय (मौसम / सिफ्ट अनुसार)", "1. Period times (by Season / Shift)")}
            </h2>
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
              {tx("SQC र डायरीमा स्वतः लागू", "Auto-synced to SQC & Diary")}
            </span>
          </div>

          {/* Dynamic Season / Shift Time Templates + Settings Button */}
          <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200">
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("जाडो / गर्मी / सिफ्ट अनुसार १-क्लिक समय टेम्प्लेट:", "1-click Season / Shift time templates:")}
              </div>
              <button
                type="button"
                onClick={() => setTemplatesOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 shadow-sm hover:bg-indigo-600 hover:text-white dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("समय टेम्प्लेट सेटिङ", "Time Settings")}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {timeTemplates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  disabled={applyingPreset}
                  onClick={async () => {
                    if (!window.confirm(tx(`यो रूटिनको समय '${tpl.name}' मा परिवर्तन गर्ने? (पहिले भरिएका विषय र शिक्षक सुरक्षित रहनेछन्)`, `Switch period times to '${tpl.name}'? (Existing subjects & teachers are preserved)`))) return;
                    setApplyingPreset(true);
                    const err = await onApplyTemplate(routine.id, tpl);
                    setApplyingPreset(false);
                    if (err) toast.error(err);
                    else toast.success(tx("मौसम/सिफ्ट अनुसार समय अद्यावधिक भयो।", "Period times updated."));
                  }}
                  className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-600 hover:text-white dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
                  title={
                    tpl.break_after_period > 0 && tpl.break_minutes > 0
                      ? tx(`P${tpl.break_after_period} पछि ${tpl.break_minutes} मिनेट ब्रेक`, `${tpl.break_minutes}m break after P${tpl.break_after_period}`)
                      : tx("ब्रेक छैन", "No break")
                  }
                >
                  {tpl.name}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input type="time" className="field w-28 py-1 text-xs" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} title={tx("सुरु", "Start")} />
            <span className="text-xs text-slate-400">→</span>
            <input type="time" className="field w-28 py-1 text-xs" value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} title={tx("समाप्त", "End")} />
            <input className="field w-20 py-1 text-xs" placeholder={slotIsBreak ? "Break" : "P6"} value={slotLabel} onChange={(e) => setSlotLabel(e.target.value)} />
            <label className="inline-flex items-center gap-1 text-xs">
              <input type="checkbox" checked={slotIsBreak} onChange={(e) => setSlotIsBreak(e.target.checked)} />
              {tx("ब्रेक", "Break")}
            </label>
            <button
              type="button"
              className="btn py-1.5 text-xs"
              onClick={async () => {
                if (!slotStart || !slotEnd || slotEnd <= slotStart) {
                  toast.error(tx("सुरु र समाप्त समय सही भर्नुहोस्।", "Enter valid start and end times."));
                  return;
                }
                const err = await onAddSlot(slotStart, slotEnd, slotLabel, slotIsBreak);
                if (err) toast.error(err);
                else { setSlotLabel(""); setSlotIsBreak(false); }
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {tx("थप्नुहोस्", "Add")}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {slots.map((s) => (
              <div
                key={s.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] ${s.is_break ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300" : "border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"}`}
              >
                <span className="font-semibold">{s.label || (s.is_break ? "Break" : "P")}</span>
                <span>{s.time_range}</span>
                <button
                  type="button"
                  className="text-rose-500 hover:text-rose-700"
                  onClick={async () => {
                    const err = await onDeleteSlot(s.id);
                    if (err) toast.error(err);
                  }}
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Step 2: Add Year / Semester / Class Row (Master-filtered + BS/AD Calendar DateField) */}
        <div className="card space-y-3">
          <h2 className="text-sm font-semibold">
            {tx(`२. ${routine.program_name} अन्तर्गतका वर्ष / सेमेस्टर थप्नुहोस्`, `2. Add Year / Semester rows under ${routine.program_name}`)}
          </h2>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <label className="text-xs text-slate-500">{tx("वर्ष / सेमेस्टर (Master सेटिङबाट) *", "Year / Semester (from Master) *")}</label>
              <select
                className="field mt-1 py-1.5 text-xs"
                value={rowClassId}
                onChange={(e) => {
                  const id = e.target.value;
                  setRowClassId(id);
                  setRowSectionId("");
                  const c = eligibleClasses.find((x) => x.id === id);
                  if (c) setRowYearLabel(pick(c.name, c.name_en));
                }}
              >
                <option value="">{tx("कक्षा / वर्ष छान्नुहोस्…", "Select class / year…")}</option>
                {eligibleClasses.map((c) => (
                  <option key={c.id} value={c.id}>{pick(c.name, c.name_en)}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-500">{tx("सेक्सन / समूह (वैकल्पिक)", "Section / Group (optional)")}</label>
              <select
                className="field mt-1 py-1.5 text-xs"
                value={rowSectionId}
                disabled={!rowClassSections.length}
                onChange={(e) => {
                  const id = e.target.value;
                  setRowSectionId(id);
                  const s = rowClassSections.find((x) => x.id === id);
                  if (s) setRowGroupLabel(s.name);
                }}
              >
                <option value="">{tx("सेक्सन छान्नुहोस्…", "Select section…")}</option>
                {rowClassSections.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs text-slate-500">{tx("प्रिन्टमा देखिने वर्ष लेबल", "Print label (e.g. First)")}</label>
              <input className="field mt-1 py-1.5 text-xs" value={rowYearLabel} onChange={(e) => setRowYearLabel(e.target.value)} placeholder="e.g. First / Sem I" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-500">{tx("समूह लेबल", "Group")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={rowGroupLabel} onChange={(e) => setRowGroupLabel(e.target.value)} placeholder="English Group" />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("डिफल्ट कोठा", "Default room")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={rowDefaultRoom} onChange={(e) => setRowDefaultRoom(e.target.value)} placeholder="110" />
              </div>
            </div>

            <div className="sm:col-span-2 flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex-1">
                <DateField
                  label={tx("लागू मिति (Effective From)", "Effective From")}
                  value={rowEffectiveIso}
                  onChange={setRowEffectiveIso}
                />
              </div>
              <button
                type="button"
                className="btn h-11 shrink-0 px-4 text-xs"
                onClick={async () => {
                  if (!rowYearLabel.trim()) {
                    toast.error(tx("वर्ष वा कक्षाको नाम छान्नुहोस्।", "Select a class or enter year label."));
                    return;
                  }
                  const formattedEff = rowEffectiveIso
                    ? formatYyMmDd(rowEffectiveIso, datePref)
                    : routine.effective_from;
                  const err = await onAddRow(
                    rowYearLabel,
                    rowGroupLabel,
                    formattedEff,
                    rowEffectiveIso,
                    rowClassId || null,
                    rowSectionId || null,
                    rowDefaultRoom,
                  );
                  if (err) toast.error(err);
                  else {
                    setRowGroupLabel("");
                    setRowSectionId("");
                    setRowDefaultRoom("");
                  }
                }}
              >
                <Plus className="h-4 w-4" aria-hidden="true" /> {tx("कक्षा पङ्क्ति थप्नुहोस्", "Add class row")}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STEP 3: Card-based Period Assignment Board */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            {tx("३. पिरियड असाइनमेन्ट बोर्ड (कुनै कार्डमा क्लिक गरी विषय र शिक्षक तोक्नुहोस्)", "3. Period assignment board (click any card to assign)")}
          </h2>
          <span className="text-xs text-slate-500">
            {tx("सम्बन्धित कार्यक्रम र वर्षका विषय मात्र छनोटमा आउँछन्।", "Only subjects belonging to that program & year appear in selection.")}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="card py-8 text-center text-sm text-slate-500">
            {tx("माथि '२. वर्ष / सेमेस्टर थप्नुहोस्' बाट पहिलो कक्षा थप्नुहोस्।", "Add your first class row in Step 2 above.")}
          </div>
        ) : (
          rows.map((row) => (
            <div key={row.id} className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{row.year_label}</span>
                  {row.group_label && (
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
                      {row.group_label}
                    </span>
                  )}
                  {row.default_room && (
                    <span className="text-xs text-slate-500">{tx(`कोठा: ${row.default_room}`, `Room: ${row.default_room}`)}</span>
                  )}
                  {row.effective_from && (
                    <span className="text-xs text-slate-400">· {row.effective_from}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-ghost px-2 py-1 text-xs text-rose-600"
                  onClick={async () => {
                    if (!window.confirm(tx("यो कक्षा पङ्क्ति मेटाउने?", "Delete this class row?"))) return;
                    const err = await onDeleteRow(row.id);
                    if (err) toast.error(err);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
                {slots.map((slot) => {
                  if (slot.is_break) {
                    return (
                      <div
                        key={slot.id}
                        className="flex flex-col items-center justify-center rounded-xl border border-dashed border-amber-300 bg-amber-50/50 p-2.5 text-center text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/20 dark:text-amber-300"
                      >
                        <div className="font-bold">{slot.label || tx("ब्रेक", "Break")}</div>
                        <div className="text-[11px] opacity-80">{slot.time_range}</div>
                      </div>
                    );
                  }
                  const cellEntries = entriesByCell.get(`${row.id}|${slot.id}`) ?? [];
                  const filled = cellEntries.length > 0;
                  const anyOverride = cellEntries.some((ce) => ce.is_force_override);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => openEditor(row, slot)}
                      className={`group flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                        anyOverride
                          ? "border-amber-400 bg-amber-50/60 hover:border-amber-500 dark:border-amber-700 dark:bg-amber-950/30"
                          : filled
                          ? "border-indigo-200 bg-white hover:border-indigo-400 hover:shadow-sm dark:border-slate-700 dark:bg-slate-900"
                          : "border-dashed border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-500">
                        <span>{slot.label || "P"} · {slot.time_range}</span>
                        {cellEntries.length > 1 && (
                          <span className="rounded bg-indigo-100 px-1 py-0.5 text-[9px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                            {tx(`${cellEntries.length} बार`, `${cellEntries.length} days`)}
                          </span>
                        )}
                      </div>
                      {filled ? (
                        <div className="mt-1.5 divide-y divide-slate-100 dark:divide-slate-800">
                          {cellEntries.map((ce) => {
                            const badge = formatDaysBadge(ce.days_of_week, lang);
                            return (
                              <div key={ce.id} className="space-y-0.5 py-1 first:pt-0 last:pb-0">
                                <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                                  {badge && (
                                    <span className="mr-1 rounded bg-indigo-50 px-1 py-0.5 text-[9.5px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                                      {badge}
                                    </span>
                                  )}
                                  {ce.subject_name || "—"}
                                  {ce.code_no && <span className="ml-1 font-normal text-slate-500">({ce.code_no})</span>}
                                </div>
                                <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                                  <span className="truncate font-medium text-indigo-700 dark:text-indigo-300">{ce.teacher_name || "—"}</span>
                                  {ce.room_no && <span className="ml-1 shrink-0 text-[10px] text-slate-500">R:{ce.room_no}</span>}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="mt-2 text-center text-[11px] text-slate-400 group-hover:text-indigo-600">
                          + {tx("विषय / शिक्षक तोक्नुहोस्", "Assign subject")}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
              {/* साप्ताहिक विषय पिरियड गणना (Weekly Load Strip) */}
              {(() => {
                const rowEntries = entries.filter((e) => e.row_id === row.id && e.subject_name.trim());
                if (rowEntries.length === 0) return null;
                const counts = new Map<string, { label: string; count: number }>();
                for (const re of rowEntries) {
                  const key = re.code_no ? `${re.subject_name} (${re.code_no})` : re.subject_name;
                  const add = re.days_of_week && re.days_of_week.length > 0 ? re.days_of_week.length : 6;
                  const prev = counts.get(key);
                  counts.set(key, { label: key, count: (prev?.count ?? 0) + add });
                }
                return (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
                    <span className="font-semibold text-slate-500">{tx("साप्ताहिक भार:", "Weekly load:")}</span>
                    {Array.from(counts.values()).map((item) => (
                      <span
                        key={item.label}
                        className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {item.label}: <b className="text-indigo-700 dark:text-indigo-300">{item.count}</b>/{tx("हप्ता", "wk")}
                      </span>
                    ))}
                  </div>
                );
              })()}
            </div>
          ))
        )}
      </div>

      {/* TIME TEMPLATES SETTINGS MODAL */}
      <TimeTemplatesModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        templates={timeTemplates}
        tableReady={templateTableReady}
        onSave={onSaveTemplate}
        onDelete={onDeleteTemplate}
      />

      {/* ATTRACTIVE PERIOD ASSIGNMENT MODAL */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <form onSubmit={handleSaveCell} className="max-h-[92vh] w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            {/* Branded Modal Header */}
            <div className="flex items-start justify-between bg-gradient-to-r from-indigo-600 to-indigo-700 px-5 py-4 text-white">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15">
                  <BookOpen className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {editing.row.year_label}
                    {editing.row.group_label ? ` (${editing.row.group_label})` : ""}
                  </h3>
                  <p className="text-xs text-indigo-100">
                    {routine.program_name} · {editing.slot.label ? `${editing.slot.label} · ` : ""}{editing.slot.time_range}
                  </p>
                </div>
              </div>
              <button type="button" className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white" onClick={() => setEditing(null)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-[70vh] space-y-4 overflow-y-auto p-5">
              {/* Multi-day Entry Switcher for this Period */}
              {editingCellEntries.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 p-2 dark:border-slate-700 dark:bg-slate-800/60">
                  {editingCellEntries.map((ce) => {
                    const badge = formatDaysBadge(ce.days_of_week, lang) || tx("फिक्स", "Static");
                    const active = cellEntryId === ce.id;
                    return (
                      <button
                        key={ce.id}
                        type="button"
                        onClick={() => loadEntryIntoForm(editing.row, editing.slot, ce)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          active
                            ? "bg-indigo-600 text-white"
                            : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-indigo-50 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                        }`}
                      >
                        {badge} · {ce.subject_name || "—"}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setCellEntryId(null);
                      setCellMode("flexible");
                      const used = new Set(editingCellEntries.flatMap((x) => x.days_of_week ?? []));
                      const remaining = [1, 2, 3, 4, 5, 0].filter((d) => !used.has(d));
                      setFlexRows([{ slotId: editing.slot.id, days: remaining.length > 0 ? [remaining[0]] : [] }]);
                      setInitialFlexEntries([]);
                      setCellCsId("");
                      setCellSubject("");
                      setCellCode("");
                      setCellRoom(editing.row.default_room || "");
                      setCellTeacherId("");
                      setCellTeacherName("");
                      setForceOverride(false);
                      setOverrideReason("");
                    }}
                    className={`rounded-lg border border-dashed px-2.5 py-1 text-xs font-semibold transition ${
                      cellEntryId === null
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-300 text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50/60"
                    }`}
                  >
                    + {tx("अर्को बारको विषय थप्नुहोस्", "Add another subject")}
                  </button>
                </div>
              )}

              {/* Static vs Flexible Mode Toggle */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setCellMode("static")}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      cellMode === "static"
                        ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {tx("Static (फिक्स पिरियड)", "Static (Fixed Period)")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCellMode("flexible");
                      if (flexRows.length === 0) {
                        setFlexRows([{ id: cellEntryId ?? undefined, slotId: editing.slot.id, days: [1, 2, 3] }]);
                      }
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                      cellMode === "flexible"
                        ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {tx("Flexible (बार र समय अनुसार)", "Flexible (By Day & Time)")}
                  </button>
                </div>

                {cellMode === "static" ? (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {tx("सबै बार यही पिरियडमा एउटै विषय फिक्स बस्छ।", "Same subject stays fixed in this period for all days.")}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {tx("बार र पिरियड/समय तालिका (यो विषयको लागि):", "Day & Period/Time schedule (for this subject):")}
                      </span>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200">
                        {tx(`जम्मा: ${totalFlexPeriodsPerWeek} पिरियड/हप्ता`, `Total: ${totalFlexPeriodsPerWeek} / week`)}
                      </span>
                    </div>

                    {flexRows.map((fr, rowIdx) => (
                      <div key={rowIdx} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-900">
                        <div className="flex items-center gap-2">
                          <select
                            className="field flex-1 py-1 text-xs"
                            value={fr.slotId}
                            onChange={(e) => updateFlexSlot(rowIdx, e.target.value)}
                          >
                            {nonBreakSlots.map((sl) => (
                              <option key={sl.id} value={sl.id}>
                                {sl.label ? `${sl.label} · ` : ""}{sl.time_range}
                              </option>
                            ))}
                          </select>
                          {flexRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeFlexRow(rowIdx)}
                              className="rounded-md p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title={tx("यो पङ्क्ति हटाउनुहोस्", "Remove row")}
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {ROUTINE_WEEKDAYS.map((wd) => {
                            const active = fr.days.includes(wd.id);
                            return (
                              <button
                                key={wd.id}
                                type="button"
                                onClick={() => toggleFlexDay(rowIdx, wd.id)}
                                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                                  active
                                    ? "bg-indigo-600 text-white"
                                    : "bg-slate-50 text-slate-700 ring-1 ring-slate-200 hover:bg-indigo-50 dark:bg-slate-800 dark:text-slate-200 dark:ring-slate-700"
                                }`}
                              >
                                {lang === "ne" ? wd.ne : wd.en}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={addFlexRow}
                      className="inline-flex items-center gap-1 rounded-lg border border-dashed border-indigo-400 bg-indigo-50/50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70 dark:border-indigo-700 dark:bg-indigo-950/30 dark:text-indigo-300"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      {tx("अर्को बार / फरक समय थप्नुहोस्", "Add another day / period")}
                    </button>
                  </div>
                )}

                {cellDayConflict && (
                  <p className="text-[11px] font-medium text-rose-600">
                    {tx("चेतावनी: छानिएको बार र पिरियडमा अर्को विषय जुधेको छ।", "Warning: Selected day and period overlaps with another subject.")}
                  </p>
                )}
              </div>

              {/* Strictly filtered Subject Picker */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                <label className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  {tx(`${editing.row.year_label} का विषयहरू (छान्नेबित्तिकै कोड र शिक्षक स्वतः भरिन्छ)`, `Subjects of ${editing.row.year_label} (auto-fills code & teacher)`)}
                </label>
                <select
                  className="field mt-1.5 text-sm"
                  value={cellCsId}
                  onChange={(e) => handlePickClassSubject(e.target.value)}
                >
                  <option value="">
                    {editorSubjects.length
                      ? tx("— यस कक्षाको विषय छान्नुहोस् —", "— Select subject of this class —")
                      : tx("— यस कक्षामा सेटअप गरिएका विषय छैनन् (तल टाइप गर्नुहोस्) —", "— No subjects linked to this class yet (type below) —")}
                  </option>
                  {editorSubjects.map((cs) => (
                    <option key={cs.id} value={cs.id}>
                      {cs.subjectName}{cs.subjectCode ? ` (${cs.subjectCode})` : ""}{cs.teacherName ? ` — ${cs.teacherName}` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("प्रिन्टमा देखिने विषय *", "Subject (print label) *")}</label>
                  <input className="field mt-1 text-sm" required value={cellSubject} onChange={(e) => setCellSubject(e.target.value)} placeholder="e.g. ECO, Account" />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("कोड नं.", "Code No")}</label>
                  <input className="field mt-1 text-sm" value={cellCode} onChange={(e) => setCellCode(e.target.value)} placeholder="207" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("शिक्षक छान्नुहोस् (Clash जाँच)", "Select teacher (clash guard)")}</label>
                  <select className="field mt-1 text-sm" value={cellTeacherId} onChange={(e) => handlePickTeacher(e.target.value)}>
                    <option value="">{tx("शिक्षक छान्नुहोस्…", "Select teacher…")}</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>{t.fullName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("कोठा नं.", "Room No")}</label>
                  <input className="field mt-1 text-sm" value={cellRoom} onChange={(e) => setCellRoom(e.target.value)} placeholder="110" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">{tx("प्रिन्टमा देखिने शिक्षक नाम / छोटो रूप", "Teacher print label (name or initials)")}</label>
                  {cellTeacherName && cellTeacherName.includes(" ") && (
                    <button
                      type="button"
                      className="text-xs font-semibold text-indigo-600 hover:underline"
                      onClick={() => setCellTeacherName(makeTeacherInitials(cellTeacherName))}
                    >
                      {tx(`छोटो रूप (${makeTeacherInitials(cellTeacherName)})`, `Use initials (${makeTeacherInitials(cellTeacherName)})`)}
                    </button>
                  )}
                </div>
                <input className="field mt-1 text-sm" value={cellTeacherName} onChange={(e) => setCellTeacherName(e.target.value)} placeholder="e.g. BA, NPS" />
              </div>

              {/* LIVE ORG-WIDE CLASH GUARD */}
              {hasClash && (
                <div className="space-y-2.5 rounded-xl border-2 border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200">
                  <div className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {tx("समय जुध्यो! एउटै समयमा पहिले नै अर्को कक्षा तोकिएको छ:", "Schedule Clash Detected! Already assigned at an overlapping time:")}
                  </div>
                  <ul className="space-y-1 pl-1">
                    {liveClashes.map((c, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                        <span>
                          <strong>{c.kind === "teacher" ? tx("शिक्षक जुध्यो:", "Teacher clash:") : tx("कोठा जुध्यो:", "Room clash:")}</strong>{" "}
                          {c.programName} ({c.yearLabel}{c.groupLabel ? ` · ${c.groupLabel}` : ""}) — {c.subjectName || "—"} · {c.timeRange}
                          {c.roomNo ? ` (Room ${c.roomNo})` : ""}
                          {!c.sameRoutine && (
                            <span className="ml-1 rounded bg-rose-200 px-1 py-0.5 text-[10px] font-semibold text-rose-900">
                              {tx("अर्को विभाग/कार्यक्रम", "Other Dept/Program")}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="border-t border-rose-200 pt-2.5 dark:border-rose-800">
                    <label className="flex cursor-pointer items-start gap-2 font-semibold text-amber-900 dark:text-amber-200">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={forceOverride}
                        onChange={(e) => setForceOverride(e.target.checked)}
                      />
                      <span>
                        {tx("कोर्ष समय अगावै सकिएर वा विशेष कारणले खप्टिँदा पनि जबरजस्ती सेभ गर्नुहोस् (Force Save Override)", "Force Save Override (e.g. previous course completed early / intentional overlap)")}
                      </span>
                    </label>
                    {forceOverride && (
                      <input
                        className="field mt-2 py-1.5 text-xs"
                        placeholder={tx("ओभरराइडको कारण लेख्नुहोस् (वैकल्पिक)…", "Reason for force override (optional)…")}
                        value={overrideReason}
                        onChange={(e) => setOverrideReason(e.target.value)}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Clean Footer Bar */}
            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3.5 dark:border-slate-700 dark:bg-slate-800/60">
              <button
                type="button"
                className="btn-ghost text-xs text-rose-600"
                onClick={async () => {
                  const err = await onClearEntry(editing.row.id, editing.slot.id, cellEntryId ?? undefined);
                  if (err) toast.error(err);
                  else { toast.success(tx("खाली गरियो", "Cleared")); setEditing(null); }
                }}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" /> {tx("खाली गर्नुहोस्", "Clear")}
              </button>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-ghost text-xs" onClick={() => setEditing(null)}>{tx("बन्द", "Close")}</button>
                <button
                  type="submit"
                  disabled={savingCell || !canSubmitCell}
                  className={hasClash && forceOverride ? "btn bg-amber-600 hover:bg-amber-700 text-xs" : "btn text-xs"}
                >
                  <Save className="h-4 w-4" aria-hidden="true" />
                  {savingCell
                    ? tx("सेभ हुँदैछ…", "Saving…")
                    : hasClash && forceOverride
                    ? tx("जबरजस्ती सेभ", "Force Save")
                    : tx("सेभ गर्नुहोस्", "Save")}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
