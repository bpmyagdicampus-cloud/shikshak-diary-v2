import { ClipboardList } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { UpcomingPlanItem } from "../../hooks/useDashboardData";

interface Props {
  items: UpcomingPlanItem[];
  loading: boolean;
  datePref: "bs" | "ad";
  onAdd: () => void;
  onOpen: () => void;
}

const BADGE: Record<UpcomingPlanItem["status"], string> = {
  draft: "badge-neutral",
  submitted: "badge-warning",
  approved: "badge-success",
};

/** आगामी दैनिक पाठ योजना */
export default function UpcomingPlans({ items, loading, datePref, onAdd, onOpen }: Props) {
  const { tx } = useT();

  const statusText = (s: UpcomingPlanItem["status"]) =>
    ({ draft: tx("मस्यौदा", "Draft"), submitted: tx("स्वीकृति बाँकी", "Awaiting approval"), approved: tx("स्वीकृत", "Approved") })[s];

  if (loading && items.length === 0) {
    return <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12 w-full" />)}</div>;
  }

  if (items.length === 0) {
    return (
      <div className="card flex flex-col items-center gap-3 py-10 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand"><ClipboardList className="h-6 w-6" aria-hidden="true" /></span>
        <p className="card-title">{tx("आगामी पाठ योजना छैन", "No upcoming lesson plans")}</p>
        <p className="helper max-w-xs">{tx("अर्को पाठको योजना बनाउनुहोस्।", "Create the next lesson plan.")}</p>
        <button type="button" onClick={onAdd} className="btn mt-1">{tx("नयाँ योजना", "New plan")}</button>
      </div>
    );
  }

  return (
    <ul className="card divide-y divide-slate-100 p-0">
      {items.map((p) => (
        <li key={p.id}>
          <button type="button" onClick={onOpen} className="flex w-full min-h-[56px] items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50">
            <div className="min-w-0">
              <p className="card-title truncate">{p.title}</p>
              <p className="helper num">{displayDate(p.date, datePref)} · LH {p.lh}</p>
            </div>
            <span className={`badge shrink-0 ${BADGE[p.status]}`}>{statusText(p.status)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
