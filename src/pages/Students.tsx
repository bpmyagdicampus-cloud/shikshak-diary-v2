import { useMemo, useState } from "react";
import { usePersistedModal } from "../hooks/usePersistedModal";
import { toast } from "sonner";
import { AlertTriangle, RefreshCw, Download, Upload, FileSpreadsheet, UserPlus } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useStudents, type ImportChecked } from "../hooks/useStudents";
import { downloadStudentTemplate, exportStudents, type ExportStudentRow } from "../lib/studentsExcel";
import { todayIso } from "../lib/calendarDays";
import RecordModal from "../components/common/RecordModal";
import StudentFilters from "../components/students/StudentFilters";
import StudentTableDesktop from "../components/students/StudentTableDesktop";
import StudentCardMobile from "../components/students/StudentCardMobile";
import StudentFormModal from "../components/students/StudentFormModal";
import StudentImportModal from "../components/students/StudentImportModal";
import StudentViewContent from "../components/students/StudentViewContent";
import { applyStudentFilter, EMPTY_FILTER, type StudentFilterState } from "../components/students/studentFilter";
import { blankDraft, type StudentAction, type StudentDraft, type StudentRow } from "../components/students/studentTypes";
import { studentSchema, fieldErrors } from "../lib/validators";
import { logAudit } from "../lib/audit";

/** विद्यार्थी पृष्ठ (container): डाटा logic → useStudents; प्रस्तुति → components/students */

const isAddMode = (f: { mode: string }) => f.mode === "add";

