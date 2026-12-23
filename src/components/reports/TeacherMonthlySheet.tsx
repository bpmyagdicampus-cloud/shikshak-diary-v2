import { Fragment, useState } from "react";
import { Printer, FileSpreadsheet, FileText } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { displayDate, toNepaliDigits } from "../../lib/dates";
import { downloadExcel, downloadWord, escHtml, type ExportTable } from "../../lib/exporters";
import {
  formatBsYmLabel,
  useTeacherMonthlyReport,
} from "../../hooks/useTeacherMonthlyReport";
import { ReportLetterhead, ReportSignatures } from "./ReportLetterhead";

export default function TeacherMonthlySheet() {
  const { tx, lang } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const myUserId = useAuthStore((s) => s.session?.user.id ?? "");
  const isAdminOrHod = can.campusAdmin || can.deptHead || can.superAdmin;

  const [teacherId, setTeacherId] = useState(myUserId);
  const [bsYm, setBsYm] = useState("");
  const [orientPref, setOrientPref] = useState<"auto" | "portrait" | "landscape">("auto");
  const { teachers, months, data, loading, error } = useTeacherMonthlyReport(teacherId, bsYm);

  const subCount = data?.subjects.length ?? 0;
  const orientation: "portrait" | "landscape" =
    orientPref === "auto" ? (subCount <= 3 ? "portrait" : "landscape") : orientPref;

  const isNe = lang === "ne";
  const fmtNum = (n: string | number) => (isNe ? toNepaliDigits(String(n)) : String(n));

  // Readable typography: boosted Kokila size in Nepali + dynamic scaling for 5–8+ subjects
  const denseTableCls = isNe
    ? subCount >= 7
      ? "text-[12.5px] leading-snug"
      : subCount >= 5
        ? "text-[13.5px] leading-snug"
        : "text-[15px] leading-snug"
    : subCount >= 7
      ? "text-[10px] leading-tight"
      : subCount >= 5
        ? "text-[11px] leading-tight"
        : "text-[12px] leading-snug";
  const densePad = subCount >= 6 ? "px-1 py-0.5" : "px-1.5 py-1";
  const printFontSize = isNe
    ? subCount >= 7 ? "10.5pt" : subCount >= 5 ? "11.5pt" : "12.5pt"
    : subCount >= 7 ? "8pt" : subCount >= 5 ? "8.8pt" : "9.5pt";

  // Proportional column widths: compact Date & Day, narrow uniform Stu, equal balanced Activities
  const dateW = isNe ? "68px" : "70px";
  const dayW = isNe ? "44px" : "40px";
  const stuW = subCount >= 6 ? "32px" : "40px";
  const remW = subCount >= 6 ? "78px" : "110px";

  const exportTable = (): ExportTable => {
    if (!data) return { title: "", meta: [], headers: [], rows: [] };
    const monthLbl = formatBsYmLabel(data.bsYm, lang);
    const title = isNe
      ? `${tx("शिक्षकको मासिक कार्यसम्पादन प्रतिवेदन", "Teachers' monthly performance report")} — ${monthLbl}`
      : `Teachers' monthly performance report for the month of ${monthLbl}`;
    const campusName = isNe ? data.campusNameNe || data.campusName : data.campusName;
    const campusAddr = isNe ? data.campusAddressNe || data.campusAddress : data.campusAddress;

    const headers = [
      tx("मिति", "Date"),
      tx("बार", "Day"),
      ...data.subjects.flatMap((s) => [`${s.code} (${tx("विद्यार्थी", "Stu")})`, `${s.code} (${tx("गतिविधि", "Activities")})`]),
      tx("कैफियत", "Remarks"),
    ];

    // Build rich exact formatted HTML so MS Word & MS Excel open identical to screen & 100% editable
    const colSubHead = data.subjects
      .map(
        (s) =>
          `<th colspan="2" class="c">${escHtml(s.code)}${s.classLabel ? `<br/><span style="font-weight:normal;font-size:85%">${escHtml(s.classLabel)}</span>` : ""}</th>`,
      )
      .join("");
    const colSubSubHead = data.subjects
      .map(() => `<th class="c" style="width:${stuW}">${escHtml(tx("विद्यार्थी", "Stu"))}</th><th>${escHtml(tx("गतिविधि", "Activities"))}</th>`)
      .join("");

    const dailyRowsHtml = data.days
      .map((d, idx) => {
        const cls = d.isHoliday ? ' class="holiday"' : idx % 2 === 1 ? ' class="alt"' : "";
        const dtLbl = isNe ? d.dateLabelNe : d.dateLabelEn;
        const dyLbl = isNe ? d.dayNameNe : d.dayName;
        const remLbl = isNe ? d.remarksNe : d.remarks;
        const cellsHtml = data.subjects
          .map((s) => {
            const c = d.cells[s.csId];
            const stuVal = c?.noOfStu ? fmtNum(c.noOfStu) : "";
            return `<td class="c">${escHtml(stuVal)}</td><td>${escHtml(c?.activities ?? "")}</td>`;
          })
          .join("");
        return `<tr${cls}><td style="white-space:nowrap">${escHtml(dtLbl)}</td><td class="c" style="white-space:nowrap">${escHtml(dyLbl)}</td>${cellsHtml}<td>${escHtml(remLbl)}</td></tr>`;
      })
      .join("");

    const progRowsHtml = [
      [tx("कुल लेक्चर आवर (LH)", "Total weight in Lecture Hour (LH)"), ...data.subjects.map((s) => fmtNum(s.totalLh)), ""],
      [tx("अघिल्लो महिनासम्म सकिएको LH", "LH completed up to previous month"), ...data.subjects.map((s) => fmtNum(s.prevLh)), ""],
      [tx("यस महिनामा पढाएको LH", "LH completed for this month"), ...data.subjects.map((s) => fmtNum(s.thisMonthLh)), ""],
      [tx("यस महिनासम्म कुल सकिएको LH", "Total LH completed up to this month"), ...data.subjects.map((s) => fmtNum(s.totalDoneLh)), "highlight"],
      [tx("बाँकी कोर्स (LH)", "Course remaining (LH)"), ...data.subjects.map((s) => fmtNum(s.remainingLh)), ""],
      [tx("कोर्स सम्पन्न (%)", "Course completed (%)"), ...data.subjects.map((s) => `${fmtNum(s.pctDone)}%`), "total"],
    ]
      .map((r) => {
        const rowCls = r[r.length - 1] ? ` class="${r[r.length - 1]}"` : "";
        const cells = r.slice(1, -1).map((v) => `<td class="c">${escHtml(v)}</td>`).join("");
        return `<tr${rowCls}><td>${escHtml(r[0])}</td>${cells}</tr>`;
      })
      .join("");

    const subSpan = Math.max(1, data.subjects.length);
    const extraProgRows = `
      <tr><td>${escHtml(tx("यस महिनाको कुल बिदा दिन", "Total leave days of this month"))}</td><td colspan="${subSpan}">${escHtml(data.leaveDaysCount > 0 ? fmtNum(data.leaveDaysCount) : tx("शून्य (nil)", "nil"))}</td></tr>
      <tr><td>${escHtml(tx("शिक्षक अनुसन्धान कार्यको प्रगति", "Progress of research work"))}</td><td colspan="${subSpan}">${escHtml(data.researchNotes.length ? data.researchNotes.join("; ") : tx("छैन", "nil"))}</td></tr>
    `;

    const addSection = `
      <h3>${escHtml(tx("अन्य अतिरिक्त गतिविधि (थेसिस/प्रोजेक्ट सुपरिवेक्षण समेत):", "Additional Activities:"))}</h3>
      ${data.additionalNotes.length ? `<ul>${data.additionalNotes.map((n) => `<li>${escHtml(n)}</li>`).join("")}</ul>` : `<p>${escHtml(tx("कुनै अतिरिक्त गतिविधि अभिलेख छैन।", "No additional activities recorded."))}</p>`}
    `;

    const obsHtml = (heading: string, personHdr: string, list: typeof data.obsConducted) =>
      list.length
        ? `<h3>${escHtml(heading)}</h3><table class="data-tbl"><thead><tr><th>${escHtml(tx("मिति", "Date"))}</th><th>${escHtml(tx("विषय", "Subject"))}</th><th>${escHtml(tx("कक्षा", "Class"))}</th><th>${escHtml(personHdr)}</th><th>${escHtml(tx("प्राप्ताङ्क", "Score"))}</th></tr></thead><tbody>${list
            .map(
              (o) =>
                `<tr><td>${escHtml(displayDate(o.date, datePref))}</td><td>${escHtml(o.subject)}</td><td>${escHtml(o.classLevel)}</td><td>${escHtml(o.personName)}</td><td>${escHtml(o.scoreLabel)}</td></tr>`,
            )
            .join("")}</tbody></table>`
        : "";

    const bodyHtml = `
      <table class="data-tbl">
        <thead>
          <tr>
            <th rowspan="2" style="width:${dateW}">${escHtml(tx("मिति", "Date"))}</th>
            <th rowspan="2" class="c" style="width:${dayW}">${escHtml(tx("बार", "Day"))}</th>
            ${colSubHead}
            <th rowspan="2" style="width:${remW}">${escHtml(tx("कैफियत", "Remarks"))}</th>
          </tr>
          <tr>${colSubSubHead}</tr>
        </thead>
        <tbody>${dailyRowsHtml}</tbody>
      </table>
      <h3>${escHtml(tx("शिक्षण प्रगतिको अवस्था", "Status of Teaching Progress:"))}</h3>
      <table class="data-tbl">
        <thead>
          <tr><th>${escHtml(tx("विवरण / विषय कोड", "Particulars / Subject Code"))}</th>${data.subjects.map((s) => `<th class="c">${escHtml(s.code)}</th>`).join("")}</tr>
        </thead>
        <tbody>${progRowsHtml}${extraProgRows}</tbody>
      </table>
      ${addSection}
      ${obsHtml(tx("मैले गरेका सहकर्मी अवलोकन", "Observations I conducted"), tx("अवलोकन गरिएका शिक्षक", "Observed teacher"), data.obsConducted)}
      ${obsHtml(tx("मेरो कक्षामा गरिएका अवलोकन", "Observations on me"), tx("अवलोकनकर्ता", "Observer"), data.obsOnMe)}
    `;

    return {
      campus: campusName,
      campusAddress: campusAddr,
      campusPhone: data.campusPhone || undefined,
      campusEmail: data.campusEmail || undefined,
      campusWebsite: data.campusWebsite || undefined,
      campusLogo: data.campusLogo || undefined,
      lang,
      orientation,
      title,
      meta: [
        [tx("नाम", "Name"), `${data.teacherName}${data.teacherDesignation ? ` — ${data.teacherDesignation}` : ""}`],
        [tx("शैक्षिक वर्ष", "Academic Year"), isNe ? toNepaliDigits(data.yearName) : data.yearName],
      ],
      headers,
      rows: [],
      bodyHtml,
      signatures: [
        { role: tx("पेश गर्ने", "Submitted by"), name: data.teacherName },
        { role: tx("जाँच गर्ने (विभागीय प्रमुख)", "Checked by"), name: data.deptHeadName || "" },
        { role: tx("स्वीकृत गर्ने (क्याम्पस प्रमुख)", "Approved by"), name: data.campusChief || "" },
      ],
    };
  };

  return (
    <div className="space-y-3">
      {/* Controls bar (hidden on print) */}
      <div className="card page-toolbar p-3 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrHod && (
            <select className="field max-w-[220px]" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
              <option value="">{tx("शिक्षक छान्नुहोस्…", "Select teacher…")}</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          )}
          <select
            className="field max-w-[175px] font-semibold"
            value={bsYm || data?.bsYm || ""}
            onChange={(e) => setBsYm(e.target.value)}
            aria-label={tx("महिना छान्नुहोस्", "Select month")}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {formatBsYmLabel(m, lang)}
              </option>
            ))}
          </select>
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
            {(["auto", "portrait", "landscape"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setOrientPref(mode)}
                className={`rounded-md px-2 py-1 font-semibold transition-colors ${orientPref === mode ? "bg-indigo-600 text-white shadow-sm" : "text-slate-600 hover:bg-white"}`}
              >
                {mode === "auto"
                  ? tx(`स्वतः (${orientation === "portrait" ? "ठाडो" : "तेर्सो"})`, `Auto (${orientation === "portrait" ? "Portrait" : "Landscape"})`)
                  : mode === "portrait"
                    ? tx("ठाडो", "Portrait")
                    : tx("तेर्सो", "Landscape")}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!data} onClick={() => downloadWord(exportTable(), `monthly-report-${data?.bsYm ?? "month"}`)}>
            <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> {tx("MS Word", "MS Word")}
          </button>
          <button type="button" className="btn-ghost btn-sm whitespace-nowrap" disabled={!data} onClick={() => downloadExcel(exportTable(), `monthly-report-${data?.bsYm ?? "month"}`)}>
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> {tx("Excel", "Excel")}
          </button>
          <button type="button" className="btn btn-sm whitespace-nowrap" disabled={!data} onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("प्रिन्ट / PDF", "Print / PDF")}
          </button>
        </div>
      </div>

      {error && <div className="card text-sm text-rose-700">{error}</div>}
      {loading && <div className="card text-sm text-slate-500">{tx("मासिक प्रतिवेदन लोड हुँदैछ…", "Loading monthly report…")}</div>}

      {data && !loading && (
        <article
          className={`print-sheet monthly-print-sheet report-sheet overflow-x-auto rounded-2xl border border-slate-200 border-t-4 border-t-indigo-600 bg-white p-4 text-slate-900 shadow-sm sm:p-6 print:rounded-none print:border-0 print:p-0 print:shadow-none ${isNe ? "report-ne" : "report-en"}`}
          data-lang={lang}
        >
          {/* Dynamic A4 Portrait / Landscape Print Rules */}
          <style>{`@media print { @page { size: A4 ${orientation}; margin: 8mm; } .monthly-print-sheet table { font-size: ${printFontSize} !important; } }`}</style>

          {/* Official Uniform Campus Letterhead */}
          <ReportLetterhead
            campusName={(isNe ? data.campusNameNe : data.campusName) || tx("क्याम्पसको नाम", "Campus Name")}
            campusAddress={isNe ? data.campusAddressNe : data.campusAddress}
            campusPhone={data.campusPhone || undefined}
            campusEmail={data.campusEmail || undefined}
            campusWebsite={data.campusWebsite || undefined}
            campusLogo={data.campusLogo || undefined}
            title={`${tx("शिक्षकको मासिक कार्यसम्पादन प्रतिवेदन", "Teachers' monthly performance report for the month of")} — ${formatBsYmLabel(data.bsYm, lang)}`}
          />

          {/* Teacher Meta Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 font-semibold print:border-0 print:bg-transparent print:px-0 print:py-1">
            <div>
              <span className="text-slate-500">{tx("नाम:", "Name:")}</span>{" "}
              <span className="text-slate-900">{data.teacherName}</span>
              {data.teacherDesignation ? <span className="text-slate-600"> — {data.teacherDesignation}</span> : null}
            </div>
            {data.yearName && (
              <div>
                <span className="text-slate-500">{tx("शैक्षिक वर्ष:", "Academic Year:")}</span>{" "}
                <span className="num text-slate-900">{isNe ? toNepaliDigits(data.yearName) : data.yearName}</span>
              </div>
            )}
          </div>

          {/* TABLE 1: Daily Matrix (Compact Date/Day, Uniform Stu & Activities, Red Holidays) */}
          <div className="overflow-x-auto">
            <table className={`report-tbl table-fixed ${denseTableCls}`}>
              <colgroup>
                <col style={{ width: dateW }} />
                <col style={{ width: dayW }} />
                {data.subjects.map((s) => (
                  <Fragment key={`col-${s.csId}`}>
                    <col style={{ width: stuW }} />
                    <col />
                  </Fragment>
                ))}
                <col style={{ width: remW }} />
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan={2} className={`${densePad} text-left whitespace-nowrap`}>{tx("मिति", "Date")}</th>
                  <th rowSpan={2} className={`${densePad} text-center whitespace-nowrap`}>{tx("बार", "Day")}</th>
                  {data.subjects.map((s) => (
                    <th key={s.csId} colSpan={2} title={s.label} className={`${densePad} text-center`}>
                      <div className="truncate font-bold">{s.code}</div>
                      {s.classLabel && <div className="truncate text-[85%] font-normal text-slate-600">{s.classLabel}</div>}
                    </th>
                  ))}
                  <th rowSpan={2} className={`${densePad} text-left`}>{tx("कैफियत", "Remarks")}</th>
                </tr>
                <tr className="bg-slate-100/90">
                  {data.subjects.map((s) => (
                    <Fragment key={`${s.csId}-hdr`}>
                      <th className={`${densePad} bg-slate-100/90 text-center font-semibold`}>{tx("विद्यार्थी", "Stu")}</th>
                      <th className={`${densePad} bg-slate-100/90 text-left font-semibold`}>{tx("गतिविधि", "Activities")}</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.days.map((d) => (
                  <tr
                    key={d.adIso}
                    className={
                      d.isHoliday
                        ? "report-row-holiday"
                        : "odd:bg-white even:bg-slate-50/45"
                    }
                  >
                    <td className={`${densePad} whitespace-nowrap font-medium`}>
                      {isNe ? d.dateLabelNe : d.dateLabelEn}
                    </td>
                    <td className={`${densePad} text-center whitespace-nowrap`}>
                      {isNe ? d.dayNameNe : d.dayName}
                    </td>
                    {data.subjects.map((s) => {
                      const c = d.cells[s.csId];
                      return (
                        <Fragment key={`${d.adIso}-${s.csId}`}>
                          <td className={`${densePad} text-center num`}>
                            {c?.noOfStu ? fmtNum(c.noOfStu) : ""}
                          </td>
                          <td className={`${densePad} break-words`}>{c?.activities ?? ""}</td>
                        </Fragment>
                      );
                    })}
                    <td className={`${densePad} break-words`}>
                      {isNe ? d.remarksNe : d.remarks}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1.5 text-[11px] text-slate-600">
              {tx("संकेत: अङ्क = LH; L व्याख्यान, ICT, D छलफल, GW समूह कार्य, P प्रस्तुतीकरण, Q क्विज, OQ मौखिक, CW कक्षाकार्य, Dm प्रदर्शन, PW प्रोजेक्ट, CT कक्षा परीक्षा, R पुनरावृत्ति, F पृष्ठपोषण, SA विद्यार्थी अनुपस्थित, TA शिक्षक अनुपस्थित, program, exam", "Legend: number = LH; L Lecture, ICT, D Discussion, GW Group work, P Presentation, Q Quiz, OQ Oral, CW Class Work, Dm Demonstration, PW Project, CT Class test, R Revision, F Feedback, SA Student absent, TA Teacher absent, program, exam")}
            </p>
          </div>

          {/* TABLE 2: Status of Teaching Progress */}
          <div className="mt-4 space-y-2">
            <h3 className="font-bold text-slate-900 underline">{tx("शिक्षण प्रगतिको अवस्था", "Status of Teaching Progress:")}</h3>
            <div className="overflow-x-auto">
              <table className={`report-tbl ${isNe ? "text-[14.5px]" : "text-xs"}`}>
                <thead>
                  <tr>
                    <th className="px-2 py-1.5 text-left">{tx("विवरण / विषय कोड", "Particulars / Subject Code")}</th>
                    {data.subjects.map((s) => (
                      <th key={s.csId} title={s.label} className="px-1.5 py-1.5 text-center">
                        {s.code}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-2 py-1 font-medium">{tx("कुल लेक्चर आवर (LH)", "Total weight in Lecture Hour (LH)")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.totalLh)}</td>)}
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="px-2 py-1 font-medium">{tx("अघिल्लो महिनासम्म सकिएको LH", "LH completed up to previous month")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.prevLh)}</td>)}
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-medium">{tx("यस महिनामा पढाएको LH", "LH completed for this month")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.thisMonthLh)}</td>)}
                  </tr>
                  <tr className="report-row-highlight">
                    <td className="px-2 py-1">{tx("यस महिनासम्म कुल सकिएको LH", "Total LH completed up to this month")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.totalDoneLh)}</td>)}
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-medium">{tx("बाँकी कोर्स (LH)", "Course remaining (LH)")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.remainingLh)}</td>)}
                  </tr>
                  <tr className="report-row-total">
                    <td className="px-2 py-1">{tx("कोर्स सम्पन्न (%)", "Course completed (%)")}</td>
                    {data.subjects.map((s) => <td key={s.csId} className="px-1.5 py-1 text-center num">{fmtNum(s.pctDone)}%</td>)}
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-medium">{tx("यस महिनाको कुल बिदा दिन", "Total leave days of this month")}</td>
                    <td colSpan={Math.max(1, data.subjects.length)} className="px-2 py-1">
                      {data.leaveDaysCount > 0 ? fmtNum(data.leaveDaysCount) : tx("शून्य (nil)", "nil")}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-1 font-medium">{tx("शिक्षक अनुसन्धान कार्यको प्रगति", "Progress of research work")}</td>
                    <td colSpan={Math.max(1, data.subjects.length)} className="px-2 py-1">
                      {data.researchNotes.length ? data.researchNotes.join("; ") : tx("छैन", "nil")}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 3: Additional Activities (includes Student Dissertation / Thesis / Project Work) */}
          <div className="mt-4 space-y-1">
            <h3 className="font-bold underline">{tx("अन्य अतिरिक्त गतिविधि (थेसिस/प्रोजेक्ट सुपरिवेक्षण समेत):", "Additional Activities:")}</h3>
            {data.additionalNotes.length ? (
              <ul className="list-disc space-y-0.5 pl-5">{data.additionalNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
            ) : (
              <p className="text-slate-600">{tx("कुनै अतिरिक्त गतिविधि अभिलेख छैन।", "No additional activities recorded.")}</p>
            )}
          </div>

          {/* Section 4: Observations I conducted (ONLY shown when records exist) */}
          {data.obsConducted.length > 0 && (
            <div className="mt-4 space-y-1">
              <h3 className="font-bold underline">{tx("मैले गरेका सहकर्मी अवलोकन", "Observations I conducted")}</h3>
              <table className={`report-tbl ${isNe ? "text-[14px]" : "text-xs"}`}>
                <thead>
                  <tr>
                    <th className="px-2 py-1 text-left">{tx("मिति", "Date")}</th>
                    <th className="px-2 py-1 text-left">{tx("विषय", "Subject")}</th>
                    <th className="px-2 py-1 text-left">{tx("कक्षा", "Class")}</th>
                    <th className="px-2 py-1 text-left">{tx("अवलोकन गरिएका शिक्षक", "Observed teacher")}</th>
                    <th className="px-2 py-1 text-left">{tx("प्राप्ताङ्क", "Score")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.obsConducted.map((o) => (
                    <tr key={o.id}>
                      <td className="px-2 py-1">{displayDate(o.date, datePref)}</td>
                      <td className="px-2 py-1">{o.subject}</td>
                      <td className="px-2 py-1">{o.classLevel}</td>
                      <td className="px-2 py-1">{o.personName}</td>
                      <td className="px-2 py-1">{o.scoreLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Section 5: Observations on me (ONLY shown when records exist) */}
          {data.obsOnMe.length > 0 && (
            <div className="mt-4 space-y-1">
              <h3 className="font-bold underline">{tx("मेरो कक्षामा गरिएका अवलोकन", "Observations on me")}</h3>
              <table className={`report-tbl ${isNe ? "text-[14px]" : "text-xs"}`}>
                <thead>
                  <tr>
                    <th className="px-2 py-1 text-left">{tx("मिति", "Date")}</th>
                    <th className="px-2 py-1 text-left">{tx("विषय", "Subject")}</th>
                    <th className="px-2 py-1 text-left">{tx("कक्षा", "Class")}</th>
                    <th className="px-2 py-1 text-left">{tx("अवलोकनकर्ता", "Observer")}</th>
                    <th className="px-2 py-1 text-left">{tx("प्राप्ताङ्क", "Score")}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.obsOnMe.map((o) => (
                    <tr key={o.id}>
                      <td className="px-2 py-1">{displayDate(o.date, datePref)}</td>
                      <td className="px-2 py-1">{o.subject}</td>
                      <td className="px-2 py-1">{o.classLevel}</td>
                      <td className="px-2 py-1">{o.personName}</td>
                      <td className="px-2 py-1">{o.scoreLabel}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 3-Column Uniform Official Signatures */}
          <ReportSignatures
            signatures={[
              { role: tx("पेश गर्ने", "Submitted by"), name: `${data.teacherName}${data.teacherDesignation ? `, ${data.teacherDesignation}` : ""}` },
              { role: tx("जाँच गर्ने (विभागीय प्रमुख)", "Checked by"), name: data.deptHeadName || "" },
              { role: tx("स्वीकृत गर्ने (क्याम्पस प्रमुख)", "Approved by"), name: data.campusChief || "" },
            ]}
          />
        </article>
      )}
    </div>
  );
}
