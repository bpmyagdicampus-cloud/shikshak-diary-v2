import { BookOpen, ClipboardList, Users, StickyNote } from "lucide-react";
import { useT } from "../../lib/i18n";

interface Props {
  name?: string;
  greeting?: string;
  dateBs?: string;
  dateAd?: string;
  campusName?: string;
  canDiary: boolean;
  canPlans: boolean;
  canStudents: boolean;
  canNotes?: boolean;
  onNotes?: () => void;
  onDiary: () => void;
  onPlans: () => void;
  onStudents: () => void;
}

/** गृहपृष्ठको quick-action पट्टी: दोहोरिएको नाम/अभिवादन/मिति हटाइयो */
export default function DashboardHeader(p: Props) {
  const { tx } = useT();
  const btn = "inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-indigo-200/80 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring/30 dark:border-indigo-500/30 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-indigo-400/60 dark:hover:bg-slate-800";
  return (
    <header className="flex flex-wrap items-center justify-end gap-2">
      {p.canNotes && (
        <button type="button" onClick={p.onNotes} className={btn}>
          <StickyNote className="h-4 w-4 text-brand" aria-hidden="true" />
          {tx("नयाँ नोट", "New note")}
        </button>
      )}
      {p.canDiary && (
        <button type="button" onClick={p.onDiary} className="btn min-h-[40px]">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          {tx("नयाँ डायरी", "New diary")}
        </button>
      )}
      {p.canPlans && (
        <button type="button" onClick={p.onPlans} className={btn}>
          <ClipboardList className="h-4 w-4 text-brand" aria-hidden="true" />
          {tx("नयाँ योजना", "New plan")}
        </button>
      )}
      {p.canStudents && (
        <button type="button" onClick={p.onStudents} className={btn}>
          <Users className="h-4 w-4 text-brand" aria-hidden="true" />
          {tx("विद्यार्थी", "Students")}
        </button>
      )}
    </header>
  );
}
