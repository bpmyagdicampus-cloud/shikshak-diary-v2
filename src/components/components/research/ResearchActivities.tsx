import { useCallback, useMemo, useState } from "react";
import { usePersistedModal } from "../../hooks/usePersistedModal";
import { toast } from "sonner";
import { Plus, Settings2, AlertTriangle, RefreshCw, FileText } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { todayIso } from "../../lib/calendarDays";
import { displayDate } from "../../lib/dates";
import { activitySchema, fieldErrors } from "../../lib/validators";
import { useActivityCategories } from "../../hooks/useActivityCategories";
import { useTeachingActivities, emptyActivity, type ActivityDraft, type ActivityRow } from "../../hooks/useTeachingActivities";
import RecordModal from "../common/RecordModal";
import EmptyState from "../common/EmptyState";
import type { ItemAction } from "../ItemMenu";
import ActivityForm from "./ActivityForm";
import ActivityList from "./ActivityList";
import CategoryManager from "./CategoryManager";

/** Records → Research & other activities: सूची, थप्ने/सम्पादन, PDF प्रमाण, category व्यवस्थापन */

type Modal = { mode: "new" | "view" | "edit"; id: string | null; draft: ActivityDraft; file: File | null; oldPath: string | null; currentName: string | null } | null;

const isNewMode = (m: { mode: string }) => m.mode === "new";