export default function Students() {
  const { tx } = useT();
  const { can } = useAuth();
  const s = useStudents();
  const canEdit = can.campusAdmin || can.deptHead;

  const [filter, setFilter] = useState<StudentFilterState>(EMPTY_FILTER);
  const [form, setForm] = useState<{ mode: "add" | "edit"; id: string | null; draft: StudentDraft } | null>(null);
  usePersistedModal("students:form", form, setForm, isAddMode);
  const [viewRow, setViewRow] = useState<StudentRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [checked, setChecked] = useState<ImportChecked[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<Record<string, string>>({});

  const filtered = useMemo(() => applyStudentFilter(s.rows, filter), [s.rows, filter]);

  const edit = (r: StudentRow) => setForm({ mode: "edit", id: r.id, draft: { ...blankDraft(), name: r.name, roll: r.roll, address: r.address, phone: r.phone, guardianName: r.guardianName, guardianPhone: r.guardianPhone, classId: r.classId ?? "", sectionId: r.sectionId ?? "", loginRequested: r.loginRequested } });

  const actionsFor = (r: StudentRow): StudentAction[] => {
    const acts: StudentAction[] = [{ key: "view", label: tx("विवरण हेर्नुहोस्", "View details"), onClick: () => setViewRow(r) }];
    if (!canEdit) return acts;
    acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => edit(r) });
    acts.push({
      key: "sqc",
      label: r.isSqcRep ? tx("SQC प्रतिनिधि हटाउनुहोस्", "Remove SQC rep") : tx("SQC प्रतिनिधि बनाउनुहोस्", "Make SQC rep"),
      onClick: () => void (async () => {
        const err = await s.toggleSqc(r);
        if (err) toast.error(err.includes("दुई") || err.includes("At most") ? tx("एउटा कक्षामा दुईजनासम्म मात्र SQC प्रतिनिधि हुन सक्छ।", "At most two SQC representatives per class.") : err);
        else {
          toast.success(r.isSqcRep ? tx("SQC प्रतिनिधि हटाइयो", "SQC rep removed") : tx("SQC प्रतिनिधि बनाइयो", "SQC rep set"));
          void logAudit({ action: "sqc_set", entityType: "student", entityId: r.id, summary: `SQC representative ${r.isSqcRep ? "removed" : "set"} for ${r.code}` });
        }
      })(),
    });
    acts.push({
      key: "login",
      label: r.hasLogin
        ? tx("लगइन सक्रिय छ", "Login active")
        : tx("लगइन अकाउन्ट बनाउनुहोस्", "Create login account"),
      onClick: () => {
        if (r.hasLogin) {
          toast.info(tx(`लगइन ID: ${r.code} (डिफल्ट पासवर्ड: student@1234)`, `Login ID: ${r.code} (Default password: student@1234)`));
          return;
        }
        void (async () => {
          setBusy(true);
          const res = await s.createStudentLogin(r);
          setBusy(false);
          if (!res.ok) toast.error(res.error || tx("लगइन बनाउन सकिएन।", "Could not create login."));
          else {
            toast.success(tx(`लगइन बन्यो · ID: ${r.code} · पासवर्ड: ${res.password}`, `Login created · ID: ${r.code} · Password: ${res.password}`), { duration: 8000 });
            void logAudit({ action: "login_request", entityType: "student", entityId: r.id, summary: `Student login created for ${r.code}` });
          }
        })();
      },
    });
    acts.push({
      key: "toggle",
      label: r.active ? tx("निष्क्रिय गर्नुहोस्", "Deactivate") : tx("सक्रिय गर्नुहोस्", "Activate"),
      onClick: () => {
        void s.patch(r.id, { is_active: !r.active }, tx("सेभ भयो", "Saved"));
        void logAudit({ action: "update", entityType: "student", entityId: r.id, summary: `Student ${r.code} ${r.active ? "deactivated" : "activated"}` });
      },
    });
    acts.push({
      key: "delete",
      label: tx("मेटाउनुहोस्", "Delete"),
      danger: true,
      onClick: () => {
        if (confirm(tx(`${r.name} (${r.code}) हटाउने?`, `Delete ${r.name} (${r.code})?`))) {
          void s.removeStudent(r, tx("हटाइयो", "Deleted"));
          void logAudit({ action: "delete", entityType: "student", entityId: r.id, summary: `Student ${r.code} removed` });
        }
      },
    });
    return acts;
  };

  const saveForm = async (): Promise<boolean> => {
    if (!form) return false;
    // Zod: फिल्ड-स्तरीय त्रुटि
    const parsed = studentSchema.safeParse({ name: form.draft.name, roll: form.draft.roll, phone: form.draft.phone, guardianPhone: form.draft.guardianPhone });
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setFormErr(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    let ok = false;
    if (form.mode === "add") {
      const err = await s.addStudent(form.draft);
      if (err === "name") toast.error(tx("नाम लेख्नुहोस्।", "Enter the name."));
      else if (err) toast.error(err);
      else {
        toast.success(tx("विद्यार्थी थपियो", "Student added"));
        void logAudit({ action: "create", entityType: "student", entityId: null, summary: "Student added" });
        ok = true;
      }
    } else if (form.id) {
      ok = await s.saveEdit(form.id, form.draft, tx("सेभ भयो", "Saved"));
      if (ok) void logAudit({ action: "update", entityType: "student", entityId: form.id, summary: "Student details updated" });
    }
    setBusy(false);
    if (ok) setForm(null);
    return ok;
  };

  const pickFile = async (file: File) => {
    try {
      setChecked(await s.prepareImport(file));
    } catch {
      toast.error(tx("फाइल पढ्न सकिएन। Excel वा CSV छान्नुहोस्।", "Could not read the file. Choose an Excel or CSV file."));
    }
  };

  const runImport = async () => {
    if (!checked) return;
    const valid = checked.filter((x) => !x.error);
    setBusy(true);
    try {
      const n = await s.runImport(valid);
      toast.success(tx(`${n} विद्यार्थी आयात भयो`, `${n} student(s) imported`));
      void logAudit({ action: "import", entityType: "student", entityId: null, summary: `${n} student(s) imported from Excel` });
      setChecked(null);
      setImportOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const doExport = () => {
    const rows: ExportStudentRow[] = filtered.map((r) => ({
      code: r.code, name: r.name, roll: r.roll, yearLabel: r.yearLabel, classLabel: r.classLabel, sectionLabel: r.sectionLabel,
      phone: r.phone, address: r.address, guardianName: r.guardianName, guardianPhone: r.guardianPhone,
      active: r.active, isSqcRep: r.isSqcRep, hasLogin: r.hasLogin,
    }));
    exportStudents(rows, `students-${todayIso()}`);
    toast.success(tx(`${rows.length} विद्यार्थी export भयो`, `${rows.length} student(s) exported`));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{tx("विद्यार्थी", "Students")}</h1>
          <p className="helper mt-1">{tx("प्रत्येक विद्यार्थीको फरक ID हुन्छ। एक-एक थप्नुहोस् वा Excel बाट import गर्नुहोस्।", "Each student has a unique ID. Add one by one or import from Excel.")}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={doExport} disabled={filtered.length === 0} className="btn-ghost">
              <Download className="h-4 w-4" aria-hidden="true" />
              {tx("Excel export", "Export Excel")}
            </button>
            <button type="button" onClick={() => { setChecked(null); setImportOpen(true); }} className="btn-ghost">
              <Upload className="h-4 w-4" aria-hidden="true" />
              {tx("Excel import", "Import Excel")}
            </button>
            <button type="button" onClick={() => setForm({ mode: "add", id: null, draft: blankDraft() })} className="btn">
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              {tx("नयाँ विद्यार्थी", "New student")}
            </button>
          </div>
        )}
      </div>

      {s.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">{tx("विद्यार्थी लोड गर्न सकिएन।", "Could not load students.")} <span className="helper text-rose-600">{s.error}</span></p>
          </div>
          <button type="button" onClick={() => void s.reload()} className="btn-ghost min-h-[40px] self-start sm:self-auto">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {tx("पुनः प्रयास", "Retry")}
          </button>
        </div>
      )}

      {!s.activeYearId && !s.loading && s.years.length > 0 && (
        <p className="body-text text-amber-700">{tx("सक्रिय शैक्षिक वर्ष छैन। वर्ष छान्न सकिन्छ।", "No active academic year. You can still filter by year.")}</p>
      )}

      <StudentFilters filter={filter} onChange={setFilter} years={s.years} classes={s.classes} sections={s.sections} />

      {s.loading && s.rows.length === 0 && (
        <div className="card space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>
      )}

      {!s.loading && filtered.length === 0 && (
        <div className="card flex flex-col items-center gap-3 py-12 text-center">
          <FileSpreadsheet className="h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="card-title">{s.rows.length === 0 ? tx("अहिलेसम्म कुनै विद्यार्थी छैन", "No students yet") : tx("फिल्टरसँग मिल्ने विद्यार्थी भेटिएन", "No students match these filters")}</p>
          <p className="helper max-w-xs">{s.rows.length === 0 ? tx("पहिलो विद्यार्थी थप्नुहोस् वा Excel बाट import गर्नुहोस्।", "Add the first student or import from Excel.") : tx("फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters.")}</p>
          {s.rows.length === 0 && canEdit && <button type="button" onClick={() => setForm({ mode: "add", id: null, draft: blankDraft() })} className="btn mt-1">{tx("नयाँ विद्यार्थी", "New student")}</button>}
        </div>
      )}

      {filtered.length > 0 && (
        <>
          <p className="helper num">{tx(`${filtered.length} विद्यार्थी देखाइँदैछ`, `Showing ${filtered.length} student(s)`)}</p>
          <StudentTableDesktop rows={filtered} actionsFor={actionsFor} onOpen={setViewRow} />
          <StudentCardMobile rows={filtered} actionsFor={actionsFor} onOpen={setViewRow} />
        </>
      )}

      {form && (
        <StudentFormModal
          open
          mode={form.mode}
          draft={form.draft}
          onDraft={(d) => setForm({ ...form, draft: d })}
          classes={s.activeClasses}
          sections={s.activeSections}
          saving={busy}
          errors={formErr}
          onSave={saveForm}
          onClose={() => setForm(null)}
        />
      )}

      {viewRow && (
        <RecordModal
          open
          title={`${viewRow.name} · ${viewRow.code}`}
          onClose={() => setViewRow(null)}
          viewContent={<StudentViewContent r={viewRow} />}
        />
      )}

      <StudentImportModal
        open={importOpen}
        checked={checked}
        busy={busy}
        onPick={(f) => void pickFile(f)}
        onRun={() => void runImport()}
        onTemplate={downloadStudentTemplate}
        onClose={() => { setImportOpen(false); setChecked(null); }}
      />
    </div>
  );
}
