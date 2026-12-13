import { Clock, CheckCircle2, Circle } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { catInfo, NOTE_CATEGORIES } from "../../lib/noteCategories";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import type { NoteRow } from "../../hooks/useTeacherNotes";

/** नोटको लिस्ट: desktop मा पूरा चौडाइको तालिका (डबल क्लिक = view, ⋮ = view/edit/delete); mobile मा कार्ड */

interface Props {
  rows: NoteRow[];
  datePref: "bs" | "ad";
  actionsFor: (r: NoteRow) => ItemAction[];
  onOpen: (r: NoteRow) => void;
  onToggle: (r: NoteRow) => void;
}

export default function NotesList({ rows, datePref, actionsFor, onOpen, onToggle }: Props) {
  const { tx, lang } = useT();
  const catLabel = (k: NoteRow["category"]) => { const c = NOTE_CATEGORIES.find((x) => x.key === k); return c ? (lang === "ne" ? c.ne : c.en) : k; };
  const today = todayIso();
  const preview = (r: NoteRow) => (r.category === "meeting" ? [r.agenda, r.decisions].filter(Boolean).join(" · ") : r.details);

  return (
    <>
      {/* Desktop: पूरा चौडाइको तालिका — overflow-hidden छैन, ताकि ⋮ मेनु पूरै देखियोस् */}
      <div className="hidden w-full rounded-xl border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-36" /><col className="w-44" /><col /><col className="w-44" /><col className="w-28" /><col className="w-14" />
          </colgroup>
          <thead className="border-b border-slate-200 bg-slate-50">
            <tr className="text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-3">{tx("मिति (BS)", "Date (BS)")}</th>
              <th className="px-4 py-3">{tx("Category", "Category")}</th>
              <th className="px-4 py-3">{tx("शीर्षक / विवरण", "Title / details")}</th>
              <th className="px-4 py-3">{tx("समय / स्थिति", "Time / status")}</th>
              <th className="px-4 py-3"></th>
              <th className="px-2 py-3"><span className="sr-only">{tx("कार्य", "Actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const c = catInfo(r.category);
              const done = r.reminderStatus === "done";
              const overdue = r.category === "reminder" && !done && r.date < today;
              return (
                <tr key={r.id} onDoubleClick={() => onOpen(r)} className={`cursor-pointer border-b border-slate-100 last:border-0 hover:bg-slate-50 ${done ? "opacity-60" : ""} ${overdue ? "bg-rose-50/60" : ""}`}>
                  <td className="whitespace-nowrap px-4 py-3 num">{displayDate(r.date, datePref)}</td>
                  <td className="px-4 py-3"><span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${c.chip}`}><span className={`h-2 w-2 rounded-full ${c.dot}`} />{catLabel(r.category)}</span></td>
                  <td className="px-4 py-3">
                    <p className={`truncate font-medium text-slate-900 ${done ? "line-through" : ""}`}>{r.title}</p>
                    {preview(r) && <p className="truncate text-xs text-slate-500">{preview(r)}</p>}
                  </td>
                  <td className="px-4 py-3">
                    {r.category === "reminder" ? (
                      <span className={`inline-flex items-center gap-1 text-xs ${overdue ? "text-rose-600" : "text-slate-600"}`}><Clock className="h-3.5 w-3.5" aria-hidden="true" />{r.remindTime ?? "—"}</span>
                    ) : <span className="text-xs text-slate-400">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {r.category === "reminder" && (
                      <button type="button" onClick={() => onToggle(r)} aria-pressed={done} className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-xs font-medium ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800 hover:bg-amber-100"}`}>
                        {done ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Circle className="h-3.5 w-3.5" aria-hidden="true" />}
                        {done ? tx("सकियो", "Done") : tx("बाँकी", "Pending")}
                      </button>
                    )}
                  </td>
                  <td className="px-2 py-3 text-right"><div className="flex justify-end"><ItemMenu actions={actionsFor(r)} /></div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile: कार्ड */}
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => {
          const c = catInfo(r.category);
          const done = r.reminderStatus === "done";
          return (
            <li key={r.id} className={`relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 pl-5 shadow-sm ${done ? "opacity-60" : ""}`}>
              <span className={`absolute inset-y-0 left-0 w-1 ${c.dot}`} aria-hidden="true" />
              <div className="flex items-start justify-between gap-2">
                <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${c.chip}`}>{catLabel(r.category)}</span>
                <div className="flex items-center gap-1"><span className="helper num">{displayDate(r.date, datePref)}</span><ItemMenu actions={actionsFor(r)} /></div>
              </div>
              <button type="button" onClick={() => onOpen(r)} className="mt-2 block w-full text-left">
                <p className={`card-title ${done ? "line-through" : ""}`}>{r.title}</p>
                {preview(r) && <p className="body-text mt-1 line-clamp-2">{preview(r)}</p>}
              </button>
              {r.category === "reminder" && (
                <div className="mt-3 flex items-center justify-between">
                  <span className="helper num">{r.remindTime ?? "—"}</span>
                  <button type="button" onClick={() => onToggle(r)} aria-pressed={done} className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
                    {done ? tx("सकियो", "Done") : tx("बाँकी", "Pending")}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
