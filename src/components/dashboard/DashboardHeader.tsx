import { BookOpen, StickyNote } from "lucide-react";
import { useT } from "../../lib/i18n";

interface Props {
  canDiary: boolean;
  canNotes?: boolean;
  onNotes?: () => void;
  onDiary: () => void;
}

/** गृहपृष्ठको quick-action पट्टी: MY DASHBOARD कै एकै लाइनमा चिटिक्क मिल्ने */
export default function DashboardHeader(p: Props) {
  const { tx } = useT();
  const btn =
    "inline-flex h-8 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-indigo-200/80 bg-white px-2 text-[11px] font-semibold text-slate-700 shadow-sm transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs dark:border-indigo-500/30 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-400/60 dark:hover:bg-slate-800";
  return (
    <div className="flex shrink-0 flex-nowrap items-center gap-1.5 sm:gap-2">
      {p.canNotes && (
        <button type="button" onClick={p.onNotes} className={btn}>
          <StickyNote className="h-3 w-3 shrink-0 text-brand sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span>{tx("नयाँ नोट", "New note")}</span>
        </button>
      )}
      {p.canDiary && (
        <button type="button" onClick={p.onDiary} className="btn min-h-[32px] h-8 shrink-0 whitespace-nowrap gap-1 px-2 text-[11px] sm:min-h-[36px] sm:h-9 sm:gap-1.5 sm:px-3 sm:text-xs">
          <BookOpen className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
          <span>{tx("नयाँ डायरी", "New diary")}</span>
        </button>
      )}
    </div>
  );
}