export default function ResearchActivities() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const cats = useActivityCategories();
  const acts = useTeachingActivities();
  const [catFilter, setCatFilter] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const persistable = useMemo(() => (modal ? { ...modal, file: null } : null), [modal]);
  const restoreModal = useCallback((v: typeof persistable) => setModal(v), []);
  usePersistedModal("research:form", persistable, restoreModal, isNewMode);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showCats, setShowCats] = useState(false);
  const canManage = can.campusAdmin || can.deptHead;

  const catOf = (id: string) => cats.items.find((c) => c.id === id);
  const activeCats = cats.items.filter((c) => c.isActive);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return acts.rows.filter((r) => (!catFilter || r.categoryId === catFilter) && (!q || r.title.toLowerCase().includes(q)));
  }, [acts.rows, catFilter, search]);

  const openNew = () => {
    const first = activeCats[0]?.id ?? "";
    setErrs({});
    setModal({ mode: "new", id: null, draft: emptyActivity(first, todayIso()), file: null, oldPath: null, currentName: null });
  };

  const openRow = (r: ActivityRow, mode: "view" | "edit") => {
    setErrs({});
    setModal({
      mode, id: r.id,
      draft: { categoryId: r.categoryId, date: r.date, title: r.title, details: r.details, quantity: r.quantity },
      file: null, oldPath: r.evidencePath, currentName: r.evidenceName,
    });
  };

  const viewEvidence = async (r: ActivityRow) => {
    if (!r.evidencePath) return;
    const url = await acts.openEvidence(r.evidencePath);
    if (url) window.open(url, "_blank", "noopener"); else toast.error(tx("प्रमाण खोल्न सकिएन।", "Could not open the evidence."));
  };

  const save = async (): Promise<boolean> => {
    if (!modal) return false;
    const d = modal.draft;
    const parsed = activitySchema.safeParse({ categoryId: d.categoryId, date: d.date, title: d.title, quantity: d.quantity });
    const found: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    setErrs(found);
    if (Object.keys(found).length) return false;
    setBusy(true);
    const res = await acts.save(d, modal.id, modal.file, modal.oldPath);
    setBusy(false);
    if (res.error) {
      toast.error(res.error === "PDF_ONLY" ? tx("PDF फाइल मात्र छान्नुहोस्।", "Choose a PDF file only.") : res.error === "FILE_TOO_LARGE" ? tx("फाइल ५ MB भन्दा सानो हुनुपर्छ।", "The file must be under 5 MB.") : res.error);
      return false;
    }
    toast.success(tx("सेभ भयो", "Saved"));
    return true;
  };

  const remove = async (r: ActivityRow) => {
    if (!confirm(tx("यो गतिविधि र प्रमाण मेटाउने?", "Delete this activity and its evidence?"))) return;
    const err = await acts.remove(r);
    if (err) toast.error(err); else toast.success(tx("मेटियो", "Deleted"));
  };

  const actionsFor = (r: ActivityRow): ItemAction[] => {
    const list: ItemAction[] = [{ label: tx("हेर्नुहोस्", "View"), onClick: () => openRow(r, "view") }];
    if (r.evidencePath) list.push({ label: tx("प्रमाण (PDF)", "Evidence (PDF)"), onClick: () => void viewEvidence(r) });
    list.push({ label: tx("सम्पादन", "Edit"), onClick: () => openRow(r, "edit") });
    list.push({ label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void remove(r) });
    return list;
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="section-title">{tx("शिक्षणबाहेक गतिविधि", "Activities beyond teaching")} <span className="helper font-normal num">({acts.rows.length})</span></h2>
        <div className="flex flex-wrap gap-2">
          {canManage && <button type="button" className="btn-ghost" onClick={() => setShowCats(true)}><Settings2 className="h-4 w-4" aria-hidden="true" />{tx("प्रकार व्यवस्थापन", "Manage categories")}</button>}
          <button type="button" className="btn" disabled={activeCats.length === 0} onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ गतिविधि", "New activity")}</button>
        </div>
      </div>

      <div className="card grid grid-cols-1 gap-3 p-3 sm:grid-cols-2 sm:p-4">
        <select className="field h-10 text-base md:h-9 md:text-sm" value={catFilter} onChange={(e) => setCatFilter(e.target.value)} aria-label={tx("प्रकार", "Category")}>
          <option value="">{tx("सबै प्रकार", "All categories")}</option>
          {cats.items.map((c) => <option key={c.id} value={c.id}>{pick(c.nameNe, c.nameEn)}</option>)}
        </select>
        <input type="search" className="field h-10 text-base md:h-9 md:text-sm" placeholder={tx("शीर्षक खोज्नुहोस्", "Search title")} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={tx("खोज्नुहोस्", "Search")} />
      </div>

      {(acts.error || cats.error) && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{tx("डाटा लोड गर्न सकिएन।", "Could not load data.")} <span className="helper text-rose-600">{acts.error ?? cats.error}</span></p></div>
          <button type="button" onClick={() => { void acts.reload(); void cats.reload(); }} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button>
        </div>
      )}

      {(acts.loading || cats.loading) && acts.rows.length === 0 && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

      {!acts.loading && rows.length === 0 && (
        <EmptyState
          icon={FileText}
          title={acts.rows.length === 0 ? tx("अहिलेसम्म कुनै गतिविधि छैन", "No activities recorded yet") : tx("फिल्टरसँग मिल्ने गतिविधि भेटिएन", "No activities match the filters")}
          hint={acts.rows.length === 0 ? tx("शिक्षणबाहेक गरेका काम (जस्तै अनुसन्धान, अतिरिक्त कक्षा, परीक्षा ड्युटी) थप्नुहोस्। संख्या वा घण्टा र PDF प्रमाण पनि जोड्न सकिन्छ।", "Record work beyond teaching (research, extra classes, exam duty). Add the count or hours and a PDF evidence.") : tx("फिल्टर परिवर्तन गरेर हेर्नुहोस्।", "Try changing the filters.")}
          action={acts.rows.length === 0 && activeCats.length > 0 ? { label: tx("नयाँ गतिविधि", "New activity"), onClick: openNew } : undefined}
        />
      )}

      {rows.length > 0 && <ActivityList rows={rows} categories={cats.items} datePref={datePref} actionsFor={actionsFor} onOpen={(r) => openRow(r, "view")} />}

      {modal && (
        <RecordModal
          open
          startInEdit={modal.mode !== "view"}
          title={modal.mode === "new" ? tx("नयाँ गतिविधि", "New activity") : (catOf(modal.draft.categoryId) ? pick(catOf(modal.draft.categoryId)!.nameNe, catOf(modal.draft.categoryId)!.nameEn) : tx("गतिविधि", "Activity"))}
          onClose={() => setModal(null)}
          viewContent={
            modal.mode === "view" ? (
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div><dt className="helper">{tx("मिति (BS)", "Date (BS)")}</dt><dd className="body-text num">{displayDate(modal.draft.date, datePref)}</dd></div>
                <div><dt className="helper">{tx("संख्या / घण्टा", "Quantity / hours")}</dt><dd className="body-text num">{modal.draft.quantity}</dd></div>
                <div className="sm:col-span-2"><dt className="helper">{tx("शीर्षक", "Title")}</dt><dd className="body-text">{modal.draft.title || "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="helper">{tx("विवरण / परिणाम", "Details / outcome")}</dt><dd className="body-text whitespace-pre-wrap">{modal.draft.details || "—"}</dd></div>
                {modal.currentName && (
                  <div className="sm:col-span-2">
                    <button type="button" className="btn-ghost" onClick={() => { const r = acts.rows.find((x) => x.id === modal.id); if (r) void viewEvidence(r); }}>
                      <FileText className="h-4 w-4" aria-hidden="true" />{tx("प्रमाण (PDF) खोल्नुहोस्", "Open evidence (PDF)")}
                    </button>
                  </div>
                )}
              </dl>
            ) : <div />
          }
          editContent={
            <ActivityForm
              d={modal.draft}
              setD={(nd) => setModal({ ...modal, draft: nd })}
              categories={activeCats}
              file={modal.file}
              setFile={(f) => setModal({ ...modal, file: f })}
              currentFileName={modal.currentName}
              errors={errs}
            />
          }
          canEdit={modal.mode === "view"}
          onSave={save}
          onCancel={() => setModal(null)}
        />
      )}

      {showCats && (
        <CategoryManager
          items={cats.items}
          onAdd={cats.add}
          onUpdate={cats.update}
          onRemove={cats.remove}
          onClose={() => setShowCats(false)}
          onNotify={(m) => { if (m) toast.error(m); else void cats.reload(); }}
        />
      )}
      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </section>
  );
}
