import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Printer,
  Plus,
  Edit3,
  Eye,
  Trash2,
  Save,
  Clock,
  Info,
  X,
  Download,
  FileSpreadsheet,
} from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { downloadCsv, downloadExcel, type ExportTable } from "../lib/exporters";
import RoutinePrintMatrix from "../components/routine/RoutinePrintMatrix";
import {
  DEFAULT_ROUTINE_NOTE,
  useDailyRoutines,
  type RoutineDraft,
  type RoutineRow,
  type RoutineSlot,
} from "../hooks/useDailyRoutines";

export default function DailyClassRoutine() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const canEdit = can.campusAdmin || can.deptHead || can.superAdmin;

  const rt = useDailyRoutines();
  const activeRoutine = useMemo(
    () => rt.routines.find((r) => r.id === rt.selectedId) ?? null,
    [rt.routines, rt.selectedId],
  );

  const [mode, setMode] = useState<"view" | "build">("view");
  const [yearFilter, setYearFilter] = useState("");

  // Create / Edit Routine Modal
  const [routineModalOpen, setRoutineModalOpen] = useState(false);
  const [draft, setDraft] = useState<RoutineDraft>({
    department_id: null,
    faculty_label: "Faculty of Management",
    program_name: "BBS",
    academic_year_label: "2083/2084",
    title: "Daily Class Schedule of Bachelor in Business Studies (BBS)",
    effective_from: "",
    note: DEFAULT_ROUTINE_NOTE,
    sig_left_name: "",
    sig_left_title: "Head of Department",
    sig_mid_name: "",
    sig_mid_title: "Assistant Campus Chief",
    sig_right_name: "",
    sig_right_title: "Campus Chief",
  });

  // Slot (Period/Break) inline creator
  const [newSlotTime, setNewSlotTime] = useState("");
  const [newSlotLabel, setNewSlotLabel] = useState("");
  const [newSlotBreak, setNewSlotBreak] = useState(false);

  // Row (Year/Group) inline creator
  const [newYearLabel, setNewYearLabel] = useState("");
  const [newGroupLabel, setNewGroupLabel] = useState("");
  const [newRowEffective, setNewRowEffective] = useState("");

  // Cell editor modal
  const [editingCell, setEditingCell] = useState<{ row: RoutineRow; slot: RoutineSlot } | null>(null);
  const [cellSubject, setCellSubject] = useState("");
  const [cellCode, setCellCode] = useState("");
  const [cellRoom, setCellRoom] = useState("");
  const [cellTeacher, setCellTeacher] = useState("");
  const [savingCell, setSavingCell] = useState(false);

  const yearOptions = useMemo(
    () => Array.from(new Set(rt.rows.map((r) => r.year_label))),
    [rt.rows],
  );

  const openNewRoutine = () => {
    setDraft({
      department_id: rt.departments[0]?.id ?? null,
      faculty_label: "Faculty of Management",
      program_name: "",
      academic_year_label: "2083/2084",
      title: "",
      effective_from: "",
      note: DEFAULT_ROUTINE_NOTE,
      sig_left_name: "",
      sig_left_title: "Head of Department",
      sig_mid_name: "",
      sig_mid_title: "Assistant Campus Chief",
      sig_right_name: "",
      sig_right_title: "Campus Chief",
    });
    setRoutineModalOpen(true);
  };

  const openEditRoutine = () => {
    if (!activeRoutine) return;
    setDraft({
      id: activeRoutine.id,
      department_id: activeRoutine.department_id,
      faculty_label: activeRoutine.faculty_label,
      program_name: activeRoutine.program_name,
      academic_year_label: activeRoutine.academic_year_label,
      title: activeRoutine.title,
      effective_from: activeRoutine.effective_from,
      note: activeRoutine.note,
      sig_left_name: activeRoutine.sig_left_name,
      sig_left_title: activeRoutine.sig_left_title,
      sig_mid_name: activeRoutine.sig_mid_name,
      sig_mid_title: activeRoutine.sig_mid_title,
      sig_right_name: activeRoutine.sig_right_name,
      sig_right_title: activeRoutine.sig_right_title,
    });
    setRoutineModalOpen(true);
  };

  const handleSaveRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.program_name.trim() || !draft.title.trim()) {
      toast.error(tx("कार्यक्रमको नाम र शीर्षक अनिवार्य छ।", "Program name and title are required."));
      return;
    }
    const res = await rt.saveRoutine(draft);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success(tx("दैनिक कक्षा तालिका सुरक्षित भयो।", "Daily class routine saved."));
    setRoutineModalOpen(false);
    setMode("build");
  };

  const handleEditCell = (row: RoutineRow, slot: RoutineSlot) => {
    if (slot.is_break) return;
    const existing = rt.entries.find((e) => e.row_id === row.id && e.slot_id === slot.id);
    setEditingCell({ row, slot });
    setCellSubject(existing?.subject_name ?? "");
    setCellCode(existing?.code_no ?? "");
    setCellRoom(existing?.room_no ?? "");
    setCellTeacher(existing?.teacher_name ?? "");
  };

  const handleSaveCell = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCell) return;
    setSavingCell(true);
    const err = await rt.saveEntry(
      editingCell.row.id,
      editingCell.slot.id,
      cellSubject,
      cellCode,
      cellRoom,
      cellTeacher,
    );
    setSavingCell(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("कक्ष सुरक्षित भयो।", "Cell updated."));
    setEditingCell(null);
  };

  const exportTable = (): ExportTable => {
    const visibleRows = yearFilter ? rt.rows.filter((r) => r.year_label === yearFilter) : rt.rows;
    return {
      title: activeRoutine ? `${activeRoutine.title} ${activeRoutine.academic_year_label}` : "Daily Class Routine",
      campus: campusName,
      meta: [
        [tx("कार्यक्रम", "Program"), activeRoutine?.program_name ?? "—"],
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
          const e = rt.entries.find((x) => x.row_id === row.id && x.slot_id === s.id);
          if (!e || (!e.subject_name && !e.code_no && !e.teacher_name)) return "—";
          return [e.subject_name, e.code_no ? `Code:${e.code_no}` : "", e.room_no ? `R:${e.room_no}` : "", e.teacher_name].filter(Boolean).join(" | ");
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
            {tx("विभाग, कार्यक्रम र वर्ष/सेमेस्टर अनुसार पिरियड, समय, ब्रेक, विषय, कोड नं., कोठा नं. र शिक्षक सहितको प्रिन्टयोग्य रूटिन।", "Department, program, and year/semester-wise daily routine with periods, breaks, subjects, code no., room no., and teachers.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <button type="button" className="btn-primary text-xs" disabled={!rt.tableReady} onClick={openNewRoutine}>
              <Plus className="h-4 w-4" aria-hidden="true" /> {tx("नयाँ रूटिन बनाउनुहोस्", "New routine")}
            </button>
          )}
          {activeRoutine && (
            <>
              <button type="button" className="btn-ghost text-xs" onClick={() => downloadCsv(exportTable(), "daily-class-routine")}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" /> CSV
              </button>
              <button type="button" className="btn-ghost text-xs" onClick={() => downloadExcel(exportTable(), "daily-class-routine")}>
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" /> Excel
              </button>
              <button type="button" className="btn-primary text-xs" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट / PDF (Landscape)", "Print / PDF (Landscape)")}
              </button>
            </>
          )}
        </div>
      </div>

      {!rt.tableReady && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200 print:hidden">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{tx("दैनिक कक्षा तालिका चलाउन Supabase SQL Editor मा v19 SQL migration (daily_routines) चलाउनुहोस्।", "Run the v19 SQL migration (daily_routines) in Supabase SQL Editor to enable daily class routines.")}</span>
        </div>
      )}

      {/* Selector Bar */}
      <div className="card flex flex-wrap items-center gap-3 print:hidden">
        <select
          className="field max-w-sm py-1.5 text-xs font-medium"
          value={rt.selectedId}
          onChange={(e) => { rt.setSelectedId(e.target.value); setYearFilter(""); }}
        >
          {rt.routines.length === 0 ? (
            <option value="">{tx("कुनै रूटिन भेटिएन", "No routines yet")}</option>
          ) : (
            rt.routines.map((r) => (
              <option key={r.id} value={r.id}>
                {r.program_name} · {r.academic_year_label || "—"} — {r.title}
              </option>
            ))
          )}
        </select>

        {activeRoutine && (
          <>
            <select
              className="field w-44 py-1.5 text-xs"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              aria-label={tx("कक्षा छान्नुहोस्", "Filter by class/year")}
            >
              <option value="">{tx("सबै कक्षाहरू देखाउनुहोस्", "Show all classes")}</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setMode("view")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${mode === "view" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट दृश्य", "Print view")}
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setMode("build")}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${mode === "build" ? "bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300" : "text-slate-600 dark:text-slate-300"}`}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" /> {tx("सम्पादन गर्नुहोस्", "Edit routine")}
                  </button>
                )}
              </div>

              {canEdit && (
                <>
                  <button type="button" className="btn-ghost px-2 py-1 text-xs" onClick={openEditRoutine}>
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
          </>
        )}
      </div>

      {rt.error && <div className="card text-sm text-red-700">{rt.error}</div>}

      {/* BUILDER CONTROLS */}
      {activeRoutine && mode === "build" && canEdit && (
        <div className="grid gap-4 lg:grid-cols-2 print:hidden">
          {/* Slots (Periods & Breaks) */}
          <div className="card space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              {tx("पिरियड र ब्रेक समयहरू", "Periods & break slots")}
            </h2>
            <div className="flex flex-wrap gap-2">
              <input className="field w-36 py-1.5 text-xs" placeholder="e.g. 5:45-6:30AM" value={newSlotTime} onChange={(e) => setNewSlotTime(e.target.value)} />
              <input className="field w-24 py-1.5 text-xs" placeholder={newSlotBreak ? "Break" : "P6"} value={newSlotLabel} onChange={(e) => setNewSlotLabel(e.target.value)} />
              <label className="inline-flex items-center gap-1.5 text-xs">
                <input type="checkbox" checked={newSlotBreak} onChange={(e) => setNewSlotBreak(e.target.checked)} />
                {tx("ब्रेक हो", "Is Break")}
              </label>
              <button
                type="button"
                className="btn-primary py-1.5 text-xs"
                onClick={async () => {
                  if (!newSlotTime.trim()) return;
                  const err = await rt.addSlot(newSlotTime, newSlotLabel, newSlotBreak);
                  if (err) toast.error(err);
                  else { setNewSlotTime(""); setNewSlotLabel(""); setNewSlotBreak(false); }
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {tx("थप्नुहोस्", "Add")}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rt.slots.map((s) => (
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
                      const err = await rt.deleteSlot(s.id);
                      if (err) toast.error(err);
                    }}
                    title={tx("हटाउनुहोस्", "Remove")}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Rows (Year / Group) */}
          <div className="card space-y-3">
            <h2 className="text-sm font-semibold">{tx("वर्ष / कक्षा र समूहहरू", "Years / classes & groups")}</h2>
            <div className="grid gap-2 sm:grid-cols-4">
              <input className="field py-1.5 text-xs" placeholder={tx("वर्ष (जस्तै First)", "Year (e.g. First)")} value={newYearLabel} onChange={(e) => setNewYearLabel(e.target.value)} />
              <input className="field py-1.5 text-xs" placeholder={tx("समूह (वैकल्पिक)", "Group (optional)")} value={newGroupLabel} onChange={(e) => setNewGroupLabel(e.target.value)} />
              <input className="field py-1.5 text-xs" placeholder={tx("लागू मिति", "Effective from")} value={newRowEffective} onChange={(e) => setNewRowEffective(e.target.value)} />
              <button
                type="button"
                className="btn-primary py-1.5 text-xs"
                onClick={async () => {
                  if (!newYearLabel.trim()) {
                    toast.error(tx("वर्ष/कक्षाको नाम लेख्नुहोस्।", "Enter a year/class label."));
                    return;
                  }
                  const err = await rt.addRow(newYearLabel, newGroupLabel, newRowEffective);
                  if (err) toast.error(err);
                  else { setNewYearLabel(""); setNewGroupLabel(""); setNewRowEffective(""); }
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {tx("पङ्क्ति थप्नुहोस्", "Add row")}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {rt.rows.map((r) => (
                <div key={r.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-slate-700 dark:bg-slate-800">
                  <span className="font-semibold">{r.year_label}</span>
                  {r.group_label && <span className="text-indigo-600 dark:text-indigo-300">({r.group_label})</span>}
                  <button
                    type="button"
                    className="text-rose-500 hover:text-rose-700"
                    onClick={async () => {
                      if (!window.confirm(tx("यो पङ्क्ति र यसका विषयहरू मेटाउने?", "Delete this row and its entries?"))) return;
                      const err = await rt.deleteRow(r.id);
                      if (err) toast.error(err);
                    }}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeRoutine && mode === "build" && canEdit && (
        <div className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200 print:hidden">
          {tx("तलको तालिकाको कुनै पनि विषय/कोड/कोठा/शिक्षक कक्षमा क्लिक गरेर सीधै सम्पादन गर्नुहोस्।", "Click any subject, code, room, or teacher cell in the schedule below to edit it directly.")}
        </div>
      )}

      {/* Printable Official Matrix */}
      {activeRoutine ? (
        <RoutinePrintMatrix
          routine={activeRoutine}
          campusName={campusName}
          slots={rt.slots}
          rows={rt.rows}
          entries={rt.entries}
          yearFilter={yearFilter}
          editable={mode === "build" && canEdit}
          onEditCell={handleEditCell}
        />
      ) : (
        <div className="card py-12 text-center text-sm text-slate-500">
          {rt.loading
            ? tx("लोड हुँदैछ…", "Loading…")
            : tx("अहिलेसम्म कुनै दैनिक कक्षा तालिका बनाइएको छैन। माथिको 'नयाँ रूटिन बनाउनुहोस्' बटनबाट सुरु गर्नुहोस्।", "No daily class routine created yet. Click 'New routine' above to get started.")}
        </div>
      )}

      {/* Create / Edit Routine Header Modal */}
      {routineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <form onSubmit={handleSaveRoutine} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2 dark:border-slate-700">
              <h3 className="text-base font-semibold">
                {draft.id ? tx("रूटिन शीर्षक र हस्ताक्षर सम्पादन", "Edit routine header & signatures") : tx("नयाँ दैनिक कक्षा तालिका", "New daily class routine")}
              </h3>
              <button type="button" className="btn-ghost p-1" onClick={() => setRoutineModalOpen(false)}>
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-xs text-slate-500">{tx("विभाग", "Department")}</label>
                <select className="field mt-1 py-1.5 text-xs" value={draft.department_id ?? ""} onChange={(e) => setDraft({ ...draft, department_id: e.target.value || null })}>
                  <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
                  {rt.departments.map((d) => (
                    <option key={d.id} value={d.id}>{pick(d.name, d.name_en)}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("संकाय / विभाग लेबल (प्रिन्टमा देखिने)", "Faculty / Department header")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.faculty_label} onChange={(e) => setDraft({ ...draft, faculty_label: e.target.value })} placeholder="Faculty of Management" />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("कार्यक्रम (Program) *", "Program *")}</label>
                <input className="field mt-1 py-1.5 text-xs" required value={draft.program_name} onChange={(e) => setDraft({ ...draft, program_name: e.target.value })} placeholder="BBS / B.Ed. / MBS" />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("शैक्षिक वर्ष", "Academic year")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.academic_year_label} onChange={(e) => setDraft({ ...draft, academic_year_label: e.target.value })} placeholder="2083/2084" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-500">{tx("रूटिन शीर्षक *", "Routine title *")}</label>
                <input className="field mt-1 py-1.5 text-xs" required value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Daily Class Schedule of Bachelor in Business Studies (BBS)" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-500">{tx("लागू मिति (Effective From)", "Effective From")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.effective_from} onChange={(e) => setDraft({ ...draft, effective_from: e.target.value })} placeholder="2083/08/01" />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-slate-500">{tx("तलको द्रष्टव्य (Note)", "Footer note")}</label>
                <textarea className="field mt-1 min-h-16 text-xs" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
              </div>

              <div>
                <label className="text-xs text-slate-500">{tx("बायाँ हस्ताक्षर (नाम)", "Left signatory name")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_left_name} onChange={(e) => setDraft({ ...draft, sig_left_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("बायाँ पद", "Left signatory title")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_left_title} onChange={(e) => setDraft({ ...draft, sig_left_title: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("बीच हस्ताक्षर (नाम)", "Center signatory name")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_mid_name} onChange={(e) => setDraft({ ...draft, sig_mid_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("बीच पद", "Center signatory title")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_mid_title} onChange={(e) => setDraft({ ...draft, sig_mid_title: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("दायाँ हस्ताक्षर (नाम)", "Right signatory name")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_right_name} onChange={(e) => setDraft({ ...draft, sig_right_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("दायाँ पद", "Right signatory title")}</label>
                <input className="field mt-1 py-1.5 text-xs" value={draft.sig_right_title} onChange={(e) => setDraft({ ...draft, sig_right_title: e.target.value })} />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost text-xs" onClick={() => setRoutineModalOpen(false)}>{tx("रद्द गर्नुहोस्", "Cancel")}</button>
              <button type="submit" className="btn-primary text-xs">
                <Save className="h-3.5 w-3.5" aria-hidden="true" /> {tx("सुरक्षित गर्नुहोस्", "Save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cell Editor Modal */}
      {editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <form onSubmit={handleSaveCell} className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-start justify-between border-b border-slate-200 pb-2 dark:border-slate-700">
              <div>
                <h3 className="text-sm font-semibold">
                  {editingCell.row.year_label}
                  {editingCell.row.group_label ? ` (${editingCell.row.group_label})` : ""}
                </h3>
                <p className="text-xs text-slate-500">{editingCell.slot.time_range}</p>
              </div>
              <button type="button" className="btn-ghost p-1" onClick={() => setEditingCell(null)}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-500">{tx("विषय (Subject)", "Subject")}</label>
                <input
                  list="routine-subject-suggestions"
                  className="field mt-1 py-1.5 text-sm"
                  value={cellSubject}
                  onChange={(e) => setCellSubject(e.target.value)}
                  placeholder="e.g. ECO, Account, Tax"
                  autoFocus
                />
                <datalist id="routine-subject-suggestions">
                  {rt.subjectSuggestions.map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-500">{tx("कोड नं. (Code No)", "Code No")}</label>
                  <input className="field mt-1 py-1.5 text-sm" value={cellCode} onChange={(e) => setCellCode(e.target.value)} placeholder="e.g. 207" />
                </div>
                <div>
                  <label className="text-xs text-slate-500">{tx("कोठा नं. (Room No)", "Room No")}</label>
                  <input className="field mt-1 py-1.5 text-sm" value={cellRoom} onChange={(e) => setCellRoom(e.target.value)} placeholder="e.g. 110" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-500">{tx("शिक्षक (Teacher)", "Teacher")}</label>
                <input className="field mt-1 py-1.5 text-sm" value={cellTeacher} onChange={(e) => setCellTeacher(e.target.value)} placeholder="e.g. AP, NPS, BA" />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost text-xs" onClick={() => setEditingCell(null)}>{tx("बन्द गर्नुहोस्", "Close")}</button>
              <button type="submit" disabled={savingCell} className="btn-primary text-xs">
                <Save className="h-3.5 w-3.5" aria-hidden="true" /> {savingCell ? tx("सेभ हुँदैछ…", "Saving…") : tx("सेभ गर्नुहोस्", "Save")}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
