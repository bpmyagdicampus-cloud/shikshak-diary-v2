import { useT } from "../../lib/i18n";
import PlanField from "../plans/PlanField";
import type { StudentRow } from "./studentTypes";

/** विद्यार्थी विवरण (view मोडल) */
export default function StudentViewContent({ r }: { r: StudentRow }) {
  const { tx } = useT();
  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <PlanField label="ID"><p className="body-text font-mono">{r.code}</p></PlanField>
      <PlanField label={tx("रोल नं", "Roll no")}><p className="body-text num">{r.roll || "—"}</p></PlanField>
      <PlanField label={tx("कक्षा / सेक्सन", "Class / Section")}><p className="body-text">{r.classLabel ? `${r.classLabel}${r.sectionLabel ? ` · ${r.sectionLabel}` : ""}` : tx("तोकिएको छैन", "Unassigned")}</p></PlanField>
      <PlanField label={tx("शैक्षिक वर्ष", "Academic year")}><p className="body-text">{r.yearLabel || "—"}</p></PlanField>
      <PlanField label={tx("फोन", "Phone")}><p className="body-text num">{r.phone || "—"}</p></PlanField>
      <PlanField label={tx("अभिभावक", "Guardian")}><p className="body-text">{r.guardianName || "—"} {r.guardianPhone && <span className="num">· {r.guardianPhone}</span>}</p></PlanField>
      <div className="sm:col-span-2"><PlanField label={tx("ठेगाना", "Address")}><p className="body-text">{r.address || "—"}</p></PlanField></div>
      <PlanField label={tx("लगइन", "Login")}><p className="body-text">{r.hasLogin ? tx("छ", "Yes") : r.loginRequested ? tx("माग गरिएको", "Requested") : tx("छैन", "No")}</p></PlanField>
      <PlanField label={tx("SQC प्रतिनिधि", "SQC representative")}><p className="body-text">{r.isSqcRep ? tx("हो", "Yes") : tx("होइन", "No")}</p></PlanField>
    </dl>
  );
}
