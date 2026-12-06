import { useT } from "../../lib/i18n";
import { fmtPct } from "../../lib/reportMath";
import { ProgressBar } from "./ReportTableDesktop";
import type { ReportRow } from "../../hooks/useReports";

/** Mobile कार्ड: शिक्षक, कक्षा/विषय, तीन मुख्य मेट्रिक्स, र प्रगति bar */

export default function ReportCardMobile({ rows }: { rows: ReportRow[] }) {
  const { tx } = useT();
  return (
    <ul className="space-y-3 md:hidden print:hidden">
      {rows.map((r) => (
        <li key={r.key} className="card p-4">
          <p className="card-title truncate">{r.teacherName}</p>
          <p className="helper mt-0.5 truncate">{r.deptName} · {r.className} · {r.subjectName}</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div><dt className="helper">{tx("उपस्थिति", "Attendance")}</dt><dd className="body-text font-semibold num">{fmtPct(r.attendancePct)}</dd></div>
            <div><dt className="helper">{tx("स्वीकृत", "Approved")}</dt><dd className="body-text font-semibold num">{fmtPct(r.approvedPct)}</dd></div>
            <div><dt className="helper">LH</dt><dd className="body-text font-semibold num">{r.lhDone}/{r.lhPlanned}</dd></div>
          </dl>
          <div className="mt-3"><ProgressBar value={r.progress} /></div>
        </li>
      ))}
    </ul>
  );
}
