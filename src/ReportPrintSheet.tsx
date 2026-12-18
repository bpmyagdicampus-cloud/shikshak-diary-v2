import { useT } from "../../lib/i18n";
import { fmtPct } from "../../lib/reportMath";
import type { ReportKpis, ReportRow } from "../../hooks/useReports";

/** A4 आधिकारिक प्रतिवेदन: स्क्रिनमा लुकाइन्छ, print मा मात्र देखिन्छ. तीन हस्ताक्षर सधैँ देखिन्छन्। */

export interface PrintMeta {
  campusName: string;
  campusAddress: string;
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

const TH = "border border-black bg-slate-100 px-2 py-1 text-left text-[11px] font-semibold";
const TD = "border border-black px-2 py-1 text-[11px] leading-relaxed align-top";

export default function ReportPrintSheet({ meta, kpis, rows }: Props) {
  const { tx } = useT();
  const sig = [
    { role: tx("तयार पार्ने", "Prepared by"), name: meta.signatures.prepared },
    { role: tx("विभागीय प्रमुख", "Department head"), name: meta.signatures.deptHead },
    { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: meta.signatures.chief },
  ];
  return (
    <div className="print-sheet hidden print:block text-black leading-relaxed">
      <header className="mb-3 text-center">
        <h1 className="text-base font-bold">{meta.campusName}</h1>
        {meta.campusAddress && <p className="text-[11px]">{meta.campusAddress}</p>}
        <h2 className="mt-2 text-sm font-bold underline">{tx("शैक्षिक कार्यसम्पादन प्रतिवेदन", "Academic performance report")}</h2>
        <p className="mt-1 text-[11px]">
          {tx("शैक्षिक वर्ष", "Academic year")}: {meta.yearName} · {tx("अवधि", "Period")}: {meta.periodLabel} · {tx("विभाग", "Department")}: {meta.deptLabel}
        </p>
      </header>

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

      <p className="mt-2 text-[10px]">{tx("प्रतिवेदन मिति", "Generated on")}: {meta.generatedOn}</p>

      <footer className="mt-14 grid grid-cols-3 gap-6">
        {sig.map((s) => (
          <div key={s.role} className="text-center">
            <div className="mb-1 h-10 border-b border-black" />
            <p className="text-[11px] font-semibold">{s.name || "\u00a0"}</p>
            <p className="text-[11px]">{s.role}</p>
          </div>
        ))}
      </footer>
    </div>
  );
}
