import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "../lib/i18n";
import { displayDate } from "../lib/dates";
import { useAuthStore } from "../lib/store";
import { todayIso } from "../lib/calendarDays";
import { assessmentSchema, fieldErrors } from "../lib/validators";
import { useMyClassSubjectsForPlan } from "../hooks/usePlanning";
import { useAssessments, loadRoster, loadMarks, saveAssessment, removeAssessment, emptyAssessmentDraft, type AssessmentDraft, type AssessmentRow, type MarkEntry, type RosterStudent } from "../hooks/useAssessments";
import RecordModal from "../components/common/RecordModal";
import ItemMenu, { type ItemAction } from "../components/ItemMenu";
import AssessmentForm from "../components/records/AssessmentForm";
import { kindLabel } from "../components/records/assessmentLabels";
import InternalEvaluation from "../components/records/InternalEvaluation";
import { useAssessmentTypes } from "../hooks/useAssessmentTypes";
import { useSearchParams } from "react-router-dom";
import ResearchActivities from "../components/research/ResearchActivities";
import PeerObservations from "../components/peer/PeerObservations";
import NotesPanel from "../components/notes/NotesPanel";

/** Records: Student assessment & exams (अन्य tab पछि) */

type Tab = "assessment" | "internal" | "research" | "peer" | "notes" | "reminders" | "leave";

const TABS: { key: Tab; ne: string; en: string; ready: boolean }[] = [
  { key: "assessment", ne: "विद्यार्थी मूल्याङ्कन", en: "Student assessment", ready: true },
  { key: "research", ne: "अनुसन्धान र क्रियाकलाप", en: "Research & activities", ready: true },
  { key: "peer", ne: "सहकर्मी अवलोकन", en: "Peer observation", ready: true },
  { key: "notes", ne: "नोट र रिमाइन्डर", en: "Notes & reminders", ready: true },
  { key: "leave", ne: "बिदा", en: "Leave", ready: false },
];

type ModalState = { mode: "new" | "view" | "edit"; id: string | null; draft: AssessmentDraft; roster: RosterStudent[]; marks: Record<string, MarkEntry> } | null;

