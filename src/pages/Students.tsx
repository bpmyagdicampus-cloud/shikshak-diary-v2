import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { usePersistedModal } from "../hooks/usePersistedModal";
import { toast } from "sonner";
import {
  AlertTriangle,
  RefreshCw,
  FileSpreadsheet,
} from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useStudents, type ImportChecked } from "../hooks/useStudents";
import { useMyClassSubjectsForPlan } from "../hooks/usePlanning";
import { downloadStudentTemplate, exportStudents, type ExportStudentRow } from "../lib/studentsExcel";
import { todayIso } from "../lib/calendarDays";
import RecordModal from "../components/common/RecordModal";
import StudentFilters from "../components/students/StudentFilters";
import StudentTableDesktop from "../components/students/StudentTableDesktop";
import StudentCardMobile from "../components/students/StudentCardMobile";
import StudentFormModal from "../components/students/StudentFormModal";
import StudentImportModal from "../components/students/StudentImportModal";
import StudentViewContent from "../components/students/StudentViewContent";
import StudentSubjectAssignPanel from "../components/students/StudentSubjectAssignPanel";
import StudentBulkAssignPanel from "../components/students/StudentBulkAssignPanel";
import StudentUpgradePanel from "../components/students/StudentUpgradePanel";
import StudentProgressReportPanel from "../components/students/StudentProgressReportPanel";
import InternalEvaluation from "../components/records/InternalEvaluation";
import { applyStudentFilter, EMPTY_FILTER, type StudentFilterState } from "../components/students/studentFilter";
import { blankDraft, type StudentAction, type StudentDraft, type StudentRow } from "../components/students/studentTypes";
import { studentSchema, fieldErrors } from "../lib/validators";
import { logAudit } from "../lib/audit";

/** विद्यार्थी खण्ड (v41): माथिल्लो Hanging मेनु र छुट्टाछुट्टै Tab बाट प्रत्येक उपमेनु खुल्ने/बन्द हुने */

type TabKey = "add" | "list" | "assign-roll" | "subjects" | "assign-reg" | "upgrade" | "evaluation" | "report";

const isPersistable = () => true;

