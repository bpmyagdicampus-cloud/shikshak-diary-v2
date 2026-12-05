import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import type { DiaryRow } from "./diaryRows";

/** Desktop तालिका: sticky header, row hover, संख्या tabular-nums */

interface Props {
  rows: DiaryRow[];
  datePref: "bs" | "ad";
  actionsFor: (r: DiaryRow) => ItemAction[];
  onOpen: (r: DiaryRow) => void;
}

export default function DiaryTable({ rows, datePref, actionsFor, onOpen }: Props) {
  const { tx } = useT();
  return (
    <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block">
      <table className="tbl">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="whitespace-nowrap">{tx("मिति (BS)", "Date (BS)")}</th>
            <th>{tx("कक्षा", "Class")}</th>
            <th>{tx("विषय", "Subject")}</th>
            <th>{tx("शीर्षक", "Topic")}</th>
            <th className="text-right">LH</th>
            <th className="text-right whitespace-nowrap">{tx("उपस्थित / कुल", "Present / Total")}</th>
            <th className="w-12 text-right"><span className="sr-only">{tx("कार्य", "Actions")}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onDoubleClick={() => onOpen(r)} className="cursor-pointer">
              <td className="whitespace-nowrap num">{displayDate(r.entryDate, datePref)}</td>
              <td className="max-w-[10rem] truncate font-medium text-slate-900">{r.className}</td>
              <td className="max-w-[10rem] truncate">{r.subjectName}</td>
              <td className="max-w-xs truncate">{r.topic || "—"}</td>
              <td className="text-right num">{r.lh}</td>
              <td className="text-right num whitespace-nowrap">{r.present} / {r.total}</td>
              <td className="text-right">
                <div className="flex justify-end"><ItemMenu actions={actionsFor(r)} /></div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
