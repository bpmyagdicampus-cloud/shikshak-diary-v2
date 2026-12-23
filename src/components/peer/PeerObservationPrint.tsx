import { useT } from "../../lib/i18n";
import { CRITERIA, MAX_SCORE, totalOf, percentOf, gradeOf } from "../../lib/peerScore";
import { displayDate } from "../../lib/dates";
import type { PeerRow } from "../../hooks/usePeerObservations";
import { ReportLetterhead, useReportOrg } from "../reports/ReportLetterhead";

/** आधिकारिक प्रिन्ट: क्याम्पसको शीर्षक, विवरण, १० मापदण्डको तालिका, जम्मा र ग्रेड, र सुझाव */

interface Props {
  r: PeerRow;
  campusName: string;
  campusAddress: string;
  observerName: string;
  observedName: string;
  datePref: "bs" | "ad";
}

const TD = "border border-slate-400 px-2 py-1 text-sm align-top";
const TH = "border border-slate-400 bg-slate-100 px-2 py-1 text-left text-xs font-semibold";

export default function PeerObservationPrint({ r, campusName, campusAddress, observerName, observedName, datePref }: Props) {
  const { tx, lang, pick } = useT();
  const org = useReportOrg();
  const total = totalOf(r.scores);
  const pct = percentOf(total);
  const grade = gradeOf(pct);
  const info: [string, string][] = [
    [tx("अवलोकित शिक्षक", "Teacher observed"), observedName],
    [tx("अवलोकनकर्ता", "Observer"), observerName],
    [tx("विभाग", "Department"), r.department || "—"],
    [tx("कक्षा / तह", "Class / level"), r.classLevel || "—"],
    [tx("विषय", "Subject"), r.subject || "—"],
    [tx("पाठको विषय", "Topic"), r.topic || "—"],
    [tx("मिति", "Date"), displayDate(r.date, datePref)],
    [tx("समय / अवधि", "Time / duration"), r.duration || "—"],
    [tx("विद्यार्थी संख्या", "No. of students"), String(r.studentsCount)],
  ];
  return (
    <div className="print-sheet text-slate-900">
      <ReportLetterhead
        campusName={org ? pick(org.name, org.name_en) : campusName}
        campusAddress={(org ? pick(org.address ?? "", org.address_en) : campusAddress) || undefined}
        campusPhone={org?.phone ?? undefined}
        campusEmail={org?.email ?? undefined}
        campusWebsite={org?.website ?? undefined}
        campusLogo={org?.logo_url ?? undefined}
        title={tx("सहकर्मी शिक्षण अवलोकन फारम", "Peer teaching observation form")}
        metaLine={[r.department, r.classLevel, displayDate(r.date, datePref)].filter(Boolean).join(" · ")}
      />
      <table className="mb-4 w-full border-collapse">
        <tbody>
          {info.map(([k, v]) => (
            <tr key={k}><th className={`${TH} w-1/3`}>{k}</th><td className={TD}>{v}</td></tr>
          ))}
        </tbody>
      </table>
      <table className="w-full border-collapse">
        <thead>
          <tr><th className={`${TH} w-10`}>{tx("क्र.स.", "S.N.")}</th><th className={TH}>{tx("मापदण्ड", "Criteria")}</th><th className={`${TH} w-16 text-right`}>{tx("अंक (१–५)", "Score (1–5)")}</th></tr>
        </thead>
        <tbody>
          {CRITERIA.map((c, i) => (
            <tr key={i}>
              <td className={`${TD} num`}>{i + 1}</td>
              <td className={TD}>{lang === "ne" ? c.ne : c.en}</td>
              <td className={`${TD} num text-right`}>{r.scores[i] ?? "—"}</td>
            </tr>
          ))}
          <tr>
            <td className={TD} colSpan={2}><b>{tx("जम्मा", "Total")} ({MAX_SCORE})</b> · {pct}% · {tx("ग्रेड", "Grade")}: <b>{grade}</b></td>
            <td className={`${TD} num text-right font-bold`}>{total}</td>
          </tr>
        </tbody>
      </table>
      <table className="mt-4 w-full border-collapse">
        <tbody>
          <tr><th className={`${TH} w-1/3`}>{tx("बलियो पक्ष", "Strengths")}</th><td className={`${TD} whitespace-pre-wrap`}>{r.strengths || "—"}</td></tr>
          <tr><th className={TH}>{tx("सुधार क्षेत्र", "Areas for improvement")}</th><td className={`${TD} whitespace-pre-wrap`}>{r.improvements || "—"}</td></tr>
          <tr><th className={TH}>{tx("सुझाव", "Suggestions")}</th><td className={`${TD} whitespace-pre-wrap`}>{r.suggestions || "—"}</td></tr>
          <tr><th className={TH}>{tx("समग्र टिप्पणी", "Overall remarks")}</th><td className={`${TD} whitespace-pre-wrap`}>{r.overallRemarks || "—"}</td></tr>
          {r.reply && <tr><th className={TH}>{tx("अवलोकित शिक्षकको उत्तर", "Teacher's response")}</th><td className={`${TD} whitespace-pre-wrap`}>{r.reply}</td></tr>}
        </tbody>
      </table>
      <footer className="mt-14 grid grid-cols-2 gap-10">
        <div className="text-center"><div className="mb-1 h-10 border-b border-slate-700" /><p className="text-sm">{observerName}</p><p className="text-xs">{tx("अवलोकनकर्ता", "Observer")}</p></div>
        <div className="text-center"><div className="mb-1 h-10 border-b border-slate-700" /><p className="text-sm">{observedName}</p><p className="text-xs">{tx("अवलोकित शिक्षक", "Teacher observed")}</p></div>
      </footer>
    </div>
  );
}
