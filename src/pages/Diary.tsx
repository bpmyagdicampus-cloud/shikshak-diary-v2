import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { usePersistedModal } from "../hooks/usePersistedModal";
import { toast } from "sonner";
import { Plus, AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuthStore } from "../lib/store";
import { adIsoToBs, displayDate } from "../lib/dates";
import { useDiary, bsFromIso, isEditable, isValidBs, todayIso, loadEntryAttendance, type DiaryDraft, type DiaryEntry, type DiaryErrorKey } from "../hooks/useDiary";
import { loadSections, loadDiaryRoster, type DiarySection, type DiaryRosterStudent } from "../hooks/useDiaryRoster";
import DiaryEntryForm from "../components/diary/DiaryEntryForm";
import DiaryFilters, { type Option } from "../components/diary/DiaryFilters";
import TeacherRoutineStrip from "../components/diary/TeacherRoutineStrip";
import DiaryTable from "../components/diary/DiaryTable";
import DiaryMobileCards from "../components/diary/DiaryMobileCards";
import RecordModal from "../components/common/RecordModal";
import type { ItemAction } from "../components/ItemMenu";
import type { DiaryRow } from "../components/diary/diaryRows";
import { diarySchema, fieldErrors } from "../lib/validators";
import { logAudit } from "../lib/audit";

/** दैनिक डायरी: सूची, फिल्टर, र फारम (सेक्सन, हाजिरी, कुल संख्या). Backend: useDiary + useDiaryRoster. */

const BS_MONTHS: { ne: string; en: string }[] = [
  { ne: "बैशाख", en: "Baisakh" }, { ne: "जेठ", en: "Jestha" }, { ne: "असार", en: "Ashad" },
  { ne: "साउन", en: "Shrawan" }, { ne: "भदौ", en: "Bhadra" }, { ne: "असोज", en: "Ashwin" },
  { ne: "कार्तिक", en: "Kartik" }, { ne: "मंसिर", en: "Mangsir" }, { ne: "पुष", en: "Poush" },
  { ne: "माघ", en: "Magh" }, { ne: "फागुन", en: "Falgun" }, { ne: "चैत", en: "Chaitra" },
];

const emptyDraft = (): DiaryDraft => ({
  classSubjectId: "", bs: bsFromIso(todayIso()), lh: 1, unit: "", topic: "", totalStudents: 0, presentCount: 0, absentCount: 0,
  remarks: "", activities: [], specialRemark: "", specialInMonthly: false, methods: "", studentActivities: "", studentFeedback: "", evaluationDone: "",
  sectionId: null, attendance: {}, attendanceTaken: false,
});

const ymOf = (iso: string) => {
  const [y, m] = adIsoToBs(iso).split("-").map(Number);
  return `${y}-${String(m).padStart(2, "0")}`;
};

/** हाजिरी लिइयो भए कुल/उपस्थित/अनुपस्थित roster बाट */
function withCounts(d: DiaryDraft, roster: DiaryRosterStudent[]): DiaryDraft {
  if (!d.attendanceTaken) return d;
  const total = roster.length;
  const present = roster.filter((s) => d.attendance[s.id] !== false).length;
  return { ...d, totalStudents: total, presentCount: present, absentCount: total - present };
}

