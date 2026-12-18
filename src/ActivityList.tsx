import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import type { ActivityRow } from "../../hooks/useTeachingActivities";
import type { ActCategory } from "../../hooks/useActivityCategories";

/** सूची: desktop तालिका र mobile कार्ड; प्रत्येकमा प्रकार, मिति (BS), संख्या/घण्टा, र प्रमाण */

interface Props {
  rows: ActivityRow[];
  categories: ActCategory[];
  datePref: "bs" | "ad";
  actionsFor: (r: ActivityRow) => ItemAction[];
  onOpen: (r: ActivityRow) => void;
}

export default function ActivityList({ rows, categories, datePref, actionsFor, onOpen }: Props) {
  const { tx, pick } = useT();
  const catOf = (id: string) => categories.find((c) => c.id === id);
  const qty = (r: ActivityRow) => {
    const c = catOf(r.categoryId);
    const u = c?.unit === "hours" ? tx("घ.", "h") : tx("सं.", "no.");
    return `${r.quantity} ${u}`;
  };
  return (
    <>
      <div className="card hidden overflow-hidden p-0 md:block">
        <table className="tbl">
          <thead>
            <tr>
              <th className="whitespace-nowrap">{tx("मिति (BS)", "Date (BS)")}</th>
              <th>{tx("प्रकार", "Category")}</th>
              <th>{tx("शीर्षक", "Title")}</th>
              <th className="text-right whitespace-nowrap">{tx("संख्या / घण्टा", "Qty / hours")}</th>
              <th>{tx("प्रमाण", "Evidence")}</th>
              <th className="w-12 text-right"><span className="sr-only">{tx("कार्य", "Actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} onDoubleClick={() => onOpen(r)} className="cursor-pointer">
                <td className="whitespace-nowrap num">{displayDate(r.date, datePref)}</td>
                <td className="max-w-[12rem] truncate">{pick(catOf(r.categoryId)?.nameNe ?? "—", catOf(r.categoryId)?.nameEn ?? "—")}</td>
                <td className="max-w-xs truncate font-medium text-slate-900">{r.title || "—"}</td>
                <td className="text-right num">{qty(r)}</td>
                <td>{r.evidenceName ? <span className="badge badge-success">PDF</span> : <span className="helper">—</span>}</td>
                <td className="text-right"><div className="flex justify-end"><ItemMenu actions={actionsFor(r)} /></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-3 md:hidden">
        {rows.map((r) => (
          <li key={r.id} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <button type="button" onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left">
                <p className="helper num">{displayDate(r.date, datePref)}</p>
                <p className="card-title mt-0.5 truncate">{pick(catOf(r.categoryId)?.nameNe ?? "—", catOf(r.categoryId)?.nameEn ?? "—")}</p>
              </button>
              <div className="flex shrink-0 items-center gap-2">
                <span className="badge badge-neutral num">{qty(r)}</span>
                <ItemMenu actions={actionsFor(r)} />
              </div>
            </div>
            <p className="body-text mt-2 line-clamp-2">{r.title || "—"}</p>
            {r.evidenceName && <p className="helper mt-2">PDF · {r.evidenceName}</p>}
          </li>
        ))}
      </ul>
    </>
  );
}
