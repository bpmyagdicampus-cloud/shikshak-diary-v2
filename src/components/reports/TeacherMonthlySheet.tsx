import { Fragment, useState } from "react";
import { Printer, FileSpreadsheet, Download } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { displayDate } from "../../lib/dates";
import { downloadCsv, downloadExcel, type ExportTable } from "../../lib/exporters";
import {
  BS_MONTH_NAMES_EN,
  useTeacherMonthlyReport,
} from "../../hooks/useTeacherMonthlyReport";

export default function TeacherMonthlySheet() {
  const { tx } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const myUserId = useAuthStore((s) => s.session?.user.id ?? "");
  const isAdminOrHod = can.campusAdmin || can.deptHead || can.superAdmin;

  const [teacherId, setTeacherId] = useState(myUserId);
  const [bsYm, setBsYm] = useState("");
  const { teachers, months, data, loading, error } = useTeacherMonthlyReport(teacherId, bsYm);

  const exportTable = (): ExportTable => {
    if (!data) return { title: "", meta: [], headers: [], rows: [] };
    const monthLabel = `${BS_MONTH_NAMES_EN[data.bsMonth] ?? data.bsMonth} ${data.bsYear}`;
    const headers = [
      "Date",
      "Day",
      ...data.subjects.flatMap((s) => [`${s.label} (Stu)`, `${s.label} (Activities)`]),
      "Remarks",
    ];
    const rows: (string | number)[][] = data.days.map((d) => [
      d.dateLabelEn,
      d.dayName,
      ...data.subjects.flatMap((s) => {
        const c = d.cells[s.csId];
        return [c?.noOfStu ?? "", c?.activities ?? ""];
      }),
      d.remarks,
    ]);
    rows.push([]);
    rows.push(["Status of Teaching Progress", "", ...data.subjects.map((s) => s.label)]);
    rows.push(["Total weight (LH)", "", ...data.subjects.map((s) => s.totalLh)]);
    rows.push(["LH completed up to previous month", "", ...data.subjects.map((s) => s.prevLh)]);
    rows.push(["LH completed for this month", "", ...data.subjects.map((s) => s.thisMonthLh)]);
    rows.push(["Total LH completed up to this month", "", ...data.subjects.map((s) => s.totalDoneLh)]);
    rows.push(["Course remaining (LH)", "", ...data.subjects.map((s) => s.remainingLh)]);
    rows.push(["Course completed (%)", "", ...data.subjects.map((s) => `${s.pctDone}%`)]);
    rows.push(["Total leave days of this month", "", data.leaveDaysCount === 0 ? "nil" : data.leaveDaysCount]);
    return {
      campus: data.campusName,
      title: `Teachers' monthly performance report for the month of ${monthLabel}`,
      meta: [
        ["Name", `${data.teacherName}${data.teacherDesignation ? ` - ${data.teacherDesignation}` : ""}`],
        ["Academic year", data.yearName],
      ],
      headers,
      rows,
      footer: `Submitted by: ${data.teacherName} | Checked by: ${data.deptHeadName || "—"} | Approved by: ${data.campusChief || "—"}`,
    };
  };

  return (
    <div className="space-y-4">
      {/* Controls bar (hidden on print) */}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrHod && (
            <select className="field max-w-xs" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">{tx("शिक्षक छान्नुहोस्…", "Select teacher…")}</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          )}
          <select className="field max-w-[160px]" value={bsYm || data?.bsYm || ""} onChange={(e) => setBsYm(e.target.value)}>
            {months.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost text-xs" disabled={!data} onClick={() => downloadCsv(exportTable(), `monthly-report-${data?.bsYm ?? "month"}`)}>
            <Download className="h-4 w-4" aria-hidden="true" /> CSV
          </button>
          <button type="button" className="btn-ghost text-xs" disabled={!data} onClick={() => downloadExcel(exportTable(), `monthly-report-${data?.bsYm ?? "month"}`)}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn-primary text-xs" disabled={!data} onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" /> {tx("प्रिन्ट / PDF (Landscape)", "Print / PDF (Landscape)")}
          </button>
        </div>
      </div>

      {error && <div className="card text-sm text-red-700">{error}</div>}
      {loading && <div className="card text-sm text-slate-500">{tx("मासिक प्रतिवेदन लोड हुँदैछ…", "Loading monthly report…")}</div>}

      {data && !loading && (
        <article className="monthly-print-sheet card space-y-5 overflow-x-auto bg-white p-6 text-slate-900 print:border-0 print:p-0 print:shadow-none">
          {/* Print Landscape Style */}
          <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } body { background: #fff !important; } .monthly-print-sheet { font-size: 9.5px; } }`}</style>

          {/* Official Campus Header */}
          <header className="text-center">
            <h2 className="text-xl font-bold uppercase tracking-wide">{data.campusName || tx("क्याम्पसको नाम", "Campus Name")}</h2>
            {data.campusAddress && <p className="text-xs text-slate-600">{data.campusAddress}</p>}
            <p className="mt-2 text-sm font-semibold underline">
              {tx("मासिक कार्यसम्पादन प्रतिवेदन", "Teachers' monthly performance report for the month of")}{" "}
              {BS_MONTH_NAMES_EN[data.bsMonth] ?? data.bsMonth} {data.bsYear}
            </p>
          </header>

          {/* Teacher Line */}
          <div className="text-sm font-semibold">
            {tx("नाम:", "Name:")} {data.teacherName}
            {data.teacherDesignation ? ` - ${data.teacherDesignation}` : ""}
          </div>

          {/* TABLE 1: Daily Matrix */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-slate-700 text-[11px]">
              <thead>
                <tr className="bg-slate-100">
                  <th rowSpan={2} className="border border-slate-700 px-1.5 py-1 text-left">{tx("मिति", "Date")}</th>
                  <th rowSpan={2} className="border border-slate-700 px-1 py-1 text-left">{tx("बार", "Day")}</th>
                  {data.subjects.map((s) => (
                    <th key={s.csId} colSpan={2} className="border border-slate-700 px-1.5 py-1 text-center">{s.label}</th>
                  ))}
                  <th rowSpan={2} className="border border-slate-700 px-1.5 py-1 text-left">{tx("कैफियत", "Remarks")}</th>
                </tr>
                <tr className="bg-slate-50">
                  {data.subjects.map((s) => (
                    <Fragment key={`${s.csId}-hdr`}>
                      <th className="border border-slate-700 px-1 py-0.5 text-center">{tx("उपस्थित", "No. of Stu")}</th>
                      <th className="border border-slate-700 px-1 py-0.5 text-left">{tx("गतिविधि", "Activities")}</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr key={d.adIso} className={d.isWeekend ? "bg-slate-50" : ""}>
                    <td className="border border-slate-700 px-1.5 py-0.5 whitespace-nowrap">{d.dateLabelEn}</td>
                    <td className="border border-slate-700 px-1 py-0.5 whitespace-nowrap">{d.dayName}</td>
                    {data.subjects.map((s) => {
                      const c = d.cells[s.csId];
                      return (
                        <Fragment key={`${d.adIso}-${s.csId}`}>
                          <td className="border border-slate-700 px-1 py-0.5 text-center">{c?.noOfStu ?? ""}</td>
                          <td className="border border-slate-700 px-1 py-0.5">{c?.activities ?? ""}</td>
                        </Fragment>
                      );
                    })}
                    <td className="border border-slate-700 px-1.5 py-0.5">{d.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[10px] text-slate-600">
              {tx("गतिविधि संकेत: अङ्क = लिइएको LH; L व्याख्यान, ICT, D छलफल, GW समूह कार्य, P प्रस्तुतीकरण, Q क्विज, OQ मौखिक, CW कक्षाकार्य, Dm प्रदर्शन, PW प्रोजेक्ट, CT कक्षा परीक्षा, R पुनरावृत्ति, F पृष्ठपोषण, SA विद्यार्थी अनुपस्थित, TA शिक्षक अनुपस्थित", "Activities: number = LH taken; L Lecture, ICT, D Discussion, GW Group work, P Presentation, Q Quiz, OQ Oral, CW Class Work, Dm Demonstration, PW Project, CT Class test, R Revision, F Feedback, SA Student absent, TA Teacher absent")}
            </p>
          </div>

          {/* TABLE 2: Status of Teaching Progress */}
          <div className="space-y-2 pt-2">
            <h3 className="text-sm font-bold underline">{tx("शिक्षण प्रगतिको अवस्था", "Status of Teaching Progress:")}</h3>
            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("कक्षा र विषय", "Classes and subject code")}</th>
                  {data.subjects.map((s) => (
                    <th key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("कुल लेक्चर आवर (LH)", "Total weight in Lecture Hour (LH)")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.totalLh}</td>)}
                </tr>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("अघिल्लो महिनासम्म सकिएको LH", "LH completed up to previous month")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.prevLh}</td>)}
                </tr>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("यस महिनामा पढाएको LH", "LH completed for this month")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.thisMonthLh}</td>)}
                </tr>
                <tr className="bg-slate-50 font-semibold">
                  <td className="border border-slate-700 px-2 py-1">{tx("यस महिनासम्म कुल सकिएको LH", "Total LH completed up to this month")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.totalDoneLh}</td>)}
                </tr>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("बाँकी कोर्स (LH)", "Course remaining (LH)")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.remainingLh}</td>)}
                </tr>
                <tr className="bg-emerald-50 font-semibold">
                  <td className="border border-slate-700 px-2 py-1">{tx("कोर्स सम्पन्न (%)", "Course completed (%)")}</td>
                  {data.subjects.map((s) => <td key={s.csId} className="border border-slate-700 px-2 py-1 text-center">{s.pctDone}%</td>)}
                </tr>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("यस महिनाको कुल बिदा दिन", "Total leave days of this month")}</td>
                  <td colSpan={Math.max(1, data.subjects.length)} className="border border-slate-700 px-2 py-1">
                    {data.leaveDaysCount > 0 ? data.leaveDaysCount : tx("शून्य (nil)", "nil")}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-700 px-2 py-1 font-medium">{tx("अनुसन्धान कार्यको प्रगति", "Progress of research work")}</td>
                  <td colSpan={Math.max(1, data.subjects.length)} className="border border-slate-700 px-2 py-1">
                    {data.researchNotes.length ? data.researchNotes.join("; ") : tx("छैन", "nil")}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Section 3: Additional Activities */}
          <div className="space-y-1 text-xs">
            <h3 className="font-bold">{tx("अन्य अतिरिक्त गतिविधि:", "Additional Activities:")}</h3>
            {data.additionalNotes.length ? (
              <ul className="list-disc pl-5">{data.additionalNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            ) : (
              <p className="text-slate-600">{tx("कुनै अतिरिक्त गतिविधि अभिलेख छैन।", "No additional activities recorded.")}</p>
            )}
          </div>

          {/* Section 4: Observations I conducted */}
          <div className="space-y-1">
            <h3 className="text-sm font-bold">{tx("मैले गरेका सहकर्मी अवलोकन", "Observations I conducted")}</h3>
            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("मिति", "Date")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("विषय", "Subject")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("कक्षा", "Class")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("अवलोकन गरिएका शिक्षक", "Observed teacher")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("प्राप्ताङ्क", "Score")}</th>
                </tr>
              </thead>
              <tbody>
                {data.obsConducted.length ? data.obsConducted.map((o) => (
                  <tr key={o.id}>
                    <td className="border border-slate-700 px-2 py-1">{displayDate(o.date, datePref)}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.subject}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.classLevel}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.personName}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.scoreLabel}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="border border-slate-700 px-2 py-1 text-slate-500">{tx("कुनै अवलोकन छैन।", "No observations.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Section 5: Observations on me */}
          <div className="space-y-1">
            <h3 className="text-sm font-bold">{tx("मेरो कक्षामा गरिएका अवलोकन", "Observations on me")}</h3>
            <table className="w-full border-collapse border border-slate-700 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("मिति", "Date")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("विषय", "Subject")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("कक्षा", "Class")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("अवलोकनकर्ता", "Observer")}</th>
                  <th className="border border-slate-700 px-2 py-1 text-left">{tx("प्राप्ताङ्क", "Score")}</th>
                </tr>
              </thead>
              <tbody>
                {data.obsOnMe.length ? data.obsOnMe.map((o) => (
                  <tr key={o.id}>
                    <td className="border border-slate-700 px-2 py-1">{displayDate(o.date, datePref)}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.subject}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.classLevel}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.personName}</td>
                    <td className="border border-slate-700 px-2 py-1">{o.scoreLabel}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} className="border border-slate-700 px-2 py-1 text-slate-500">{tx("कुनै अवलोकन छैन।", "No observations.")}</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* 3-Column Signature Footer */}
          <footer className="grid grid-cols-3 gap-8 pt-10 text-center text-xs">
            <div className="border-t border-slate-800 pt-1">
              <div className="font-bold">{tx("पेश गर्ने", "Submitted by")}</div>
              <div>{data.teacherName}{data.teacherDesignation ? `, ${data.teacherDesignation}` : ""}</div>
            </div>
            <div className="border-t border-slate-800 pt-1">
              <div className="font-bold">{tx("जाँच गर्ने", "Checked by")}</div>
              <div>{data.deptHeadName || "—"}</div>
            </div>
            <div className="border-t border-slate-800 pt-1">
              <div className="font-bold">{tx("स्वीकृत गर्ने", "Approved by")}</div>
              <div>{data.campusChief || "—"}</div>
            </div>
          </footer>
        </article>
      )}
    </div>
  );
}
