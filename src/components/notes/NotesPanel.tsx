import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Clock, StickyNote, AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { noteSchema, fieldErrors } from "../../lib/validators";
import { NOTE_CATEGORIES, catInfo, type NoteCategory } from "../../lib/noteCategories";
import { useTeacherNotes, emptyNote, type NoteDraft, type NoteRow } from "../../hooks/useTeacherNotes";
import RecordModal from "../common/RecordModal";
import EmptyState from "../common/EmptyState";
import type { ItemAction } from "../ItemMenu";
import NoteForm from "./NoteForm";
import NotesList from "./NotesList";
import { useDraft } from "../../hooks/useDraft";
import DraftBanner from "../common/DraftBanner";

/** नोट र रिमाइन्डर: Show list चेकबक्स, category फिल्टर, खोज, र पूरा चौडाइको लिस्ट */

type Modal = { id: string | null; draft: NoteDraft; mode: "new" | "edit" | "view" } | null;

export default function NotesPanel() {
  const { tx, lang } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const notes = useTeacherNotes();
  const newDraft = useDraft<NoteDraft>("notes:new", emptyNote());
  const [showList, setShowList] = useState(false);
  const [cat, setCat] = useState<NoteCategory | "all">("all");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<Modal>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const counts = useMemo(() => {
    const m: Record<string, number> = { all: notes.rows.length };
    notes.rows.forEach((r) => { m[r.category] = (m[r.category] ?? 0) + 1; });
    return m;
  }, [notes.rows]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return notes.rows.filter((r) => (cat === "all" || r.category === cat) && (!s || r.title.toLowerCase().includes(s) || r.details.toLowerCase().includes(s) || r.agenda.toLowerCase().includes(s) || r.decisions.toLowerCase().includes(s)));
  }, [notes.rows, cat, q]);

  const pending = notes.rows.filter((r) => r.category === "reminder" && r.reminderStatus === "pending");
  const catLabel = (k: NoteCategory) => { const c = catInfo(k); return lang === "ne" ? c.ne : c.en; };

  const openNew = () => { setErrs({}); setModal({ id: null, draft: newDraft.hasDraft ? newDraft.value : emptyNote(), mode: "new" }); };
  const openRow = (r: NoteRow, mode: "view" | "edit") => {
    setErrs({});
    setModal({ id: r.id, mode, draft: { date: r.date, category: r.category, title: r.title, details: r.details, agenda: r.agenda, discussion: r.discussion, decisions: r.decisions, remindTime: r.remindTime ?? "", reminderStatus: r.reminderStatus ?? "pending" } });
  };

  const save = async (): Promise<boolean> => {
    if (!modal) return false;
    const d = modal.draft;
    const parsed = noteSchema.safeParse({ date: d.date, category: d.category, title: d.title });
    const found: Record<string, string> = parsed.success ? {} : fieldErrors(parsed.error);
    setErrs(found);
    if (Object.keys(found).length) return false;
    setBusy(true);
    const err = await notes.save(d, modal.id);
    setBusy(false);
    if (err) { toast.error(err); return false; }
    if (modal.mode === "new") newDraft.clear();
    toast.success(tx("सेभ भयो", "Saved"));
    return true;
  };

  const remove = async (r: NoteRow) => {
    if (!confirm(tx("यो नोट मेटाउने?", "Delete this note?"))) return;
    const err = await notes.remove(r.id);
    if (err) toast.error(err); else toast.success(tx("मेटियो", "Deleted"));
  };

  const toggle = async (r: NoteRow) => {
    const err = await notes.toggleDone(r);
    if (err) toast.error(err);
  };

  const actionsFor = (r: NoteRow): ItemAction[] => [
    { label: tx("हेर्नुहोस्", "View"), onClick: () => openRow(r, "view") },
    { label: tx("सम्पादन", "Edit"), onClick: () => openRow(r, "edit") },
    { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void remove(r) },
  ];

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="section-title">{tx("नोट र रिमाइन्डर", "Notes & reminders")}</h2>
          <p className="helper mt-1">{tx("बैठक, कक्षा, कार्यक्रम र रिमाइन्डर एउटै ठाउँमा।", "Meetings, classes, events and reminders in one place.")}</p>
        </div>
        <button type="button" className="btn" onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ नोट", "New note")}</button>
      </div>

      {pending.length > 0 && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          <Clock className="h-4 w-4" aria-hidden="true" />{tx(`${pending.length} रिमाइन्डर बाँकी छ`, `${pending.length} reminder(s) pending`)}
        </div>
      )}

      <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-slate-800">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand-ring" checked={showList} onChange={(e) => setShowList(e.target.checked)} />
        {tx("Show list (सूची देखाउनुहोस्)", "Show list")}
      </label>

      {!showList && notes.rows.length === 0 && !notes.loading && (
        <EmptyState icon={StickyNote} title={tx("अहिलेसम्म कुनै नोट छैन", "No notes yet")} hint={tx("बैठकको निर्णय, कक्षाको टिप्पणी, वा रिमाइन्डर लेख्न \"नयाँ नोट\" थिच्नुहोस्।", "Press \"New note\" to write meeting decisions, class remarks or a reminder.")} />
      )}

      {showList && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <label className="relative block md:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <input type="search" className="field min-h-[44px] pl-9 text-base md:min-h-[40px] md:text-sm" placeholder={tx("शीर्षक वा विवरण खोज्नुहोस्", "Search title or details")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tx("खोज्नुहोस्", "Search")} />
            </label>
            <div className="flex gap-2 overflow-x-auto no-scrollbar whitespace-nowrap" role="tablist">
              {[{ key: "all" as const, label: tx("सबै", "All") }, ...NOTE_CATEGORIES.map((c) => ({ key: c.key, label: lang === "ne" ? c.ne : c.en }))].map((c) => (
                <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ${cat === c.key ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>
                  {c.label} <span className="num opacity-70">{counts[c.key] ?? 0}</span>
                </button>
              ))}
            </div>
          </div>

          {notes.error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{notes.error}</p></div><button type="button" onClick={() => void notes.reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button></div>}

          {notes.loading && notes.rows.length === 0 && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>}

          {!notes.loading && filtered.length === 0 && (
            <EmptyState icon={StickyNote} title={notes.rows.length === 0 ? tx("अहिलेसम्म कुनै नोट छैन", "No notes yet") : tx("फिल्टरसँग मिल्ने नोट भेटिएन", "No notes match these filters")} hint={tx("खोज वा category परिवर्तन गरेर हेर्नुहोस्।", "Try changing the search or category.")} />
          )}

          {filtered.length > 0 && (
            <>
              <p className="helper num">{tx(`${filtered.length} नोट देखाइँदैछ · डबल क्लिक गर्दा हेर्न सकिन्छ`, `Showing ${filtered.length} note(s) · double-click to view`)}</p>
              <NotesList rows={filtered} datePref={datePref} actionsFor={actionsFor} onOpen={(r) => openRow(r, "view")} onToggle={(r) => void toggle(r)} />
            </>
          )}
        </div>
      )}

      {modal && (
        <RecordModal
          open
          startInEdit={modal.mode !== "view"}
          title={modal.mode === "new" ? tx("नयाँ नोट", "New note") : modal.draft.title || catLabel(modal.draft.category)}
          onClose={() => setModal(null)}
          viewContent={
            modal.mode === "view" ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${catInfo(modal.draft.category).chip}`}>{catLabel(modal.draft.category)}</span>
                  <span className="helper num">{displayDate(modal.draft.date, datePref)}{modal.draft.remindTime ? ` · ${modal.draft.remindTime}` : ""}</span>
                  {modal.draft.category === "reminder" && <span className="badge badge-neutral">{modal.draft.reminderStatus === "done" ? tx("सकियो", "Done") : tx("बाँकी", "Pending")}</span>}
                </div>
                {modal.draft.category === "meeting" ? (
                  <dl className="space-y-3">
                    <div><dt className="helper">{tx("एजेन्डा", "Agenda")}</dt><dd className="body-text whitespace-pre-wrap">{modal.draft.agenda || "—"}</dd></div>
                    <div><dt className="helper">{tx("छलफल", "Discussion")}</dt><dd className="body-text whitespace-pre-wrap">{modal.draft.discussion || "—"}</dd></div>
                    <div><dt className="helper">{tx("निर्णय", "Decisions")}</dt><dd className="body-text whitespace-pre-wrap">{modal.draft.decisions || "—"}</dd></div>
                  </dl>
                ) : <p className="body-text whitespace-pre-wrap">{modal.draft.details || "—"}</p>}
              </div>
            ) : <div />
          }
          editContent={
            <div className="space-y-4">
              {modal.mode === "new" && newDraft.hasDraft && (
                <DraftBanner savedAt={newDraft.savedAt} onRestore={() => setModal({ ...modal, draft: newDraft.restore() })} onDiscard={() => { newDraft.discard(); setModal({ ...modal, draft: emptyNote() }); }} />
              )}
              <NoteForm d={modal.draft} set={(nd) => { setModal({ ...modal, draft: nd }); if (modal.mode === "new") newDraft.setValue(nd); }} errors={errs} />
            </div>
          }
          canEdit={modal.mode === "view"}
          onSave={save}
          onCancel={() => setModal(null)}
        />
      )}
      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </section>
  );
}
