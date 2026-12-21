import { useT } from "../../lib/i18n";
import { fmtPct } from "../../lib/reportMath";
import type { ReportKpis, ReportRow } from "../../hooks/useReports";
import { ReportLetterhead, ReportSignatures } from "./ReportLetterhead";

export interface PrintMeta {
  campusName: string;
  campusAddress: string;
  campusPhone?: string;
  campusEmail?: string;
  campusWebsite?: string;
  campusLogo?: string;
  yearName: string;
  periodLabel: string;
  deptLabel: string;
  generatedOn: string;
  signatures: { prepared: string; deptHead: string; chief: string };
}

interface Props {
  meta: PrintMeta;
  kpis: ReportKpis;
  rows: ReportRow[];
}

export default function ReportPrintSheet({ meta, kpis, rows }: Props) {
  const { tx, lang } = useT();
  const TH = lang === "ne"
    ? "border border-black bg-slate-100 px-2 py-1 text-left text-[11.5pt] font-bold"
    : "border border-black bg-slate-100 px-2 py-1 text-left text-[11px] font-semibold";
  const TD = lang === "ne"
    ? "border border-black px-2 py-1 text-[11.5pt] leading-snug align-top"
    : "border border-black px-2 py-1 text-[11px] leading-relaxed align-top";

  const sig = [
    { role: tx("तयार पार्ने", "Prepared by"), name: meta.signatures.prepared },
    { role: tx("विभागीय प्रमुख", "Department head"), name: meta.signatures.deptHead },
    { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: meta.signatures.chief },
  ];

  const metaLine = `${tx("शैक्षिक वर्ष", "Academic year")}: ${meta.yearName} · ${tx("अवधि", "Period")}: ${meta.periodLabel} · ${tx("विभाग", "Department")}: ${meta.deptLabel}`;

  return (
    <div
      className={`print-sheet hidden print:block text-black leading-relaxed ${lang === "ne" ? "report-ne" : "report-en"}`}
      data-lang={lang}
    >
      <ReportLetterhead
        campusName={meta.campusName}
        campusAddress={meta.campusAddress}
        campusPhone={meta.campusPhone}
        campusEmail={meta.campusEmail}
        campusWebsite={meta.campusWebsite}
        campusLogo={meta.campusLogo}
        title={tx("शैक्षिक कार्यसम्पादन प्रतिवेदन", "Academic performance report")}
        metaLine={metaLine}
      />

      <table className="mb-3 w-full border-collapse">
        <tbody>
          <tr>
            <td className={TD}>{tx("कुल कक्षा सञ्चालित", "Classes conducted")}: <b className="num">{kpis.totalClasses}</b></td>
            <td className={TD}>{tx("औसत उपस्थिति", "Avg. attendance")}: <b className="num">{fmtPct(kpis.avgAttendance)}</b></td>
            <td className={TD}>{tx("योजना स्वीकृत", "Plans approved")}: <b className="num">{fmtPct(kpis.approvedPct)}</b></td>
            <td className={TD}>{tx("सक्रिय शिक्षक", "Active teachers")}: <b className="num">{kpis.activeTeachers}</b></td>
          </tr>
        </tbody>
      </table>

      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className={TH}>{tx("शिक्षक", "Teacher")}</th>
            <th className={TH}>{tx("विभाग", "Dept.")}</th>
            <th className={TH}>{tx("कक्षा / विषय", "Class / Subject")}</th>
            <th className={TH}>{tx("योजना LH", "Planned LH")}</th>
            <th className={TH}>{tx("सञ्चालित LH", "Done LH")}</th>
            <th className={TH}>{tx("उपस्थिति", "Attendance")}</th>
            <th className={TH}>{tx("स्वीकृत", "Approved")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className={TD}>{r.teacherName}</td>
              <td className={TD}>{r.deptName}</td>
              <td className={TD}>{r.className} · {r.subjectName}</td>
              <td className={`${TD} num`}>{r.lhPlanned}</td>
              <td className={`${TD} num`}>{r.lhDone}</td>
              <td className={`${TD} num`}>{fmtPct(r.attendancePct)}</td>
              <td className={`${TD} num`}>{fmtPct(r.approvedPct)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className={lang === "ne" ? "mt-2 text-[11pt]" : "mt-2 text-[10px]"}>
        {tx("प्रतिवेदन मिति", "Generated on")}: {meta.generatedOn}
      </p>

      <ReportSignatures signatures={sig} />
    </div>
  );
}
