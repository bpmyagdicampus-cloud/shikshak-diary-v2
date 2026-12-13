import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import FieldHint from "../common/FieldHint";
import { NOTE_CATEGORIES, type NoteCategory } from "../../lib/noteCategories";
import type { NoteDraft } from "../../hooks/useTeacherNotes";

/** नोट/रिमाइन्डर फारम: category चिप छनोट, category अनुसार फिल्ड (बैठकमा agenda/discussion/decisions, रिमाइन्डरमा समय/स्थिति) */

const INPUT = "field min-h-[44px] text-base md:min-h-[40px] md:text-sm";
const AREA = `${INPUT} min-h-24 leading-relaxed`;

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
          <p className="mb-1.5 text-sm font-medium text-slate-700">{tx("Category *", "Category *")}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
            {NOTE_CATEGORIES.map((c) => {
              const on = d.category === c.key;
              return (
                <button key={c.key} type="button" role="radio" aria-checked={on} onClick={() => set({ ...d, category: c.key })}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-3 text-sm font-medium ring-1 ${on ? "bg-slate-900 text-white ring-slate-900" : `${c.chip} hover:opacity-90`}`}>
                  <span className={`h-2 w-2 rounded-full ${c.dot}`} aria-hidden="true" />{label(c.key)}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="note-title">{tx("शीर्षक *", "Title *")}</label>
        <input id="note-title" className={INPUT} aria-invalid={!!errors.title} placeholder={tx("जस्तै: वार्षिक उत्सव तयारी बैठक", "e.g. Annual function planning meeting")} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
        <FieldError code={errors.title} />
      </div>

      {d.category === "meeting" ? (
        <div className="grid grid-cols-1 gap-4">
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("एजेन्डा", "Agenda")}</label><textarea className={AREA} value={d.agenda} onChange={(e) => set({ ...d, agenda: e.target.value })} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("छलफल", "Discussion")}</label><textarea className={AREA} value={d.discussion} onChange={(e) => set({ ...d, discussion: e.target.value })} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("निर्णय", "Decisions")}</label><textarea className={AREA} value={d.decisions} onChange={(e) => set({ ...d, decisions: e.target.value })} /></div>
        </div>
      ) : d.category === "reminder" ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="note-time">{tx("समय", "Time")}</label>
            <input id="note-time" type="time" className={INPUT} value={d.remindTime} onChange={(e) => set({ ...d, remindTime: e.target.value })} />
          </div>
          <div>
            <p className="mb-1.5 text-sm font-medium text-slate-700">{tx("स्थिति", "Status")}</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={tx("स्थिति", "Status")}>
              {(["pending", "done"] as const).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={d.reminderStatus === s} onClick={() => set({ ...d, reminderStatus: s })}
                  className={`min-h-[44px] rounded-lg border text-sm font-medium md:min-h-[40px] ${d.reminderStatus === s ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                  {s === "pending" ? tx("बाँकी", "Pending") : tx("सकियो", "Done")}
                </button>
              ))}
            </div>
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("विवरण", "Details")}</label>
            <textarea className={AREA} value={d.details} onChange={(e) => set({ ...d, details: e.target.value })} />
          </div>
        </div>
      ) : (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("विवरण", "Details")}</label>
          <textarea className={AREA} value={d.details} onChange={(e) => set({ ...d, details: e.target.value })} />
          <FieldHint text={tx("नयाँ लाइनका लागि Enter थिच्नुहोस्।", "Press Enter for a new line.")} />
        </div>
      )}
    </div>
  );
}
