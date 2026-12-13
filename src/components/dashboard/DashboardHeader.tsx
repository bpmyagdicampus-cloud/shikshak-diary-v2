import { BookOpen, ClipboardList, Users, StickyNote } from "lucide-react";
import { useT } from "../../lib/i18n";

interface Props {
  name: string;
  greeting: string;
  dateBs: string;
  dateAd: string;
  campusName: string;
  canDiary: boolean;
  canPlans: boolean;
  canStudents: boolean;
  canNotes?: boolean;
  onNotes?: () => void;
  onDiary: () => void;
  onPlans: () => void;
  onStudents: () => void;
}

/** गृहपृष्ठको शीर्षक: अभिवादन, आजको मिति (BS/AD), र quick-action बटन */
export default function DashboardHeader(p: Props) {
  const { tx } = useT();
  const btn = "inline-flex min-h-[44px] md:min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring/30";
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 space-y-1">
        <p className="helper">{p.campusName}</p>
        <h1 className="page-title">{p.greeting}, {p.name}</h1>
        <p className="body-text flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500 num">
          <span>{tx("वि.सं.", "BS")} {p.dateBs}</span>
          <span aria-hidden="true">·</span>
          <span>{tx("ई.सं.", "AD")} {p.dateAd}</span>
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {p.canNotes && (
          <button type="button" onClick={p.onNotes} className={btn}>
            <StickyNote className="h-4 w-4 text-brand" aria-hidden="true" />
            {tx("नयाँ नोट", "New note")}
          </button>
        )}
        {p.canDiary && (
          <button type="button" onClick={p.onDiary} className="btn">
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
      </div>
    </header>
  );
}
