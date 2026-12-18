import type { ReactNode } from "react";
import { useT } from "../../lib/i18n";

/** कार्यतालिका सारांश: खुद पढाउने दिन, कार्यदिन, LH, परीक्षा, बिदा */

export interface SummaryItem { title: string; startLabel: string; endLabel: string }

interface Props {
  yearName: string | null;
  netDays: number;
  workingDays: number;
  plannedLh: number;
  totalLh: number;
  exams: SummaryItem[];
  vacations: SummaryItem[];
}

function Card({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="card">
      <p className="helper">{label}</p>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}

export default function PlanSummaryCards(p: Props) {
  const { tx } = useT();
  if (!p.yearName) {
    return <div className="card text-sm text-amber-700">{tx("सक्रिय शैक्षिक वर्ष छैन।", "No active academic year.")}</div>;
  }
  const list = (items: SummaryItem[]) =>
    items.length === 0 ? (
      <p className="body-text">{tx("कुनै छैन", "None")}</p>
    ) : (
      <ul className="space-y-1">
        {items.map((e, i) => (
          <li key={i} className="body-text num">
            <span className="font-medium text-slate-900">{e.title}</span>
            <span className="helper"> · {e.startLabel}{e.endLabel !== e.startLabel ? ` – ${e.endLabel}` : ""}</span>
          </li>
        ))}
      </ul>
    );

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <Card label={tx("खुद पढाउने दिन", "Net teaching days")}>
        <p className="text-2xl font-semibold text-slate-900 num">{p.netDays} <span className="text-sm font-normal text-slate-500">{tx("दिन", "days")}</span></p>
        <p className="helper mt-1 num">{tx("योजना LH", "Planned LH")}: {p.plannedLh} / {p.totalLh}</p>
      </Card>
      <Card label={tx("कुल कार्यदिन", "Total working days")}>
        <p className="text-2xl font-semibold text-slate-900 num">{p.workingDays} <span className="text-sm font-normal text-slate-500">{tx("दिन", "days")}</span></p>
        <p className="helper mt-1">{tx("साप्ताहिक बिदा बाहेक", "Excluding weekly off")}</p>
      </Card>
      <Card label={tx("त्रैमासिक परीक्षा", "Term exams")}>{list(p.exams)}</Card>
      <Card label={tx("बिदा", "Vacations")}>{list(p.vacations)}</Card>
    </div>
  );
}
