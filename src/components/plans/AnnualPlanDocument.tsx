import { useState } from "react";
import { Printer, FileSpreadsheet, FileText, Send, CheckCircle2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { UnitRow } from "../../hooks/usePlanning";
import type { CalItem } from "../../hooks/useAcademicCalendar";

/**
 * वार्षिक शिक्षण योजना (View / Print / Word / Excel — केवल View गरेपछि मात्र निर्यात अप्सन)
 */
export interface AnnualPlanProps {
  campusName: string;
  campusAddress: string;
  title: string;
  departmentName?: string;
  programName?: string;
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
  onSubmitAll?: () => void;
  submitting?: boolean;
}

const TH = "border border-slate-400 bg-slate-100 px-2 py-1.5 text-left text-xs font-semibold text-slate-700";
const TD = "border border-slate-400 px-2 py-1.5 align-top text-sm leading-relaxed text-slate-900";

export default function AnnualPlanDocument(p: AnnualPlanProps) {
  const { tx, pick } = useT();
  const [withCal, setWithCal] = useState(true);
  const planned = p.units.reduce((s, u) => s + u.plannedLh, 0);
  const totalRow = p.units.length;
  const draftCount = p.units.filter((u) => u.status === "draft").length;
  const allApproved = p.units.length > 0 && p.units.every((u) => u.status === "approved");

  return (
    <div className="space-y-4">
      {/* नियन्त्रण पट्टी: print मा लुक्छ — Print / Word / Excel केवल View भित्र मात्र */}
      <div data-print-hide className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700 dark:bg-slate-800/60 print:hidden">
        <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            checked={withCal}
            onChange={(e) => setWithCal(e.target.checked)}
          />
          {tx("प्रिन्टमा विभागीय क्यालेन्डरका कक्षासम्बन्धी गतिविधि पनि देखाउनुहोस्", "Include department calendar activities for this class")}
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {p.onSubmitAll && draftCount > 0 && (
            <button
              type="button"
              disabled={p.submitting}
              onClick={p.onSubmitAll}
              className="btn-ghost inline-flex items-center gap-1.5 border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {tx(`स्वीकृतिका लागि पेस (${draftCount})`, `Submit for approval (${draftCount})`)}
            </button>
          )}
          {allApproved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              {tx("स्वीकृत", "Approved")}
            </span>
          )}
          <button type="button" onClick={() => p.onExcel(withCal)} className="btn-ghost inline-flex items-center gap-1.5">
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            Excel
          </button>
          <button type="button" onClick={() => p.onWord(withCal)} className="btn-ghost inline-flex items-center gap-1.5">
            <FileText className="h-4 w-4 text-blue-600" aria-hidden="true" />
            MS Word
          </button>
          <button type="button" onClick={() => window.print()} className="btn inline-flex items-center gap-1.5">
            <Printer className="h-4 w-4" aria-hidden="true" />
            {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      <div className="print-sheet rounded-lg border border-slate-200 bg-white p-6 text-slate-900 print:border-0 print:p-0">
        {/* शीर्षक (भाषा चयनअनुसार क्याम्पसको नाम र ठेगाना) */}
        <header className="mb-4 text-center">
          <h1 className="text-lg font-bold uppercase tracking-wide">{p.campusName}</h1>
          {p.campusAddress && <p className="text-sm text-slate-700">{p.campusAddress}</p>}
          {(p.departmentName || p.programName) && (
            <p className="mt-0.5 text-xs font-medium text-slate-600">
              {[p.departmentName, p.programName].filter(Boolean).join(" · ")}
            </p>
          )}
          <h2 className="mt-3 text-base font-bold underline underline-offset-4">
            {tx("वार्षिक शिक्षण योजना", "Annual Teaching Plan")} — {p.title}
          </h2>
        </header>

        {/* विवरण पङ्क्ति */}
        <p className="mb-3 text-sm">
          <b>{tx("शिक्षक", "Teacher")}:</b> {p.teacherName || "—"} · <b>{tx("कुल LH", "Total LH")}:</b> <span className="num">{p.totalLh}</span> · <b>{tx("योजना LH", "Planned LH")}:</b> <span className="num">{planned}</span> · <b>{tx("एकाइ", "Units")}:</b> <span className="num">{totalRow}</span>
        </p>

        {/* मुख्य तालिका */}
        <div className="overflow-x-auto">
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
                  <td className={`${TD} num whitespace-nowrap`}>
                    {u.startDate ? displayDate(u.startDate, p.datePref) : "—"}
                    {u.endDate ? (
                      <>
                        <br />– {displayDate(u.endDate, p.datePref)}
                      </>
                    ) : null}
                  </td>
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
        </div>

        {/* विभागीय शैक्षिक क्यालेन्डर (त्यही कक्षासम्बन्धी गतिविधि सहित) */}
        {withCal && p.calendarState === "ready" && p.calendar.length > 0 && (
          <section className="mt-6 break-inside-avoid">
            <h3 className="mb-2 text-sm font-bold">{tx("विभागीय शैक्षिक क्यालेन्डर (कक्षासम्बन्धी गतिविधि)", "Department Academic Calendar (Class Activities)")}</h3>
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
                    <td className={TD}>{pick(c.title, c.title_en ?? null)}</td>
                    <td className={TD}>{c.notes || "—"}</td>
                    <td className={`${TD} num whitespace-nowrap`}>
                      {c.is_tba ? c.tba_text || tx("पछि तोकिने", "TBA") : c.start_date ? displayDate(c.start_date, p.datePref) : "—"}
                    </td>
                    <td className={`${TD} num whitespace-nowrap`}>
                      {c.is_tba ? "—" : c.end_date ? displayDate(c.end_date, p.datePref) : "—"}
                    </td>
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
