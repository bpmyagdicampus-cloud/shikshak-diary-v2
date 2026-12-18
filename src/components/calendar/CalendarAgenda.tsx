import { useT } from "../../lib/i18n";
import { adIsoToBs } from "../../lib/dates";
import { tithiName } from "../../lib/tithi";
import { weekdayOf, type CalEvent } from "../../lib/calendarDays";
import { WEEK, type Tone } from "./calendarTones";

/** Mobile Agenda: केवल कार्यक्रम/बिदा भएका दिन, क्रमानुसार (UI_RULES §४) */

interface AgendaCell { iso: string; primary: number; secondary: number; tone: Tone; events: CalEvent[]; weekly: boolean }

interface Props {
  cells: AgendaCell[];
  system: "bs" | "ad";
  onOpen: (iso: string) => void;
  monthIsos: string[];
}

const BADGE: Record<Tone, string> = {
  holiday: "bg-rose-100 text-rose-700 ring-rose-200",
  exam: "bg-amber-100 text-amber-800 ring-amber-200",
  dept: "bg-violet-100 text-violet-700 ring-violet-200",
  event: "bg-indigo-100 text-indigo-700 ring-indigo-200",
  weekly: "bg-rose-50 text-rose-500 ring-rose-100",
  class: "bg-emerald-50 text-emerald-700 ring-emerald-200",
};

export default function CalendarAgenda({ cells, system, onOpen }: Props) {
  const { tx, lang } = useT();

  if (cells.length === 0) {
    return (
      <div className="card py-10 text-center">
        <p className="card-title">{tx("यस महिनामा कार्यक्रम छैन", "No events this month")}</p>
        <p className="helper mt-1">{tx("अर्को महिना हेर्नुहोस्।", "Check the next month.")}</p>
      </div>
    );
  }

  const typeLabel = (t: Tone) =>
    ({
      holiday: tx("बिदा", "Holiday"),
      exam: tx("परीक्षा", "Exam"),
      dept: tx("विभागीय", "Department"),
      event: tx("कार्यक्रम", "Event"),
      weekly: tx("साप्ताहिक बिदा", "Weekly off"),
      class: tx("कक्षा", "Class"),
    })[t];

  return (
    <ul className="card divide-y divide-slate-100 p-0">
      {cells.map((c) => {
        const bs = adIsoToBs(c.iso).split("-").map(Number);
        const w = WEEK[weekdayOf(c.iso)];
        return (
          <li key={c.iso}>
            <button type="button" onClick={() => onOpen(c.iso)} className="flex w-full min-h-[64px] items-start gap-4 px-4 py-3 text-left transition-colors hover:bg-slate-50">
              <div className="flex w-14 shrink-0 flex-col items-center">
                <span className="text-xl font-semibold leading-none text-slate-900 num">{system === "bs" ? bs[2] : c.primary}</span>
                <span className="mt-1 text-[11px] leading-none text-slate-500">{lang === "ne" ? w.ne : w.en}</span>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="helper num">{system === "bs" ? `${c.secondary}` : `${bs[2]}`} · {tithiName(c.iso, lang)}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`badge ring-1 ${BADGE[c.tone]}`}>{typeLabel(c.tone)}</span>
                </div>
                {c.events.map((e) => (
                  <p key={e.id} className="body-text truncate font-medium text-slate-900">{e.title}</p>
                ))}
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
