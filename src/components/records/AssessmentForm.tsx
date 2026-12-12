import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import PlanField from "../plans/PlanField";
import { KIND_LIST, kindLabel } from "./assessmentLabels";
import type { AssessmentDraft, MarkEntry, RosterStudent } from "../../hooks/useAssessments";

/** मूल्याङ्कन फारम: मिति, प्रकार, शीर्षक, पूर्णाङ्क, र विद्यार्थी अनुसार प्राप्ताङ्क/टिप्पणी */

const INPUT = "field text-base md:text-sm";

interface Props {
  d: AssessmentDraft;
  setD: (d: AssessmentDraft) => void;
  roster: RosterStudent[];
  marks: Record<string, MarkEntry>;
  setMarks: (m: Record<string, MarkEntry>) => void;
  csOptions: { id: string; label: string }[];
  errors: Record<string, string>;
}

export default function AssessmentForm({ d, setD, roster, marks, setMarks, csOptions, errors }: Props) {
  const { tx } = useT();
  const setMark = (sid: string, patch: Partial<MarkEntry>) =>
    setMarks({ ...marks, [sid]: { marks: marks[sid]?.marks ?? "", comment: marks[sid]?.comment ?? "", ...patch } });
  const fm = d.fullMarks;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PlanField label={tx("कक्षा-विषय", "Class-subject")}>
          <select className={INPUT} value={d.csId} onChange={(e) => setD({ ...d, csId: e.target.value })}>
            <option value="">{tx("छान्नुहोस्", "Select")}</option>
            {csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </PlanField>
        <div><BsDateInput label={tx("मिति", "Date")} value={d.date} onChange={(iso) => setD({ ...d, date: iso })} /><FieldError code={errors.date} /></div>
        <PlanField label={tx("प्रकार *", "Type *")}>
          <select className={INPUT} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as AssessmentDraft["kind"] })}>
            {KIND_LIST.map((k) => <option key={k} value={k}>{kindLabel(k, tx)}</option>)}
          </select>
          <FieldError code={errors.kind} />
        </PlanField>
        <PlanField label={tx("पूर्णाङ्क *", "Full marks *")}>
          <input className={INPUT} type="number" min={0.5} step={0.5} inputMode="decimal" value={d.fullMarks} onChange={(e) => setD({ ...d, fullMarks: Number(e.target.value) })} />
          <FieldError code={errors.fullMarks} />
        </PlanField>
        <div className="sm:col-span-2">
          <PlanField label={tx("शीर्षक / विषय", "Title / topic")}>
            <input className={INPUT} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </PlanField>
        </div>
      </div>

      {roster.length === 0 ? (
        <p className="helper">{tx("यस कक्षामा विद्यार्थी छैनन्। पहिले विद्यार्थी थप्नुहोस्।", "No students in this class yet.")}</p>
      ) : (
        <div className="max-h-[55vh] overflow-auto rounded-lg border border-slate-200">
          <table className="tbl">
            <thead className="sticky top-0 z-10">
              <tr>
                <th className="w-12">#</th>
                <th>{tx("विद्यार्थी", "Student")}</th>
                <th className="w-32">{tx("प्राप्ताङ्क", "Marks")} / {fm}</th>
                <th>{tx("शिक्षकको टिप्पणी", "Teacher's comment")}</th>
              </tr>
            </thead>
            <tbody>
              {roster.map((s, i) => {
                const m = marks[s.id]?.marks ?? "";
                const bad = m !== "" && (Number(m) < 0 || Number(m) > fm);
                return (
                  <tr key={s.id}>
                    <td className="num">{s.roll || i + 1}</td>
                    <td><span className="block font-medium text-slate-900">{s.name}</span><span className="helper font-mono">{s.code}</span></td>
                    <td>
                      <input
                        className={`field h-10 w-28 text-base md:h-9 md:text-sm ${bad ? "border-rose-500" : ""}`}
                        type="number" inputMode="decimal" min={0} max={fm} step={0.5}
                        aria-label={`${s.name} ${tx("प्राप्ताङ्क", "marks")}`}
                        value={m}
                        onChange={(e) => setMark(s.id, { marks: e.target.value })}
                      />
                    </td>
                    <td>
                      <input className={`${INPUT} min-w-[12rem]`} value={marks[s.id]?.comment ?? ""} onChange={(e) => setMark(s.id, { comment: e.target.value })} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
