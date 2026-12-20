import { useState } from "react";
import { Printer, FileSpreadsheet, FileText, Send, CheckCircle2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import type { UnitRow } from "../../hooks/usePlanning";
import type { CalItem } from "../../hooks/useAcademicCalendar";

/**
 * वार्षिक शिक्षण योजना (View / Print / Word / Excel — चिटिक्क सानो अक्षरको औपचारिक ढाँचा)
 */
export interface AnnualPlanProps {
  affiliated?: string;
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

const TH =
  "border border-slate-300 bg-slate-100/90 px-2 py-1.5 text-left text-[11px] font-semibold leading-tight text-slate-800 print:border-slate-400 print:bg-slate-100";
const TD =
  "border border-slate-300 px-2 py-1.5 align-top text-[11px] leading-snug text-slate-900 print:border-slate-400";

export default function AnnualPlanDocument(p: AnnualPlanProps) {
  const { tx, pick } = useT();
  const [withCal, setWithCal] = useState(true);
  const planned = p.units.reduce((s, u) => s + u.plannedLh, 0);
  const draftCount = p.units.filter((u) => u.status === "draft").length;
  const allApproved = p.units.length > 0 && p.units.every((u) => u.status === "approved");

  return (
    <div className="space-y-3">
      {/* नियन्त्रण पट्टी: print मा लुक्छ — Print / Word / Excel केवल View भित्र मात्र */}
      <div
        data-print-hide
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/60 print:hidden"
      >
        <label className="flex min-h-[32px] cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
          <input
            type="checkbox"
            className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            checked={withCal}
            onChange={(e) => setWithCal(e.target.checked)}
          />
          {tx("प्रिन्टमा विभागीय क्यालेन्डरका गतिविधि पनि देखाउनुहोस्", "Include department calendar activities")}
        </label>

        <div className="flex flex-wrap items-center gap-1.5">
          {p.onSubmitAll && draftCount > 0 && (
            <button
              type="button"
              disabled={p.submitting}
              onClick={p.onSubmitAll}
              className="btn-ghost inline-flex h-8 items-center gap-1.5 border border-emerald-300 bg-emerald-50 px-2.5 text-xs text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              {tx(`पेस (${draftCount})`, `Submit (${draftCount})`)}
            </button>
          )}
          {allApproved && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {tx("स्वीकृत", "Approved")}
            </span>
          )}
          <button
            type="button"
            onClick={() => p.onExcel(withCal)}
            className="btn-ghost inline-flex h-8 items-center gap-1.5 px-2.5 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => p.onWord(withCal)}
            className="btn-ghost inline-flex h-8 items-center gap-1.5 px-2.5 text-xs"
          >
            <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            MS Word
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn inline-flex h-8 items-center gap-1.5 px-3 text-xs"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {/* औपचारिक प्रिन्ट र भ्यू पाना — चिटिक्क सानो अक्षरमा मिलेर आउने ढाँचा */}
      <div className="print-sheet rounded-lg border border-slate-200 bg-white px-5 py-4 text-slate-900 print:border-0 print:p-0">
        <header className="text-center">
          {p.affiliated && (
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
              {p.affiliated}
            </p>
          )}
          <h1 className="mt-0.5 text-base font-extrabold uppercase tracking-wide text-slate-900 sm:text-lg print:text-base">
            {p.campusName}
          </h1>
          {p.campusAddress && <p className="text-[11px] text-slate-600">{p.campusAddress}</p>}
          <div className="mt-2 inline-block rounded-full border border-slate-200 bg-slate-100/80 px-3.5 py-0.5 text-[11px] font-bold text-slate-800 print:border-slate-300 print:bg-slate-100">
            {tx("वार्षिक शिक्षण योजना", "Annual Teaching Plan")} — {p.title}
          </div>
          <div className="mt-3 border-b-2 border-slate-800" />
        </header>

        {/* विवरण पङ्क्ति */}
        <p className="mb-2 mt-2.5 text-[11px] text-slate-800">
          <span>{tx("शिक्षक", "Teacher")}: </span>
          <b className="font-semibold text-slate-950">{p.teacherName || "—"}</b>
          {p.departmentName && (
            <>
              {" · "}
              <span className="text-slate-600">{p.departmentName}</span>
            </>
          )}
          {" · "}
          <span>{tx("कुल LH", "Total LH")}: </span>
          <span className="num font-semibold">{p.totalLh}</span>
          {" · "}
          <span>{tx("योजना LH", "Planned LH")}: </span>
          <span className="num font-semibold">{planned}</span>
        </p>

        {/* मुख्य तालिका */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={`${TH} w-8 text-center`}>S.N.</th>
                <th className={`${TH} w-[18%]`}>{tx("एकाइ", "Unit")}</th>
                <th className={`${TH} w-[30%]`}>{tx("मुख्य विषयवस्तु", "Main topics")}</th>
                <th className={`${TH} w-9 text-right`}>LH</th>
                <th className={`${TH} w-[14%]`}>{tx("अवधि", "Duration")}</th>
                <th className={`${TH} w-[17%]`}>{tx("विधि र सामग्री", "Methods & materials")}</th>
                <th className={`${TH} w-[13%]`}>{tx("मूल्याङ्कन", "Assessment")}</th>
              </tr>
            </thead>
            <tbody>
              {p.units.map((u, i) => (
                <tr key={u.id} className="break-inside-avoid">
                  <td className={`${TD} num text-center text-slate-600`}>{i + 1}</td>
                  <td className={`${TD} font-medium text-slate-900`}>{u.title}</td>
                  <td className={`${TD} whitespace-pre-wrap`}>{u.topics || "—"}</td>
                  <td className={`${TD} num text-right font-medium`}>{u.plannedLh}</td>
                  <td className={`${TD} num whitespace-nowrap`}>
                    {u.startDate ? displayDate(u.startDate, p.datePref) : "—"}
                    {u.endDate ? (
                      <>
                        {" –"}
                        <br />
                        {displayDate(u.endDate, p.datePref)}
                      </>
                    ) : null}
                  </td>
                  <td className={`${TD} whitespace-pre-wrap`}>
                    {[u.methods, u.materials].filter(Boolean).join("\n") || "—"}
                  </td>
                  <td className={`${TD} whitespace-pre-wrap`}>{u.assessment || "—"}</td>
                </tr>
              ))}
              <tr>
                <td className={`${TD} bg-slate-50/80 font-bold`} colSpan={3}>
                  {tx("जम्मा", "Total")}
                </td>
                <td className={`${TD} num bg-slate-50/80 text-right font-bold`}>{planned}</td>
                <td className={`${TD} bg-slate-50/80`} colSpan={3} />
              </tr>
            </tbody>
          </table>
        </div>

        {/* विभागीय शैक्षिक क्यालेन्डर (त्यही कक्षासम्बन्धी गतिविधि सहित) */}
        {withCal && p.calendarState === "ready" && p.calendar.length > 0 && (
          <section className="mt-4 break-inside-avoid">
            <h3 className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-700">
              {tx("विभागीय शैक्षिक क्यालेन्डर (कक्षासम्बन्धी गतिविधि)", "Department Academic Calendar (Class Activities)")}
            </h3>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={TH}>{tx("क्रियाकलाप", "Activity")}</th>
                  <th className={TH}>{tx("टिप्पणी", "Note")}</th>
                  <th className={`${TH} w-28`}>{tx("सुरु", "From")}</th>
                  <th className={`${TH} w-28`}>{tx("अन्त्य", "To")}</th>
                </tr>
              </thead>
              <tbody>
                {p.calendar.map((c) => (
                  <tr key={c.id}>
                    <td className={`${TD} font-medium`}>{pick(c.title, c.title_en ?? null)}</td>
                    <td className={TD}>{c.notes || "—"}</td>
                    <td className={`${TD} num whitespace-nowrap`}>
                      {c.is_tba
                        ? c.tba_text || tx("पछि तोकिने", "TBA")
                        : c.start_date
                          ? displayDate(c.start_date, p.datePref)
                          : "—"}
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
        <footer className="mt-10 grid grid-cols-3 gap-6 break-inside-avoid">
          {[
            { role: tx("विषय शिक्षक", "Subject Teacher"), name: p.teacherName },
            { role: tx("विभागीय प्रमुख", "Head of Department"), name: p.hodName },
            { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: p.chiefName },
          ].map((s) => (
            <div key={s.role} className="text-center">
              <div className="mb-1 h-8 border-b border-slate-700" />
              <p className="text-[11px] font-semibold text-slate-900">{s.name || "\u00a0"}</p>
              <p className="text-[10px] text-slate-600">{s.role}</p>
            </div>
          ))}
        </footer>
        <p className="mt-4 text-right text-[9px] text-slate-400">
          {tx("शिक्षण योजना — Shikshak Diary", "Teaching Plan — Shikshak Diary")}
        </p>
      </div>
    </div>
  );
}
