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
  onClearEntry: (rowId: string, slotId: string) => Promise<string | null>;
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
  const { tx, pick } = useT();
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

  // Cell editor modal
  const [editing, setEditing] = useState<{ row: RoutineRow; slot: RoutineSlot } | null>(null);
  const [cellCsId, setCellCsId] = useState("");
  const [cellSubject, setCellSubject] = useState("");
  const [cellCode, setCellCode] = useState("");
  const [cellRoom, setCellRoom] = useState("");
  const [cellTeacherId, setCellTeacherId] = useState("");
  const [cellTeacherName, setCellTeacherName] = useState("");
  const [forceOverride, setForceOverride] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [savingCell, setSavingCell] = useState(false);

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

  const entryMap = useMemo(() => {
    const m = new Map<string, RoutineEntry>();
    entries.forEach((e) => m.set(`${e.row_id}|${e.slot_id}`, e));
    return m;
  }, [entries]);

  const openEditor = (row: RoutineRow, slot: RoutineSlot) => {
    if (slot.is_break) return;
    const ex = entryMap.get(`${row.id}|${slot.id}`);
    setEditing({ row, slot });
    setCellCsId(ex?.class_subject_id ?? "");
    setCellSubject(ex?.subject_name ?? "");
    setCellCode(ex?.code_no ?? "");
    setCellRoom(ex?.room_no || row.default_room || "");
    setCellTeacherId(ex?.teacher_user_id ?? "");
    setCellTeacherName(ex?.teacher_name ?? "");
    setForceOverride(Boolean(ex?.is_force_override));
    setOverrideReason(ex?.override_reason ?? "");
  };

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
    const span = parseSlotSpan(editing.slot.start_time, editing.slot.end_time, editing.slot.time_range);
    return detectOrgClashes(
      {
        routineId: routine.id,
        rowId: editing.row.id,
        slotId: editing.slot.id,
        span,
        teacherUserId: cellTeacherId || null,
        teacherName: cellTeacherName,
        roomNo: cellRoom,
      },
      orgClashCandidates,
    );
  }, [editing, routine.id, cellTeacherId, cellTeacherName, cellRoom, orgClashCandidates]);

  const hasClash = liveClashes.length > 0;
  const canSubmitCell = !hasClash || forceOverride;

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (hasClash && !forceOverride) {
      toast.error(tx("समय जुधेको छ! जबरजस्ती सेभ गर्न तलको Force Save विकल्पमा चेक गर्नुहोस्।", "Schedule clash detected! Check Force Save below to override."));
      return;
    }
    setSavingCell(true);
    const err = await onSaveEntry({
      rowId: editing.row.id,
      slotId: editing.slot.id,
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
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 shadow-xs hover:bg-indigo-600 hover:text-white dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300"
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
                  const entry = entryMap.get(`${row.id}|${slot.id}`);
                  const filled = Boolean(entry && (entry.subject_name || entry.teacher_name));
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => openEditor(row, slot)}
                      className={`group flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                        entry?.is_force_override
                          ? "border-amber-400 bg-amber-50/60 hover:border-amber-500 dark:border-amber-700 dark:bg-amber-950/30"
                          : filled
                          ? "border-indigo-200 bg-white hover:border-indigo-400 hover:shadow-sm dark:border-slate-700 dark:bg-slate-900"
                          : "border-dashed border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-slate-500">
                        <span>{slot.label || "P"} · {slot.time_range}</span>
                        {entry?.is_force_override && (
                          <span className="rounded bg-amber-200 px-1 py-0.5 text-[9px] font-bold text-amber-900" title={entry.override_reason}>
                            {tx("ओभरराइड", "Override")}
                          </span>
                        )}
                      </div>
                      {filled && entry ? (
                        <div className="mt-1.5 space-y-0.5">
                          <div className="truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                            {entry.subject_name || "—"}
                            {entry.code_no && <span className="ml-1 font-normal text-slate-500">({entry.code_no})</span>}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                            <span className="truncate font-medium text-indigo-700 dark:text-indigo-300">{entry.teacher_name || "—"}</span>
                            {entry.room_no && <span className="ml-1 shrink-0 text-[10px] text-slate-500">R:{entry.room_no}</span>}
                          </div>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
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
                  const err = await onClearEntry(editing.row.id, editing.slot.id);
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
