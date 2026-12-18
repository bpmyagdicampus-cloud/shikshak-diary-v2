import { useT } from "../../lib/i18n";
import { fmtPct } from "../../lib/reportMath";
import type { ReportRow } from "../../hooks/useReports";

/** Desktop तालिका: sticky header, hover, प्रगति bar */

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}>
        <div className="h-full rounded-full bg-brand" style={{ width: `${value}%` }} />
      </div>
      <span className="helper num">{Math.round(value)}%</span>
    </div>
  );
}

export default function ReportTableDesktop({ rows }: { rows: ReportRow[] }) {
  const { tx } = useT();
  return (
    <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block print:hidden">
      <table className="tbl">
        <thead className="sticky top-0 z-10">
          <tr>
            <th>{tx("शिक्षक", "Teacher")}</th>
            <th>{tx("विभाग", "Department")}</th>
            <th>{tx("कक्षा / विषय", "Class / Subject")}</th>
            <th className="text-right">{tx("योजना LH", "Planned LH")}</th>
            <th className="text-right">{tx("सञ्चालित LH", "Done LH")}</th>
            <th className="text-right">{tx("उपस्थिति", "Attendance")}</th>
            <th className="text-right">{tx("योजना स्वीकृत", "Approved")}</th>
            <th>{tx("प्रगति", "Progress")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td className="max-w-[12rem] truncate font-medium text-slate-900">{r.teacherName}</td>
              <td className="max-w-[10rem] truncate">{r.deptName}</td>
              <td><span className="block truncate">{r.className}</span><span className="helper">{r.subjectName}</span></td>
              <td className="text-right num">{r.lhPlanned}</td>
              <td className="text-right num">{r.lhDone}</td>
              <td className="text-right num">{fmtPct(r.attendancePct)}</td>
              <td className="text-right num">{fmtPct(r.approvedPct)}</td>
              <td><ProgressBar value={r.progress} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
