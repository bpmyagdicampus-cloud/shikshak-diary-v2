import { BookOpen } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { RecentDiaryItem } from "../../hooks/useDashboardData";

interface Props {
  items: RecentDiaryItem[];
  loading: boolean;
  datePref: "bs" | "ad";
  onAdd: () => void;
  onOpen: () => void;
}

/** हालैका डायरी: desktop मा तालिका, मोबाइलमा कार्ड */
export default function RecentDiary({ items, loading, datePref, onAdd, onOpen }: Props) {
  const { tx } = useT();

  if (loading && items.length === 0) {
    return (
      <div className="card space-y-3">
        {[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand"><BookOpen className="h-6 w-6" aria-hidden="true" /></span>
        <p className="card-title">{tx("अहिलेसम्म कुनै डायरी छैन", "No diary entries yet")}</p>
        <p className="helper max-w-xs">{tx("आजको पढाइको पहिलो प्रविष्टि थप्नुहोस्।", "Add your first entry for today's teaching.")}</p>
        <button type="button" onClick={onAdd} className="btn mt-1">{tx("नयाँ डायरी", "New diary")}</button>
      </div>
    );
  }

  return (
    <>
      {/* Desktop: तालिका */}
      <div className="card hidden overflow-hidden p-0 md:block">
        <table className="tbl">
          <thead>
            <tr>
              <th>{tx("मिति", "Date")}</th>
              <th>{tx("कक्षा / विषय", "Class / Subject")}</th>
              <th>{tx("शीर्षक", "Topic")}</th>
              <th className="text-right">LH</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id} onDoubleClick={onOpen} className="cursor-pointer">
                <td className="whitespace-nowrap num">{displayDate(r.date, datePref)}</td>
                <td><span className="block truncate font-medium text-slate-900">{r.className}</span><span className="helper">{r.subjectName}</span></td>
                <td className="max-w-xs truncate">{r.topic || "—"}</td>
                <td className="text-right num">{r.lh}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile: कार्ड */}
      <div className="space-y-3 md:hidden">
        {items.map((r) => (
          <button key={r.id} type="button" onClick={onOpen} className="card block w-full text-left">
            <div className="flex items-start justify-between gap-3">
              <p className="card-title truncate">{r.className} · {r.subjectName}</p>
              <span className="badge badge-neutral num shrink-0">LH {r.lh}</span>
            </div>
            <p className="body-text mt-1 truncate">{r.topic || "—"}</p>
            <p className="helper mt-2 num">{displayDate(r.date, datePref)}</p>
          </button>
        ))}
      </div>
    </>
  );
}