export default function Diary() {
  const { tx, pick, lang } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const diary = useDiary();
  const [searchParams, setSearchParams] = useSearchParams();

  const currentYm = ymOf(todayIso());
  const [draft, setDraft] = useState<DiaryDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErr, setFieldErr] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [month, setMonth] = useState(currentYm);
  const [classFilter, setClassFilter] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [viewRow, setViewRow] = useState<DiaryRow | null>(null);
  const [sections, setSections] = useState<DiarySection[]>([]);
  const [roster, setRoster] = useState<DiaryRosterStudent[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [wholeClass, setWholeClass] = useState(false);
  // खुला "नयाँ डायरी" फारम (डाटा सहित) रिफ्रेस पछि पनि कायम; Save/Cancel पछि मात्र हट्छ
  const persistedForm = useMemo(() => (formOpen && editingId === null ? { draft, wholeClass } : null), [formOpen, editingId, draft, wholeClass]);
  const restoreForm = useCallback((v: { draft: DiaryDraft; wholeClass: boolean } | null) => {
    if (!v) return;
    setDraft(v.draft);
    setWholeClass(v.wholeClass);
    setEditingId(null);
    setFormOpen(true);
  }, []);
  usePersistedModal("diary:form", persistedForm, restoreForm, () => true);

  // स्क्रिनमा सर्ने "नयाँ डायरी" बटन थिच्दा सिधै नयाँ फारम खोल्ने
  useEffect(() => {
    const onOpenNew = () => {
      setEditingId(null);
      setFormOpen(true);
    };
    window.addEventListener("sd:open-new-diary", onOpenNew);
    return () => window.removeEventListener("sd:open-new-diary", onOpenNew);
  }, []);

  // आजको कक्षा कार्डबाट ?cs=...&new=1 आउँदा सिधै कक्षा-विषय भरिएको नयाँ डायरी खोल्ने
  useEffect(() => {
    const cs = searchParams.get("cs");
    const wantNew = searchParams.get("new");
    if (!cs && !wantNew) return;
    setEditingId(null);
    if (cs) setDraft((prev) => ({ ...emptyDraft(), ...prev, classSubjectId: cs }));
    setFormOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("cs");
    next.delete("new");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const csById = useMemo(() => new Map(diary.classSubjects.map((c) => [c.id, c])), [diary.classSubjects]);

  const rows: DiaryRow[] = useMemo(
    () =>
      diary.entries.map((e: DiaryEntry) => {
        const c = csById.get(e.classSubjectId);
        return {
          id: e.id, entryDate: e.entryDate, bsYm: ymOf(e.entryDate), classSubjectId: e.classSubjectId,
          className: c ? pick(c.classNameNe, c.classNameEn) : "—",
          subjectName: c ? pick(c.subjectNameNe, c.subjectNameEn) : "—",
          topic: e.topic, lh: e.lh, present: e.presentCount, total: e.totalStudents, remarks: e.remarks, entry: e,
        };
      }),
    [diary.entries, csById, pick]
  );

  const monthOptions: Option[] = useMemo(() => {
    const set = new Set<string>([currentYm, ...rows.map((r) => r.bsYm)]);
    return [...set].sort().reverse().map((ym) => {
      const [y, m] = ym.split("-").map(Number);
      const nm = BS_MONTHS[m - 1];
      return { value: ym, label: `${lang === "ne" ? nm.ne : nm.en} ${y}` };
    });
  }, [rows, currentYm, lang]);

  const classOptions: Option[] = useMemo(() => {
    const m = new Map<string, string>();
    diary.classSubjects.forEach((c) => m.set(c.classNameNe, pick(c.classNameNe, c.classNameEn)));
    return [...m.entries()].map(([value, label]) => ({ value, label }));
  }, [diary.classSubjects, pick]);

  const subjectOptions: Option[] = useMemo(() => {
    const m = new Map<string, string>();
    diary.classSubjects.forEach((c) => m.set(c.subjectNameNe, pick(c.subjectNameNe, c.subjectNameEn)));
    return [...m.entries()].map(([value, label]) => ({ value, label }));
  }, [diary.classSubjects, pick]);

  const filtered = rows.filter((r) => {
    if (month !== "all" && r.bsYm !== month) return false;
    if (classFilter && csById.get(r.classSubjectId)?.classNameNe !== classFilter) return false;
    if (subjectFilter && csById.get(r.classSubjectId)?.subjectNameNe !== subjectFilter) return false;
    const q = search.trim().toLowerCase();
    if (q && !(r.topic.toLowerCase().includes(q) || r.remarks.toLowerCase().includes(q))) return false;
    return true;
  });

  const activeCount = (month !== currentYm ? 1 : 0) + (classFilter ? 1 : 0) + (subjectFilter ? 1 : 0) + (search.trim() ? 1 : 0);

  const errorMessage = (key: string): string => {
    const map: Record<DiaryErrorKey, string> = {
      select_class: tx("कक्षा र विषय छान्नुहोस्।", "Select a class and subject."),
      bad_date: tx("BS मिति सही छैन।", "The BS date is not valid."),
      future_date: tx("भविष्यको मिति अनुमति छैन।", "Future dates are not allowed."),
      outside_window: tx("७ दिनभित्रको मिति मात्र अनुमति छ।", "Only dates within the last 7 days are allowed."),
      bad_lh: tx("LH ०.५ देखि १२ भित्र हुनुपर्छ।", "LH must be between 0.5 and 12."),
      bad_counts: tx("विद्यार्थी संख्या नकारात्मक हुन सक्दैन।", "Student counts cannot be negative."),
      bad_present: tx("उपस्थित + अनुपस्थित, कुल विद्यार्थी भन्दा बढी हुन सक्दैन।", "Present + absent cannot exceed total students."),
    };
    return (Object.keys(map) as DiaryErrorKey[]).includes(key as DiaryErrorKey) ? map[key as DiaryErrorKey] : key;
  };

  /* कक्षा-विषय बदलिँदा सेक्सन र roster लोड */
  useEffect(() => {
    if (!draft.classSubjectId) { setSections([]); setRoster([]); return; }
    let cancelled = false;
    (async () => {
      const secs = await loadSections(draft.classSubjectId);
      if (!cancelled) setSections(secs);
    })();
    return () => { cancelled = true; };
  }, [draft.classSubjectId]);

  /* सेक्सन/पूरै कक्षा बदलिँदा roster */
  useEffect(() => {
    if (!draft.classSubjectId) return;
    let cancelled = false;
    setRosterLoading(true);
    (async () => {
      const r = await loadDiaryRoster(draft.classSubjectId, wholeClass ? null : draft.sectionId);
      if (cancelled) return;
      setRoster(r);
      setRosterLoading(false);
    })();
    return () => { cancelled = true; };
  }, [draft.classSubjectId, draft.sectionId, wholeClass]);

  /* हाजिरी लिँदा roster का सबै विद्यार्थी डिफल्ट उपस्थित; गणना अद्यावधिक */
  useEffect(() => {
    if (!draft.attendanceTaken) return;
    setDraft((d) => {
      const attendance = Object.fromEntries(roster.map((s) => [s.id, d.attendance[s.id] ?? true]));
      return withCounts({ ...d, attendance }, roster);
    });
  }, [roster, draft.attendanceTaken]);

  const openNew = () => {
    setEditingId(null);
    setDraft(emptyDraft());
    setWholeClass(false);
    setErrorText(null);
    setFieldErr({});
    setFormOpen(true);
  };

  const startEdit = async (e: DiaryEntry) => {
    setViewRow(null);
    setEditingId(e.id);
    setErrorText(null);
    setFieldErr({});
    const attendance = e.attendanceTaken ? await loadEntryAttendance(e.id) : {};
    setWholeClass(e.sectionId === null);
    setDraft({
      classSubjectId: e.classSubjectId, bs: bsFromIso(e.entryDate), lh: e.lh, unit: e.unit, topic: e.topic,
      totalStudents: e.totalStudents, presentCount: e.presentCount, absentCount: e.absentCount, remarks: e.remarks,
      activities: e.activities, specialRemark: e.specialRemark, specialInMonthly: e.specialInMonthly,
      methods: e.methods, studentActivities: e.studentActivities, studentFeedback: e.studentFeedback, evaluationDone: e.evaluationDone,
      sectionId: e.sectionId, attendanceTaken: e.attendanceTaken, attendance,
    });
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setErrorText(null);
    setWholeClass(false);
  };

  const submit = async () => {
    const d = withCounts({ ...draft, sectionId: wholeClass ? null : draft.sectionId }, roster);
    if (!isValidBs(d.bs)) setFieldErr((f) => ({ ...f, bs: "REQUIRED" }));
    const parsed = diarySchema.safeParse({
      classSubjectId: d.classSubjectId, topic: d.topic, lh: d.lh,
      totalStudents: d.totalStudents, presentCount: d.presentCount, absentCount: d.absentCount,
    });
    const errs: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    if (!isValidBs(d.bs)) errs.bs = "REQUIRED";
    setFieldErr(errs);
    if (Object.keys(errs).length > 0) return;

    setBusy(true);
    setErrorText(null);
    const result = await diary.saveEntry(d, editingId);
    setBusy(false);
    if (result) {
      setErrorText(errorMessage(result));
      return;
    }
    void logAudit({ action: editingId ? "update" : "create", entityType: "diary", entityId: editingId, summary: `Diary entry ${editingId ? "updated" : "created"} · LH ${d.lh}` });
    toast.success(editingId ? tx("डायरी अपडेट भयो", "Entry updated") : tx("डायरी सेभ भयो", "Entry saved"));
    closeForm();
  };

  const remove = async (id: string) => {
    if (!confirm(tx("यो डायरी मेटाउने?", "Delete this entry?"))) return;
    const result = await diary.deleteEntry(id);
    if (result) toast.error(result);
    else {
      toast.success(tx("मेटियो", "Deleted"));
      void logAudit({ action: "delete", entityType: "diary", entityId: id, summary: "Diary entry deleted" });
    }
    setViewRow(null);
  };

  const actionsFor = (r: DiaryRow): ItemAction[] => {
    const acts: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => setViewRow(r) }];
    if (isEditable(r.entryDate)) {
      acts.push({ label: tx("सम्पादन", "Edit"), onClick: () => void startEdit(r.entry) });
      acts.push({ label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void remove(r.id) });
    }
    return acts;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{tx("दैनिक डायरी", "Daily diary")}</h1>
          <p className="helper mt-1">{tx("७ दिनभित्रका प्रविष्टि मात्र सम्पादन वा मेटाउन सकिन्छ।", "You can edit or delete entries from the last 7 days only.")}</p>
        </div>
        {!formOpen && (
          <button type="button" onClick={openNew} className="btn w-full sm:w-auto" disabled={diary.classSubjects.length === 0}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {tx("नयाँ डायरी", "New entry")}
          </button>
        )}
      </div>

      {formOpen && (
        <DiaryEntryForm
          options={diary.classSubjects}
          draft={draft}
          onChange={(patch) => setDraft((d) => withCounts({ ...d, ...patch }, roster))}
          onSubmit={() => void submit()}
          onCancel={closeForm}
          busy={busy}
          editing={editingId !== null}
          errorText={errorText}
          errors={fieldErr}
          sections={sections}
          roster={roster}
          attendance={draft.attendance}
          onAttendance={(m) => setDraft((d) => withCounts({ ...d, attendance: m }, roster))}
          onSection={(id) => setDraft((d) => ({ ...d, sectionId: id }))}
          wholeClass={wholeClass}
          onWholeClass={(v) => { setWholeClass(v); if (v) setDraft((d) => ({ ...d, sectionId: null })); }}
          onAttendanceTaken={(v) => setDraft((d) => withCounts({ ...d, attendanceTaken: v, attendance: v ? d.attendance : {} }, roster))}
          rosterLoading={rosterLoading}
        />
      )}

      {diary.error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <p className="body-text">{tx("डायरी लोड गर्न सकिएन।", "Could not load entries.")} <span className="helper text-rose-600">{diary.error}</span></p>
          </div>
          <button type="button" onClick={() => void diary.reload()} className="btn-ghost min-h-[40px] self-start sm:self-auto">
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {tx("पुनः प्रयास", "Retry")}
          </button>
        </div>
      )}

      <TeacherRoutineStrip onQuickLog={(csId) => { setEditingId(null); setDraft({ ...emptyDraft(), classSubjectId: csId }); setFormOpen(true); }} />
      <DiaryFilters
        search={search} onSearch={setSearch}
        month={month} onMonth={setMonth} monthOptions={monthOptions}
        classValue={classFilter} onClass={setClassFilter} classOptions={classOptions}
        subjectValue={subjectFilter} onSubject={setSubjectFilter} subjectOptions={subjectOptions}
        activeCount={activeCount}
      />

      {diary.loading && rows.length === 0 && (
        <div className="card space-y-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>
      )}

      {!diary.loading && filtered.length === 0 && (
        <div className="card flex flex-col items-center gap-3 py-12 text-center">
          <p className="card-title">{rows.length === 0 ? tx("अहिलेसम्म कुनै डायरी छैन", "No diary entries yet") : tx("फिल्टरसँग मिल्ने डायरी भेटिएन", "No entries match these filters")}</p>
          <p className="helper max-w-xs">{rows.length === 0 ? tx("पहिलो प्रविष्टि थप्नुहोस्।", "Add your first entry.") : tx("फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters.")}</p>
          {rows.length === 0 && diary.classSubjects.length > 0 && <button type="button" onClick={openNew} className="btn mt-1">{tx("नयाँ डायरी", "New entry")}</button>}
        </div>
      )}

      {filtered.length > 0 && (
        <>
          <DiaryTable rows={filtered} datePref={datePref} actionsFor={actionsFor} onOpen={setViewRow} />
          <DiaryMobileCards rows={filtered} datePref={datePref} actionsFor={actionsFor} onOpen={setViewRow} />
        </>
      )}

      {viewRow && (
        <RecordModal
          open
          title={`${viewRow.className} · ${viewRow.subjectName}`}
          onClose={() => setViewRow(null)}
          viewContent={
            <dl className="grid gap-4 sm:grid-cols-2">
              <div><dt className="helper">{tx("मिति (BS)", "Date (BS)")}</dt><dd className="body-text num">{displayDate(viewRow.entryDate, datePref)}</dd></div>
              <div><dt className="helper">LH</dt><dd className="body-text num">{viewRow.lh}</dd></div>
              <div><dt className="helper">{tx("शीर्षक", "Topic")}</dt><dd className="body-text">{viewRow.topic || "—"}</dd></div>
              <div><dt className="helper">{tx("एकाइ", "Unit")}</dt><dd className="body-text">{viewRow.entry.unit || "—"}</dd></div>
              <div><dt className="helper">{tx("उपस्थित / कुल", "Present / Total")}</dt><dd className="body-text num">{viewRow.present} / {viewRow.total}</dd></div>
              <div><dt className="helper">{tx("हाजिरी", "Attendance")}</dt><dd className="body-text">{viewRow.entry.attendanceTaken ? tx("विद्यार्थी-स्तरमा लिइयो", "Taken per student") : tx("कुल संख्या मात्र", "Totals only")}</dd></div>
              <div className="sm:col-span-2"><dt className="helper">{tx("टिप्पणी", "Remarks")}</dt><dd className="body-text whitespace-pre-wrap">{viewRow.remarks || "—"}</dd></div>
            </dl>
          }
          canEdit={isEditable(viewRow.entryDate)}
          onSave={async () => true}
          exportName={`diary-${viewRow.entryDate}`}
        />
      )}
    </div>
  );
}
