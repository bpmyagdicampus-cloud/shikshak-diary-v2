import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import ItemMenu, { type ItemAction } from "../ItemMenu";
import type { DiaryRow } from "./diaryRows";

interface Props {
  rows: DiaryRow[];
  datePref: "bs" | "ad";
  actionsFor: (r: DiaryRow) => ItemAction[];
  onDoubleClickRow: (r: DiaryRow) => void;
}

export default function DiaryTable({ rows, datePref, actionsFor, onDoubleClickRow }: Props) {
  const { tx } = useT();
  return (
    <div className="hidden overflow-hidden rounded-xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white shadow-sm md:block dark:border-slate-800 dark:border-t-indigo-500 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-100 bg-indigo-50/40 px-4 py-2 text-xs text-slate-600 dark:border-slate-800 dark:bg-indigo-950/30 dark:text-slate-300">
        <span className="font-semibold text-indigo-800 dark:text-indigo-200">
          {tx(`दैनिक डायरी सूची (${rows.length})`, `Daily Diary List (${rows.length})`)}
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {tx("सम्पादन गर्न कुनै पनि पङ्क्तिमा डबल क्लिक गर्नुहोस्", "Double-click any row to edit")}
        </span>
      </div>
      <div className="max-h-[68vh] overflow-auto">
        <table className="tbl">
          <thead className="sticky top-0 z-10">
            <tr>
              <th className="whitespace-nowrap">{tx("मिति (BS)", "Date (BS)")}</th>
              <th>{tx("कक्षा", "Class")}</th>
              <th>{tx("विषय", "Subject")}</th>
              <th>{tx("शीर्षक / गतिविधि", "Topic / Activity")}</th>
              <th className="text-right">LH</th>
              <th className="text-right whitespace-nowrap">{tx("उपस्थित / कुल", "Present / Total")}</th>
              <th className="w-12 text-right"><span className="sr-only">{tx("कार्य", "Actions")}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                onDoubleClick={() => onDoubleClickRow(r)}
                title={tx("सम्पादन गर्न डबल क्लिक गर्नुहोस्", "Double-click to edit")}
                className="cursor-pointer transition-colors hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20"
              >
                <td className="whitespace-nowrap font-medium num">{displayDate(r.entryDate, datePref)}</td>
                <td className="max-w-[9rem] truncate font-semibold text-slate-900 dark:text-slate-100">{r.className}</td>
                <td className="max-w-[10rem] truncate">{r.subjectName}</td>
                <td className="max-w-xs">
                  <div className="truncate font-medium text-slate-800 dark:text-slate-200">{r.topic || "—"}</div>
                  {r.entry.activities.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-1">
                      {r.entry.activities.slice(0, 4).map((a) => (
                        <span key={a} className="inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
                          {a}
                        </span>
                      ))}
                    </div>
                  )}
                </td>
                <td className="text-right font-semibold num">
                  {r.lh === 0 ? (
                    <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">0</span>
                  ) : (
                    r.lh
                  )}
                </td>
                <td className="text-right num whitespace-nowrap">{r.present} / {r.total}</td>
                <td className="text-right">
                  <div className="flex justify-end"><ItemMenu actions={actionsFor(r)} /></div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
