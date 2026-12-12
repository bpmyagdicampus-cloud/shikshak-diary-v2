import { useState } from "react";
import { Printer, FileSpreadsheet, FileText } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { UnitRow } from "../../hooks/usePlanning";
import type { CalItem } from "../../hooks/useAcademicCalendar";

/**
 * वार्षिक शिक्षण योजना (पुरानो भिडियो अनुसार):
 * - स्क्रिनमा हेर्न र print/PDF मा एउटै रूप (print-sheet class: print मा मात्र यो छाप्छ)।
 * - तालिका: S.N., Unit, Main topics, LH, Duration, Methods & materials, Assessment।
 * - तल हस्ताक्षर: Subject Teacher, Head of Department, Campus Chief (नामसहित)।
 */

export interface AnnualPlanProps {
  campusName: string;
  campusAddress: string;
  title: string;          // "BBS I · Financial Accounting (2083/84)"
  teacherName: string;
  totalLh: number;
  units: UnitRow[];
  calendar: CalItem[];
  calendarState: "idle" | "loading" | "none" | "ready";
  hodName: string;
  chiefName: string;
  datePref: "bs" | "ad";
  onExcel: (includeCalendar: boolean) => void;
  onWord: (includeCalendar: boolean) => void;
}

const TH = "border border-slate-400 bg-slate-100 px-2 py-1.5 text-left text-xs font-semibold text-slate-700";
const TD = "border border-slate-400 px-2 py-1.5 align-top text-sm leading-relaxed text-slate-900";

export default function AnnualPlanDocument(p: AnnualPlanProps) {
  const { tx } = useT();
  const [withCal, setWithCal] = useState(true);
  const planned = p.units.reduce((s, u) => s + u.plannedLh, 0);
  const totalRow = p.units.length;

  return (
    <div className="space-y-4">
      {/* नियन्त्रण पट्टी: print मा लुक्छ */}
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <label className="flex min-h-[40px] items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand" checked={withCal} onChange={(e) => setWithCal(e.target.checked)} />
          {tx("शैक्षिक क्यालेन्डर पनि छाप्नुहोस्", "Print annual calendar")}
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => p.onExcel(withCal)} className="btn-ghost"><FileSpreadsheet className="h-4 w-4" aria-hidden="true" />Excel</button>
          <button type="button" onClick={() => p.onWord(withCal)} className="btn-ghost"><FileText className="h-4 w-4" aria-hidden="true" />Word</button>
          <button type="button" onClick={() => window.print()} className="btn"><Printer className="h-4 w-4" aria-hidden="true" />{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
        </div>
      </div>

      <div className="print-sheet rounded-lg border border-slate-200 bg-white p-6 text-slate-900 print:border-0 print:p-0">
        {/* शीर्षक (campus header) */}
        <header className="mb-4 text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide">{p.campusName}</h1>
          {p.campusAddress && <p className="text-sm">{p.campusAddress}</p>}
          <h2 className="mt-3 text-base font-bold underline underline-offset-4">{tx("वार्षिक शिक्षण योजना", "Annual Teaching Plan")} — {p.title}</h2>
        </header>

        {/* विवरण पङ्क्ति */}
        <p className="mb-3 text-sm">
          <b>{tx("शिक्षक", "Teacher")}:</b> {p.teacherName || "—"} · <b>{tx("कुल LH", "Total LH")}:</b> <span className="num">{p.totalLh}</span> · <b>{tx("योजना LH", "Planned LH")}:</b> <span className="num">{planned}</span> · <b>{tx("एकाइ", "Units")}:</b> <span className="num">{totalRow}</span>
        </p>

        {/* मुख्य तालिका */}
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className={`${TH} w-10`}>S.N.</th>
              <th className={TH}>{tx("एकाइ", "Unit")}</th>
              <th className={TH}>{tx("मुख्य विषयवस्तु", "Main topics")}</th>
              <th className={`${TH} w-14 text-right`}>LH</th>
              <th className={TH}>{tx("अवधि", "Duration")}</th>
              <th className={TH}>{tx("शिक्षण विधि र सामग्री", "Methods & materials")}</th>
              <th className={TH}>{tx("मूल्याङ्कन", "Assessment")}</th>
            </tr>
          </thead>
          <tbody>
            {p.units.map((u, i) => (
              <tr key={u.id}>
                <td className={`${TD} num`}>{i + 1}</td>
                <td className={TD}>{u.title}</td>
                <td className={`${TD} whitespace-pre-wrap`}>{u.topics || "—"}</td>
                <td className={`${TD} num text-right`}>{u.plannedLh}</td>
                <td className={`${TD} num whitespace-nowrap`}>{u.startDate ? displayDate(u.startDate, p.datePref) : "—"}{u.endDate ? <><br />– {displayDate(u.endDate, p.datePref)}</> : null}</td>
                <td className={`${TD} whitespace-pre-wrap`}>{[u.methods, u.materials].filter(Boolean).join("\n") || "—"}</td>
                <td className={`${TD} whitespace-pre-wrap`}>{u.assessment || "—"}</td>
              </tr>
            ))}
            <tr>
              <td className={TD} colSpan={3}><b>{tx("जम्मा", "Total")}</b></td>
              <td className={`${TD} num text-right font-bold`}>{planned}</td>
              <td className={TD} colSpan={3} />
            </tr>
          </tbody>
        </table>

        {/* शैक्षिक क्यालेन्डर */}
        {withCal && p.calendarState === "ready" && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="mb-2 text-sm font-bold">{tx("शैक्षिक क्यालेन्डर", "Academic calendar")}</h3>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={TH}>{tx("क्रियाकलाप", "Activity")}</th>
                  <th className={TH}>{tx("टिप्पणी", "Note")}</th>
                  <th className={TH}>{tx("सुरु", "From")}</th>
                  <th className={TH}>{tx("अन्त्य", "To")}</th>
                </tr>
              </thead>
              <tbody>
                {p.calendar.map((c) => (
                  <tr key={c.id}>
                    <td className={TD}>{c.title}</td>
                    <td className={TD}>{c.notes || "—"}</td>
                    <td className={`${TD} num whitespace-nowrap`}>{displayDate(c.start_date, p.datePref)}</td>
                    <td className={`${TD} num whitespace-nowrap`}>{displayDate(c.end_date, p.datePref)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* हस्ताक्षर */}
        <footer className="mt-16 grid grid-cols-3 gap-6 break-inside-avoid">
          {[
            { role: tx("विषय शिक्षक", "Subject Teacher"), name: p.teacherName },
            { role: tx("विभागीय प्रमुख", "Head of Department"), name: p.hodName },
            { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: p.chiefName },
          ].map((s) => (
            <div key={s.role} className="text-center">
              <div className="mb-1 h-10 border-b border-slate-700" />
              <p className="text-sm font-semibold">{s.name || "\u00a0"}</p>
              <p className="text-xs">{s.role}</p>
            </div>
          ))}
        </footer>
        <p className="mt-6 text-right text-[10px] text-slate-500">{tx("शिक्षण योजना — Shikshak Diary", "Teaching Plan — Shikshak Diary")}</p>
      </div>
    </div>
  );
}
