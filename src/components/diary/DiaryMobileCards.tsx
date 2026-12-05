import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import type { DiaryRow } from "./diaryRows";

/** Mobile कार्ड: BS मिति र LH माथि, कक्षा/विषय बीचमा, शीर्षक तलमा, र ⋮ action */

interface Props {
  rows: DiaryRow[];
  datePref: "bs" | "ad";
  actionsFor: (r: DiaryRow) => ItemAction[];
  onOpen: (r: DiaryRow) => void;
}

export default function DiaryMobileCards({ rows, datePref, actionsFor, onOpen }: Props) {
  const { tx } = useT();
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <button type="button" onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left">
              <p className="helper num">{displayDate(r.entryDate, datePref)}</p>
              <p className="card-title mt-0.5 truncate">{r.className} · {r.subjectName}</p>
            </button>
            <div className="flex shrink-0 items-center gap-2">
              <span className="badge badge-neutral num" aria-label={tx("LH", "LH")}>LH {r.lh}</span>
              <ItemMenu actions={actionsFor(r)} />
            </div>
          </div>
          <p className="body-text mt-2 line-clamp-2">{r.topic || "—"}</p>
          <p className="helper mt-2 num">{tx("उपस्थित / कुल", "Present / Total")}: {r.present} / {r.total}</p>
        </li>
      ))}
    </ul>
  );
}
