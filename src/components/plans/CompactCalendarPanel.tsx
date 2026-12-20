import { CalendarDays, Sparkles } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { CalItem } from "../../hooks/useAcademicCalendar";

interface Props {
  items: CalItem[];
  state: "idle" | "loading" | "none" | "ready";
  datePref: "bs" | "ad";
}

const TONE: Record<string, string> = {
  exam: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60",
  holiday: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
  vacation: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60",
  class_start: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800/60",
  event: "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-200 dark:border-violet-800/60",
};

/** प्लान भर्दा साइडमा देखिने सानो विभागीय शैक्षिक कार्यतालिका */
export default function CompactCalendarPanel({ items, state, datePref }: Props) {
  const { tx, pick } = useT();

  return (
    <aside className="flex max-h-[70vh] flex-col overflow-hidden rounded-xl border border-indigo-200/80 bg-indigo-50/40 dark:border-indigo-500/30 dark:bg-slate-900/90">
      <div className="flex items-center justify-between gap-2 border-b border-indigo-200/70 bg-indigo-100/70 px-3.5 py-2.5 dark:border-indigo-500/30 dark:bg-indigo-950/60">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-800 dark:text-indigo-200">
          <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
          {tx("विभागीय शैक्षिक क्यालेन्डर", "Dept. Academic Calendar")}
        </h3>
        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 num dark:bg-indigo-900 dark:text-indigo-200">
          {items.length}
        </span>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {state === "loading" && (
          <p className="text-xs text-slate-500 dark:text-slate-400">{tx("क्यालेन्डर लोड हुँदैछ…", "Loading calendar…")}</p>
        )}
        {state === "none" && (
          <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {tx("यो विभागको प्रकाशित शैक्षिक कार्यतालिका भेटिएन।", "No published academic calendar found for this department.")}
          </p>
        )}
        {state === "ready" && items.length === 0 && (
          <p className="rounded-lg border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {tx("कुनै गतिविधि दर्ता छैन।", "No calendar activities listed.")}
          </p>
        )}
        {state === "ready" &&
          items.map((c) => {
            const title = pick(c.title, c.title_en ?? null);
            const tone = TONE[c.item_type] ?? "bg-white text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700";
            const dateStr = c.is_tba
              ? c.tba_text || tx("पछि तोकिने", "TBA")
              : c.start_date
                ? `${displayDate(c.start_date, datePref)}${c.end_date && c.end_date !== c.start_date ? ` – ${displayDate(c.end_date, datePref)}` : ""}`
                : "—";
            return (
              <div key={c.id} className={`rounded-lg border p-2.5 text-xs shadow-2xs ${tone}`}>
                <div className="flex items-start justify-between gap-1.5">
                  <p className="font-semibold leading-snug">{title}</p>
                  {c.class_id && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-indigo-600/10 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200">
                      <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                      {tx("कक्षा", "Class")}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] font-medium opacity-85 num">{dateStr}</p>
                {c.notes && <p className="mt-0.5 text-[11px] opacity-75">{c.notes}</p>}
              </div>
            );
          })}
      </div>
    </aside>
  );
}
