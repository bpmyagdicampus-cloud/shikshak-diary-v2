import { BookOpen, StickyNote } from "lucide-react";
import { useT } from "../../lib/i18n";

interface Props {
  canDiary: boolean;
  canNotes?: boolean;
  onNotes?: () => void;
  onDiary: () => void;
}

/** गृहपृष्ठको quick-action पट्टी: केवल नयाँ नोट र नयाँ डायरी */
export default function DashboardHeader(p: Props) {
  const { tx } = useT();
  const btn =
    "inline-flex h-9 items-center gap-1.5 rounded-lg border border-indigo-200/80 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring/30 dark:border-indigo-500/30 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-400/60 dark:hover:bg-slate-800";
  return (
    <div className="flex flex-wrap items-center gap-2">
      {p.canNotes && (
        <button type="button" onClick={p.onNotes} className={btn}>
          <StickyNote className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          {tx("नयाँ नोट", "New note")}
        </button>
      )}
      {p.canDiary && (
        <button type="button" onClick={p.onDiary} className="btn min-h-[36px] h-9 px-3 text-xs">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("नयाँ डायरी", "New diary")}
        </button>
      )}
    </div>
  );
}