export default function Students() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const navigate = useNavigate();
  const s = useStudents();
  const mine = useMyClassSubjectsForPlan();
  const canEdit = can.campusAdmin || can.deptHead;

  const [params] = useSearchParams();
  const rawTab = params.get("tab") as TabKey | null;
  const activeTab: TabKey = rawTab && ["add", "list", "assign-roll", "subjects", "assign-reg", "upgrade", "evaluation", "report"].includes(rawTab) ? rawTab : "list";

  const [filter, setFilter] = useState<StudentFilterState>(EMPTY_FILTER);
  const [form, setForm] = useState<{ mode: "edit"; id: string; draft: StudentDraft } | null>(null);

  const [addDraft, setAddDraft] = useState<StudentDraft | null>(blankDraft());
  usePersistedModal("students:add-tab", addDraft, setAddDraft, isPersistable);

  // Clean up any stale legacy modal draft so Add Student never hijacks other submenus
  useEffect(() => {
    try {
      Object.keys(localStorage).forEach((k) => {
        if (k.endsWith(":students:form")) localStorage.removeItem(k);
      });
    } catch {
      /* ignore */
    }
  }, []);

  const [viewRow, setViewRow] = useState<StudentRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [checked, setChecked] = useState<ImportChecked[] | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importClassId, setImportClassId] = useState("");
  const [importSectionId, setImportSectionId] = useState("");
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<Record<string, string>>({});

  const orgId = useAuthStore((st) => st.currentCampusId);
  const [subjectStudentMap, setSubjectStudentMap] = useState<Map<string, Set<string>>>(new Map());

  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    void (async () => {
      const res = await supabase.from("student_subjects").select("class_subject_id,student_id").eq("org_id", orgId);
      if (!alive || res.error) return;
      const map = new Map<string, Set<string>>();
      asRows<{ class_subject_id: string; student_id: string }>(res.data).forEach((r) => {
        const set = map.get(r.class_subject_id) ?? new Set<string>();
        set.add(r.student_id);
        map.set(r.class_subject_id, set);
      });
      setSubjectStudentMap(map);
    })();
    return () => { alive = false; };
  }, [orgId, s.rows.length]);

  const filtered = useMemo(() => applyStudentFilter(s.rows, filter, subjectStudentMap), [s.rows, filter, subjectStudentMap]);

  const csOptions = useMemo(
    () =>
      mine.items.map((c) => ({
        id: c.id,
        label: `${pick(c.classNameNe, c.classNameEn)} · ${pick(c.subjectNameNe, c.subjectNameEn)}`,
      })),
    [mine.items, pick],
  );

  const edit = (r: StudentRow) => {
    const parts = (r.name || "").trim().split(/\s+/).filter(Boolean);
    const fn = r.firstName || parts[0] || "";
    const ln = r.lastName || (parts.length > 1 ? parts[parts.length - 1] : "");
    const mn = r.middleName || (parts.length > 2 ? parts.slice(1, -1).join(" ") : "");
    setForm({
      mode: "edit",
      id: r.id,
      draft: {
        ...blankDraft(),
        name: r.name,
        studentCode: r.code,
        regDateBs: r.regDateBs ?? "",
        emisCode: r.emisCode ?? "",
        firstName: fn,
        middleName: mn,
        lastName: ln,
        nameNe: r.nameNe ?? "",
        ethnicity: r.ethnicity ?? "",
        nationality: r.nationality || "Nepali",
        gender: r.gender ?? "",
        dobBs: r.dobBs ?? "",
        dobAd: r.dobAd ?? "",
        bloodGroup: r.bloodGroup ?? "",
        housePhone: r.housePhone ?? "",
        email: r.email ?? "",
        roll: r.roll,
        address: r.address,
        phone: r.phone,
        permProvince: r.permProvince ?? "",
        permDistrict: r.permDistrict ?? "",
        permPalika: r.permPalika ?? "",
        permWard: r.permWard ?? "",
        tempSameAsPerm: !!r.tempSameAsPerm,
        tempProvince: r.tempProvince ?? "",
        tempDistrict: r.tempDistrict ?? "",
        tempPalika: r.tempPalika ?? "",
        tempWard: r.tempWard ?? "",
        tempAddress: r.tempAddress ?? "",
        fatherName: r.fatherName ?? "",
        fatherPhone: r.fatherPhone ?? "",
        motherName: r.motherName ?? "",
        motherPhone: r.motherPhone ?? "",
        localGuardianName: r.localGuardianName ?? r.guardianName ?? "",
        localGuardianPhone: r.localGuardianPhone ?? r.guardianPhone ?? "",
        localGuardianRelation: r.localGuardianRelation ?? "",
        localGuardianAddress: r.localGuardianAddress ?? "",
        guardianName: r.guardianName,
        guardianPhone: r.guardianPhone,
        photoDataUrl: r.photoDataUrl ?? "",
        classId: r.classId ?? "",
        sectionId: r.sectionId ?? "",
        loginRequested: r.loginRequested,
      },
    });
  };

  const actionsFor = (r: StudentRow): StudentAction[] => {
    const acts: StudentAction[] = [{ key: "view", label: tx("विवरण हेर्नुहोस्", "View details"), onClick: () => setViewRow(r) }];
    if (!canEdit) return acts;
    acts.push({ key: "edit", label: tx("सम्पादन", "Edit"), onClick: () => edit(r) });
    acts.push({
      key: "sqc",
      label: r.isSqcRep ? tx("SQC प्रतिनिधि हटाउनुहोस्", "Remove SQC rep") : tx("SQC प्रतिनिधि बनाउनुहोस्", "Make SQC rep"),
      onClick: () =>
        void (async () => {
          const err = await s.toggleSqc(r);
          if (err)
            toast.error(
              err.includes("\u0926\u0941\u0908") || err.includes("At most")
                ? tx("एउटा कक्षामा दुईजनासम्म मात्र SQC प्रतिनिधि हुन सक्छ।", "At most two SQC representatives per class.")
                : err,
            );
          else {
            toast.success(r.isSqcRep ? tx("SQC प्रतिनिधि हटाइयो", "SQC rep removed") : tx("SQC प्रतिनिधि बनाइयो", "SQC rep set"));
            void logAudit({
              action: "sqc_set",
              entityType: "student",
              entityId: r.id,
              summary: `SQC representative ${r.isSqcRep ? "removed" : "set"} for ${r.code}`,
            });
          }
        })(),
    });
    acts.push({
      key: "login",
      label: r.hasLogin ? tx("लगइन सक्रिय छ", "Login active") : tx("लगइन अकाउन्ट बनाउनुहोस्", "Create login account"),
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
            toast.success(
              tx(`लगइन बन्यो · ID: ${r.code} · पासवर्ड: ${res.password}`, `Login created · ID: ${r.code} · Password: ${res.password}`),
              { duration: 8000 },
            );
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
        void logAudit({
          action: "update",
          entityType: "student",
          entityId: r.id,
          summary: `Student ${r.code} ${r.active ? "deactivated" : "activated"}`,
        });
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

  const validateAndSave = async (mode: "add" | "edit", id: string | null, draft: StudentDraft): Promise<boolean> => {
    const composedName = [draft.firstName, draft.middleName, draft.lastName].map((x) => x.trim()).filter(Boolean).join(" ") || draft.name.trim();
    const gPhone = draft.localGuardianPhone || draft.fatherPhone || draft.motherPhone || draft.guardianPhone;
    const parsed = studentSchema.safeParse({
      name: composedName,
      roll: draft.roll,
      phone: draft.phone,
      guardianPhone: gPhone,
    });
    const found = parsed.success ? {} : fieldErrors(parsed.error);
    setFormErr(found);
    if (Object.keys(found).length > 0) return false;
    setBusy(true);
    let ok = false;
    if (mode === "add") {
      const err = await s.addStudent(draft);
      if (err === "name") toast.error(tx("नाम लेख्नुहोस्।", "Enter the name."));
      else if (err) toast.error(err);
      else {
        toast.success(tx("विद्यार्थी सफलतापूर्वक सेभ भयो।", "Student saved successfully."));
        void logAudit({ action: "create", entityType: "student", entityId: null, summary: "Student added" });
        ok = true;
      }
    } else if (id) {
      ok = await s.saveEdit(id, draft, tx("सेभ भयो", "Saved"));
      if (ok) void logAudit({ action: "update", entityType: "student", entityId: id, summary: "Student details updated" });
    }
    setBusy(false);
    return ok;
  };

  const saveForm = async (): Promise<boolean> => {
    if (!form) return false;
    const ok = await validateAndSave(form.mode, form.id, form.draft);
    if (ok) setForm(null);
    return ok;
  };

  const saveAddTab = async (): Promise<boolean> => {
    if (!addDraft) return false;
    const ok = await validateAndSave("add", null, addDraft);
    if (ok) setAddDraft(blankDraft());
    return ok;
  };

  const makeTarget = (cid: string, sid: string) =>
    cid ? { classId: cid, sectionId: sid || null } : undefined;

  const revalidateImport = async (file: File | null, cid: string, sid: string) => {
    if (!file) return;
    try {
      setChecked(await s.prepareImport(file, makeTarget(cid, sid)));
    } catch {
      toast.error(tx("फाइल पढ्न सकिएन। Excel वा CSV छान्नुहोस्।", "Could not read the file. Choose an Excel or CSV file."));
    }
  };

  const pickFile = async (file: File) => {
    setImportFile(file);
    await revalidateImport(file, importClassId, importSectionId);
  };

  const handleImportClassChange = (cid: string) => {
    setImportClassId(cid);
    const secs = cid ? s.activeSections.filter((sec) => sec.class_id === cid) : [];
    const autoSec = secs.length === 1 ? secs[0].id : "";
    setImportSectionId(autoSec);
    void revalidateImport(importFile, cid, autoSec);
  };

  const handleImportSectionChange = (sid: string) => {
    setImportSectionId(sid);
    void revalidateImport(importFile, importClassId, sid);
  };

  const openImportModal = () => {
    setChecked(null);
    setImportFile(null);
    setImportClassId("");
    setImportSectionId("");
    setImportOpen(true);
  };

  const runImport = async () => {
    if (!checked) return;
    const valid = checked.filter((x) => !x.error);
    setBusy(true);
    try {
      const n = await s.runImport(valid, makeTarget(importClassId, importSectionId));
      toast.success(tx(`${n} विद्यार्थी आयात भयो`, `${n} student(s) imported`));
      void logAudit({ action: "import", entityType: "student", entityId: null, summary: `${n} student(s) imported from Excel` });
      setChecked(null);
      setImportFile(null);
      setImportOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const doExport = () => {
    const rows: ExportStudentRow[] = filtered.map((r) => ({
      code: r.code,
      name: r.name,
      roll: r.roll,
      yearLabel: r.yearLabel,
      classLabel: r.classLabel,
      sectionLabel: r.sectionLabel,
      phone: r.phone,
      email: r.email,
      address: r.address,
      fatherName: r.fatherName,
      fatherPhone: r.fatherPhone,
      motherName: r.motherName,
      motherPhone: r.motherPhone,
      guardianName: r.guardianName,
      guardianPhone: r.guardianPhone,
      active: r.active,
      isSqcRep: r.isSqcRep,
      hasLogin: r.hasLogin,
    }));
    exportStudents(rows, `students-${todayIso()}`);
    toast.success(tx(`${rows.length} विद्यार्थी export भयो`, `${rows.length} student(s) exported`));
  };

  const headers: Record<TabKey, { title: string; desc: string }> = {
    add: {
      title: tx("नयाँ विद्यार्थी थप्नुहोस्", "Add Student"),
      desc: tx("व्यक्तिगत विवरण, स्थायी/अस्थायी ठेगाना र अभिभावक जानकारी।", "Personal details, permanent/temporary address, and guardian information."),
    },
    list: {
      title: tx("विद्यार्थी खोज / सूची", "Search / List Students"),
      desc: tx("सबै विद्यार्थी हेर्नुहोस्, खोज्नुहोस् वा Excel बाट import/export गर्नुहोस्।", "Search, filter, view, edit, or import/export students from Excel."),
    },
    "assign-roll": {
      title: tx("सेक्सन / रोल नं असाइन", "Assign Section / Roll Number"),
      desc: tx("व्यक्तिगत विवरण नखोली एकैपटक सेक्सन र रोल नं सेट गर्नुहोस्।", "Assign sections and roll numbers in bulk without editing personal details."),
    },
    subjects: {
      title: tx("Major / वैकल्पिक विषय असाइन", "Assign Major / Optional Subject"),
      desc: tx("पहिले कक्षाका वैकल्पिक विषय छान्नुहोस् अनि विद्यार्थी चेक गरेर असाइन गर्नुहोस्।", "Pick an optional subject of the class, then check students to assign."),
    },
    "assign-reg": {
      title: tx("रजिस्ट्रेसन / सिम्बोल नं असाइन", "Assign Registration / Symbol Number"),
      desc: tx("व्यक्तिगत विवरण नखोली एकैपटक रजिस्ट्रेसन र सिम्बोल नं प्रविष्ट गर्नुहोस्।", "Bulk-assign board registration and exam symbol numbers."),
    },
    upgrade: {
      title: tx("कक्षा Upgrade", "Upgrade Class"),
      desc: tx("माथिल्लो कक्षामा Upgrade गरेपछि त्यहाँका सबै विषयमा विद्यार्थी स्वतः देखिन्छन्।", "Promoting students to an upper class automatically makes them visible in all its subjects."),
    },
    evaluation: {
      title: tx("मूल्याङ्कन योजना", "Evaluation Scheme"),
      desc: tx("विषय अनुसार पूर्णाङ्क र आन्तरिक मूल्याङ्कन भार शिक्षकले आफैँ सेट गर्नुहोस्।", "Configure subject-specific full marks and internal evaluation weights."),
    },
    report: {
      title: tx("विद्यार्थी रिपोर्ट", "Student Report"),
      desc: tx("विद्यार्थी हाजिरी, क्रियाकलाप, अङ्क र शिक्षकको टिप्पणी सहितको प्रगति प्रतिवेदन।", "Student attendance, activities, marks, and teacher comment progress report."),
    },
  };

  const header = headers[activeTab];

  return (
    <div className="space-y-4">
      {activeTab !== "add" && activeTab !== "list" && (
        <div className="page-toolbar print:hidden">
          <div className="min-w-0">
            <h1 className="page-title">{header.title}</h1>
            <p className="helper mt-0.5">{header.desc}</p>
          </div>
        </div>
      )}

      {s.error && (
        <div role="alert" className="print:hidden flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">
              {tx("विद्यार्थी लोड गर्न सकिएन।", "Could not load students.")} <span className="helper text-rose-600">{s.error}</span>
            </p>
          </div>
          <button type="button" onClick={() => void s.reload()} className="btn-ghost btn-sm self-start sm:self-auto">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {tx("पुनः प्रयास", "Retry")}
          </button>
        </div>
      )}

      {activeTab === "add" && (
        <StudentFormModal
          open
          mode="add"
          draft={addDraft ?? blankDraft()}
          onDraft={(d) => setAddDraft(d)}
          years={s.years}
          classes={s.classes}
          sections={s.sections}
          onOpenImport={openImportModal}
          saving={busy}
          errors={formErr}
          onSave={saveAddTab}
          onClose={() => {
            setAddDraft(blankDraft());
            toast.info(tx("फाराम रद्द गरियो।", "Form canceled."));
            navigate("/students?tab=list");
          }}
        />
      )}

      {activeTab === "list" && (
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
          <StudentFilters
            filter={filter}
            onChange={setFilter}
            years={s.years}
            classes={s.classes}
            sections={s.sections}
            subjectOptions={csOptions}
            canEdit={canEdit}
            canExport={filtered.length > 0}
            onShowList={() => void s.reload()}
            onAddStudent={() => navigate("/students?tab=add")}
            onImport={openImportModal}
            onExport={doExport}
          />

          <div className="min-w-0 flex-1 space-y-3">
            {!s.activeYearId && !s.loading && s.years.length > 0 && (
              <p className="body-text text-amber-700">
                {tx("सक्रिय शैक्षिक वर्ष छैन। वर्ष छान्न सकिन्छ।", "No active academic year. You can still filter by year.")}
              </p>
            )}

            {s.loading && s.rows.length === 0 && (
              <div className="card space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>
            )}

            {!s.loading && filtered.length === 0 && (
              <div className="card flex flex-col items-center gap-3 py-12 text-center">
                <FileSpreadsheet className="h-8 w-8 text-slate-400" aria-hidden="true" />
                <p className="card-title">
                  {s.rows.length === 0 ? tx("अहिलेसम्म कुनै विद्यार्थी छैन", "No students yet") : tx("फिल्टरसँग मिल्ने विद्यार्थी भेटिएन", "No students match these filters")}
                </p>
                <p className="helper max-w-xs">
                  {s.rows.length === 0
                    ? tx("पहिलो विद्यार्थी थप्नुहोस् वा Excel बाट import गर्नुहोस्।", "Add the first student or import from Excel.")
                    : tx("बायाँको फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters on the left.")}
                </p>
                {s.rows.length === 0 && canEdit && (
                  <button type="button" onClick={() => navigate("/students?tab=add")} className="btn mt-1">
                    {tx("नयाँ विद्यार्थी", "Add Student")}
                  </button>
                )}
              </div>
            )}

            {filtered.length > 0 && (
              <>
                <div className="flex items-center justify-between">
                  <p className="helper num font-semibold">{tx(`${filtered.length} विद्यार्थी देखाइँदैछ`, `Showing ${filtered.length} student(s)`)}</p>
                </div>
                <StudentTableDesktop rows={filtered} actionsFor={actionsFor} onOpen={setViewRow} />
                <StudentCardMobile rows={filtered} actionsFor={actionsFor} onOpen={setViewRow} />
              </>
            )}
          </div>
        </div>
      )}

      {activeTab === "assign-roll" && (
        <StudentBulkAssignPanel
          mode="roll"
          years={s.years}
          classes={s.classes}
          sections={s.sections}
          students={s.rows}
          canEdit={canEdit}
          onReload={s.reload}
        />
      )}

      {activeTab === "subjects" && (
        <StudentSubjectAssignPanel years={s.years} classes={s.classes} students={s.rows} canEdit={canEdit} />
      )}

      {activeTab === "assign-reg" && (
        <StudentBulkAssignPanel
          mode="reg"
          years={s.years}
          classes={s.classes}
          sections={s.sections}
          students={s.rows}
          canEdit={canEdit}
          onReload={s.reload}
        />
      )}

      {activeTab === "upgrade" && (
        <StudentUpgradePanel
          years={s.years}
          classes={s.classes}
          sections={s.sections}
          students={s.rows}
          canEdit={canEdit}
          onReload={s.reload}
        />
      )}

      {activeTab === "evaluation" && (
        <div className="space-y-3">
          {csOptions.length === 0 && !mine.loading ? (
            <div className="card py-10 text-center">
              <p className="helper">
                {tx("मूल्याङ्कन योजना सेट गर्न पहिला कक्षा-विषय असाइन हुनुपर्छ।", "Assign a class-subject first to configure its evaluation scheme.")}
              </p>
            </div>
          ) : (
            <InternalEvaluation csOptions={csOptions} />
          )}
        </div>
      )}

      {activeTab === "report" && (
        <div className="space-y-3">
          {csOptions.length === 0 && !mine.loading ? (
            <div className="card py-10 text-center">
              <p className="helper">
                {tx("रिपोर्ट हेर्न पहिला कक्षा-विषय असाइन हुनुपर्छ।", "Assign a class-subject first to view student reports.")}
              </p>
            </div>
          ) : (
            <StudentProgressReportPanel csOptions={csOptions} />
          )}
        </div>
      )}

      {activeTab === "list" && form && (
        <StudentFormModal
          open
          mode={form.mode}
          draft={form.draft}
          onDraft={(d) => setForm({ ...form, draft: d })}
          years={s.years}
          classes={s.classes}
          sections={s.sections}
          saving={busy}
          errors={formErr}
          onSave={saveForm}
          onClose={() => {
            setForm(null);
            toast.info(tx("फाराम रद्द गरियो।", "Form canceled."));
          }}
        />
      )}

      {viewRow && (
        <RecordModal
          open
          title={`${viewRow.name} · ${viewRow.code}`}
          breadcrumb={tx("विद्यार्थी › विवरण", "Students › Details")}
          onClose={() => setViewRow(null)}
          viewContent={<StudentViewContent r={viewRow} />}
        />
      )}

      <StudentImportModal
        open={importOpen}
        checked={checked}
        busy={busy}
        classes={s.activeClasses}
        sections={s.activeSections}
        selectedClassId={importClassId}
        selectedSectionId={importSectionId}
        onClassChange={handleImportClassChange}
        onSectionChange={handleImportSectionChange}
        onPick={(f) => void pickFile(f)}
        onRun={() => void runImport()}
        onTemplate={downloadStudentTemplate}
        onClose={() => { setImportOpen(false); setChecked(null); setImportFile(null); }}
      />
    </div>
  );
}
