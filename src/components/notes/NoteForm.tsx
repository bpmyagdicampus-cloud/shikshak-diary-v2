import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import { NOTE_CATEGORIES, type NoteCategory } from "../../lib/noteCategories";
import type { NoteDraft } from "../../hooks/useTeacherNotes";

/** नोट फारम: category ड्रपडाउन (बक्सभित्र), मिति, शीर्षक; बैठकमा ठूला agenda/discussion/decision खण्ड */

const INPUT = "field min-h-[44px] text-base md:min-h-[40px] md:text-sm";
const BIG = `${INPUT} min-h-40 leading-relaxed`;

interface Props {
  d: NoteDraft;
  set: (nd: NoteDraft) => void;
  errors: Record<string, string>;
}

export default function NoteForm({ d, set, errors }: Props) {
  const { tx, lang } = useT();
  const label = (k: NoteCategory) => {
    const c = NOTE_CATEGORIES.find((x) => x.key === k);
    return c ? (lang === "ne" ? c.ne : c.en) : k;
  };
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div><BsDateInput label={tx("मिति (BS) *", "Date (BS) *")} value={d.date} onChange={(iso) => set({ ...d, date: iso })} /><FieldError code={errors.date} /></div>
        <div className="min-w-0">
          <label htmlFor="note-category" className="mb-1.5 block text-sm font-medium text-slate-700">{tx("Category *", "Category *")}</label>
          <select id="note-category" className={INPUT} value={d.category} onChange={(e) => set({ ...d, category: e.target.value as NoteCategory })}>
            {NOTE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{label(c.key)}</option>)}
          </select>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="note-title">{tx("शीर्षक *", "Title *")}</label>
        <input id="note-title" className={INPUT} aria-invalid={!!errors.title} placeholder={tx("जस्तै: वार्षिक उत्सव तयारी बैठक", "e.g. Annual function planning meeting")} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
        <FieldError code={errors.title} />
      </div>

      {d.category === "meeting" ? (
        <div className="space-y-4">
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("एजेन्डा", "Agenda")}</label><textarea className={BIG} value={d.agenda} onChange={(e) => set({ ...d, agenda: e.target.value })} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("छलफल (Discussion)", "Discussion")}</label><textarea className={BIG} value={d.discussion} onChange={(e) => set({ ...d, discussion: e.target.value })} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("निर्णय (Decisions)", "Decisions")}</label><textarea className={BIG} value={d.decisions} onChange={(e) => set({ ...d, decisions: e.target.value })} /></div>
        </div>
      ) : d.category === "reminder" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="note-time">{tx("समय", "Time")}</label>
            <input id="note-time" type="time" className={INPUT} value={d.remindTime} onChange={(e) => set({ ...d, remindTime: e.target.value })} />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="note-status">{tx("स्थिति", "Status")}</label>
            <select id="note-status" className={INPUT} value={d.reminderStatus} onChange={(e) => set({ ...d, reminderStatus: e.target.value as "pending" | "done" })}>
              <option value="pending">{tx("बाँकी", "Pending")}</option>
              <option value="done">{tx("सकियो", "Done")}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("विवरण", "Details")}</label>
            <textarea className={BIG} value={d.details} onChange={(e) => set({ ...d, details: e.target.value })} />
          </div>
        </div>
      ) : (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("विवरण (Details)", "Details")}</label>
          <textarea className={BIG} value={d.details} onChange={(e) => set({ ...d, details: e.target.value })} />
        </div>
      )}
    </div>
  );
}
