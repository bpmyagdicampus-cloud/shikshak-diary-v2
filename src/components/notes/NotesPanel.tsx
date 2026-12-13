import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, CheckCircle2, Circle, Clock, StickyNote, AlertTriangle, RefreshCw } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { noteSchema, fieldErrors } from "../../lib/validators";
import { NOTE_CATEGORIES, catInfo, type NoteCategory } from "../../lib/noteCategories";
import { useTeacherNotes, emptyNote, type NoteDraft, type NoteRow } from "../../hooks/useTeacherNotes";
import RecordModal from "../common/RecordModal";
import EmptyState from "../common/EmptyState";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import NoteForm from "./NoteForm";

/** नोट र रिमाइन्डर: category चिप फिल्टर, खोज, बाँकी रिमाइन्डरको सूची, र कार्ड ग्रिड */

type Modal = { id: string | null; draft: NoteDraft; row: NoteRow | null; mode: "new" | "edit" | "view" } | null;

export default function NotesPanel() {
  const { tx, lang } = useT();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const notes = useTeacherNotes();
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
  const today = todayIso();

  const openNew = () => { setErrs({}); setModal({ id: null, draft: emptyNote(), row: null, mode: "new" }); };
  const openRow = (r: NoteRow, mode: "view" | "edit") => {
    setErrs({});
    setModal({ id: r.id, row: r, mode, draft: { date: r.date, category: r.category, title: r.title, details: r.details, agenda: r.agenda, discussion: r.discussion, decisions: r.decisions, remindTime: r.remindTime ?? "", reminderStatus: r.reminderStatus ?? "pending" } });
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

  const actions = (r: NoteRow): ItemAction[] => [
    { label: tx("हेर्नुहोस्", "View"), onClick: () => openRow(r, "view") },
    { label: tx("सम्पादन", "Edit"), onClick: () => openRow(r, "edit") },
    { label: tx("मेटाउनुहोस्", "Delete"), danger: true, onClick: () => void remove(r) },
  ];

  const catLabel = (k: NoteCategory) => { const c = catInfo(k); return lang === "ne" ? c.ne : c.en; };

  return (
    <section className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="section-title">{tx("नोट र रिमाइन्डर", "Notes & reminders")}</h2>
          <p className="helper mt-1">{tx("बैठक, कक्षा, कार्यक्रम र रिमाइन्डर एउटै ठाउँमा राख्नुहोस्।", "Keep meetings, classes, events and reminders in one place.")}</p>
        </div>
        <button type="button" className="btn" onClick={openNew}><Plus className="h-4 w-4" aria-hidden="true" />{tx("नयाँ नोट", "New note")}</button>
      </div>

      {/* बाँकी रिमाइन्डर */}
      {pending.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900"><Clock className="h-4 w-4" aria-hidden="true" />{tx(`बाँकी रिमाइन्डर (${pending.length})`, `Pending reminders (${pending.length})`)}</p>
          <ul className="space-y-2">
            {pending.slice(0, 5).map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 rounded-lg bg-white/80 px-3 py-2">
                <button type="button" onClick={() => void toggle(r)} aria-label={tx("सकियो चिन्ह लगाउनुहोस्", "Mark as done")} className="shrink-0 text-amber-700"><Circle className="h-5 w-5" aria-hidden="true" /></button>
                <button type="button" onClick={() => openRow(r, "view")} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-sm font-medium text-slate-900">{r.title}</p>
                  <p className="helper num">{displayDate(r.date, datePref)}{r.remindTime ? ` · ${r.remindTime}` : ""}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* फिल्टर: खोज र category चिप */}
      <div className="card space-y-3 p-3 sm:p-4">
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input type="search" className="field min-h-[44px] pl-9 text-base md:min-h-[40px] md:text-sm" placeholder={tx("शीर्षक वा विवरण खोज्नुहोस्", "Search title or details")} value={q} onChange={(e) => setQ(e.target.value)} aria-label={tx("खोज्नुहोस्", "Search")} />
        </label>
        <div className="flex gap-2 overflow-x-auto no-scrollbar whitespace-nowrap pb-1" role="tablist">
          {[{ key: "all" as const, label: tx("सबै", "All") }, ...NOTE_CATEGORIES.map((c) => ({ key: c.key, label: lang === "ne" ? c.ne : c.en }))].map((c) => (
            <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} onClick={() => setCat(c.key)}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-sm font-medium ring-1 ${cat === c.key ? "bg-slate-900 text-white ring-slate-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}>
              {c.label} <span className="num opacity-70">{counts[c.key] ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {notes.error && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-start gap-3 text-rose-700"><AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" /><p className="body-text">{notes.error}</p></div><button type="button" onClick={() => void notes.reload()} className="btn-ghost min-h-[40px]"><RefreshCw className="h-4 w-4" aria-hidden="true" />{tx("पुनः प्रयास", "Retry")}</button></div>}

      {notes.loading && notes.rows.length === 0 && <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-40 w-full" />)}</div>}

      {!notes.loading && filtered.length === 0 && (
        <EmptyState icon={StickyNote}
          title={notes.rows.length === 0 ? tx("अहिलेसम्म कुनै नोट छैन", "No notes yet") : tx("फिल्टरसँग मिल्ने नोट भेटिएन", "No notes match these filters")}
          hint={notes.rows.length === 0 ? tx("बैठकको निर्णय, कक्षाको टिप्पणी, वा रिमाइन्डर लेख्न \"नयाँ नोट\" थिच्नुहोस्।", "Press \"New note\" to write meeting decisions, class remarks or a reminder.") : tx("खोज वा category परिवर्तन गरेर हेर्नुहोस्।", "Try changing the search or category.")}
          action={notes.rows.length === 0 ? { label: tx("नयाँ नोट", "New note"), onClick: openNew } : undefined} />
      )}

      {/* कार्ड ग्रिड */}
      {filtered.length > 0 && (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((r) => {
            const c = catInfo(r.category);
            const isDone = r.reminderStatus === "done";
            const overdue = r.category === "reminder" && !isDone && r.date < today;
            return (
              <li key={r.id} className={`group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md ${isDone ? "opacity-70" : ""}`}>
                <span className={`absolute inset-y-0 left-0 w-1 ${c.dot}`} aria-hidden="true" />
                <div className="flex flex-1 flex-col gap-3 p-4 pl-5">
                  <div className="flex items-start justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${c.chip}`}>{catLabel(r.category)}</span>
                    <div className="flex items-center gap-1">
                      <span className="helper num whitespace-nowrap">{displayDate(r.date, datePref)}</span>
                      <ItemMenu actions={actions(r)} />
                    </div>
                  </div>
                  <button type="button" onClick={() => openRow(r, "view")} className="text-left">
                    <p className={`card-title line-clamp-2 ${isDone ? "line-through" : ""}`}>{r.title}</p>
                    {r.category === "meeting" ? (
                      <div className="mt-2 space-y-1 text-sm text-slate-600">
                        {r.agenda && <p className="line-clamp-2"><b className="text-slate-800">{tx("एजेन्डा:", "Agenda:")}</b> {r.agenda}</p>}
                        {r.decisions && <p className="line-clamp-2"><b className="text-slate-800">{tx("निर्णय:", "Decisions:")}</b> {r.decisions}</p>}
                      </div>
                    ) : r.details ? <p className="body-text mt-2 line-clamp-3 whitespace-pre-wrap">{r.details}</p> : null}
                  </button>
                  {r.category === "reminder" && (
                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className={`inline-flex items-center gap-1 text-xs ${overdue ? "text-rose-600" : "text-slate-500"}`}>
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />{r.remindTime ?? "—"}{overdue ? ` · ${tx("समय नाघेको", "Overdue")}` : ""}
                      </span>
                      <button type="button" onClick={() => void toggle(r)} aria-pressed={isDone}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${isDone ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}>
                        {isDone ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <Circle className="h-4 w-4" aria-hidden="true" />}
                        {isDone ? tx("सकियो", "Done") : tx("बाँकी", "Pending")}
                      </button>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {modal && (
        <RecordModal
          open
          startInEdit={modal.mode !== "view"}
          title={modal.mode === "new" ? tx("नयाँ नोट", "New note") : modal.draft.title || catLabel(modal.draft.category)}
          onClose={() => setModal(null)}
          viewContent={
            modal.mode === "view" && modal.row ? (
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
          editContent={<NoteForm d={modal.draft} set={(nd) => setModal({ ...modal, draft: nd })} errors={errs} />}
          canEdit={modal.mode === "view"}
          onSave={save}
          onCancel={() => setModal(null)}
        />
      )}
      {busy && <div className="fixed bottom-20 right-4 z-50 rounded-lg bg-slate-900 px-4 py-2 text-sm text-white md:bottom-6">{tx("सेभ हुँदैछ…", "Saving…")}</div>}
    </section>
  );
}