export default function Records() {
  const { tx, pick } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const mine = useMyClassSubjectsForPlan();
  const [params] = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<Tab>((initialTab as Tab) || "assessment");
  const [csFilter, setCsFilter] = useState("");
  const list = useAssessments(csFilter);
  const typeList = useAssessmentTypes();
  const kinds = typeList.types.filter((t) => t.isActive).map((t) => ({ code: t.code, label: tx(t.nameNe, t.nameEn) }));
  const [modal, setModal] = useState<ModalState>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const csOptions = useMemo(() => mine.items.map((c) => ({ id: c.id, label: `${pick(c.classNameNe, c.classNameEn)} · ${pick(c.subjectNameNe, c.subjectNameEn)}` })), [mine.items, pick]);
  const csLabel = (id: string) => csOptions.find((o) => o.id === id)?.label ?? "—";

  const openNew = async () => {
    const first = csFilter || csOptions[0]?.id || "";
    if (!first) return toast.error(tx("कक्षा-विषय छनोट गर्नुहोस्।", "Select a class-subject."));
    const roster = await loadRoster(first);
    setErrs({});
    setModal({ mode: "new", id: null, draft: { ...emptyAssessmentDraft(first), date: todayIso() }, roster, marks: {} });
  };

  const openRow = async (r: AssessmentRow, mode: "view" | "edit") => {
    const [roster, marks] = await Promise.all([loadRoster(r.csId), loadMarks(r.id)]);
    setErrs({});
    setModal({
      mode, id: r.id,
      draft: { csId: r.csId, date: r.date, kind: r.kind, title: r.title, fullMarks: r.fullMarks },
      roster, marks,
    });
  };

  const save = async (): Promise<boolean> => {
    if (!modal) return false;
    const d = modal.draft;
    const parsed = assessmentSchema.safeParse({ kind: d.kind, title: d.title, fullMarks: d.fullMarks, date: d.date });
    const found: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    if (!d.csId) found.csId = "REQUIRED";
    const bad = Object.entries(modal.marks).find(([, v]) => v.marks !== "" && (Number(v.marks) < 0 || Number(v.marks) > d.fullMarks));
    if (bad) toast.error(tx("प्राप्ताङ्क ० देखि पूर्णाङ्कभित्र हुनुपर्छ।", "Marks must be between 0 and the full marks."));
    setErrs(found);
    if (Object.keys(found).length || bad) return false;
    setBusy(true);
    const res = await saveAssessment(d, modal.id, modal.marks);
    setBusy(false);
    if (res.error) { toast.error(res.error); return false; }
    toast.success(tx("सेभ भयो", "Saved"));
    await list.reload();
    return true;
  };

  const remove = async (id: string) => {
    if (!confirm(tx("यो मूल्याङ्कन र सबै प्राप्ताङ्क मेटाउने?", "Delete this assessment and all its marks?"))) return;
    const err = await removeAssessment(id);
    if (err) toast.error(err);
    else { toast.success(tx("मेटियो", "Deleted")); await list.reload(); }
  };

  const actionsFor = (r: AssessmentRow): ItemAction[] => [
    { label: tx("हेर्नुहोस्", "View"), onClick: () => void openRow(r, "view") },
    { label: tx("सम्पादन", "Edit"), onClick: () => void openRow(r, "edit") },
    { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void remove(r.id) },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="page-title">{tx("रेकर्ड", "Records")}</h1>
          <p className="helper mt-1">{tx("विद्यार्थी मूल्याङ्कन, परीक्षा र अन्य अभिलेख।", "Student assessment, exams and other records.")}</p>
        </div>
        {tab === "assessment" && (
          <button type="button" onClick={() => void openNew()} className="btn"><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ मूल्याङ्कन", "New assessment")}</button>
        )}
      </div>

      <div className="flex gap-1 overflow-x-auto no-scrollbar border-b border-slate-200" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${tab === t.key ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
            {tx(t.ne, t.en)}{!t.ready && <span className="ml-1.5 helper">({tx("छिट्टै", "soon")})</span>}
          </button>
        ))}
      </div>


      {tab === "research" && <ResearchActivities />}
      {tab === "peer" && <PeerObservations />}
      {tab === "notes" && <NotesPanel />}

      {tab !== "assessment" && tab !== "research" && tab !== "peer" && tab !== "notes" && (
        <div className="card py-12 text-center"><p className="card-title">{tx("यो भाग छिट्टै थपिनेछ", "This section will be added soon")}</p></div>
      )}

      {tab === "assessment" && (
        <>
          <div className="card p-3 sm:p-4">
            <select className="field h-10 max-w-md text-base md:h-9 md:text-sm" value={csFilter} onChange={(e) => setCsFilter(e.target.value)} aria-label={tx("कक्षा", "Class")}>
              <option value="">{tx("सबै कक्षा", "All classes")}</option>
              {csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          </div>

          {list.error && (
            <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{tx("मूल्याङ्कन लोड गर्न सकिएन।", "Could not load assessments.")} <span className="helper text-rose-600">{list.error}</span></p></div>
              <button type="button" onClick={() => void list.reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button>
            </div>
          )}

          {list.loading && list.rows.length === 0 && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

          {!list.loading && list.rows.length === 0 && (
            <div className="card flex flex-col items-center gap-3 py-12 text-center">
              <p className="card-title">{tx("अहिलेसम्म कुनै मूल्याङ्कन छैन", "No assessments yet")}</p>
              <button type="button" onClick={() => void openNew()} className="btn mt-1">{tx("नयाँ मूल्याङ्कन", "New assessment")}</button>
            </div>
          )}

          {list.rows.length > 0 && (
            <ul className="card divide-y divide-slate-100 p-0">
              {list.rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <button type="button" onClick={() => void openRow(r, "view")} className="min-w-0 flex-1 text-left">
                    <p className="card-title truncate">{r.title || kindLabel(r.kind, tx)} · <span className="helper">{kindLabel(r.kind, tx)}</span></p>
                    <p className="helper mt-0.5 truncate num">{displayDate(r.date, datePref)} · {csLabel(r.csId)} · {tx(`पूर्णाङ्क ${r.fullMarks}`, `FM ${r.fullMarks}`)}</p>
                  </button>
                  <span className="badge badge-neutral num shrink-0">{tx(`${r.markedCount} अङ्कित`, `${r.markedCount} marked`)}</span>
                  <ItemMenu actions={actionsFor(r)} />
                </li>
              ))}
            </ul>
          )}
          <section className="space-y-4 border-t border-slate-200 pt-6">
            <h2 className="section-title">{tx("आन्तरिक मूल्याङ्कन", "Internal evaluation")}</h2>
            <InternalEvaluation csOptions={csOptions} />
          </section>
        </>
      )}

      {modal && (
        <RecordModal
          open
          startInEdit={modal.mode !== "view"}
          title={modal.mode === "new" ? tx("नयाँ मूल्याङ्कन", "New assessment") : modal.draft.title || kindLabel(modal.draft.kind || "other", tx)}
          onClose={() => setModal(null)}
          viewContent={
            modal.mode === "view" ? (
              <div className="space-y-3">
                <p className="helper num">{displayDate(modal.draft.date, datePref)} · {csLabel(modal.draft.csId)} · {tx(`पूर्णाङ्क ${modal.draft.fullMarks}`, `FM ${modal.draft.fullMarks}`)}</p>
                <div className="max-h-[55vh] overflow-auto rounded-lg border border-slate-200">
                  <table className="tbl">
                    <thead className="sticky top-0 z-10"><tr><th>{tx("विद्यार्थी", "Student")}</th><th className="text-right">{tx("प्राप्ताङ्क", "Marks")}</th><th>{tx("टिप्पणी", "Comment")}</th></tr></thead>
                    <tbody>
                      {modal.roster.map((s) => (
                        <tr key={s.id}>
                          <td>{s.name}</td>
                          <td className="text-right num">{modal.marks[s.id]?.marks || "—"}</td>
                          <td className="helper">{modal.marks[s.id]?.comment || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : <div />
          }
          editContent={
            <AssessmentForm
              d={modal.draft}
              setD={(nd) => setModal({ ...modal, draft: nd })}
              roster={modal.roster}
              marks={modal.marks}
              setMarks={(m) => setModal({ ...modal, marks: m })}
              csOptions={csOptions}
              errors={errs}
              kinds={kinds}
            />
          }
          canEdit={modal.mode === "view"}
          onSave={save}
          onCancel={() => setModal(null)}
        />
      )}
      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </div>
  );
}
