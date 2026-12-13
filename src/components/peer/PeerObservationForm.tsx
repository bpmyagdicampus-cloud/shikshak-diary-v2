import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import FieldHint from "../common/FieldHint";
import PlanField from "../plans/PlanField";
import { CRITERIA, MAX_SCORE, totalOf, percentOf, gradeOf } from "../../lib/peerScore";
import type { PeerForm } from "../../hooks/usePeerObservations";

/** सहकर्मी अवलोकन फारम: A (सामान्य विवरण), B (१० मापदण्ड, १–५), C (प्रतिक्रिया र सुझाव) */

const INPUT = "field text-base md:text-sm";
const AREA = `${INPUT} min-h-20 leading-relaxed`;

interface Props {
  f: PeerForm;
  set: (nf: PeerForm) => void;
  teachers: { id: string; name: string }[];
  observerName: string;
  errors: Record<string, string>;
}

export default function PeerObservationForm({ f, set, teachers, observerName, errors }: Props) {
  const { tx, lang } = useT();
  const total = totalOf(f.scores);
  const pct = percentOf(total);
  const grade = gradeOf(pct);
  const setScore = (i: number, v: number) => set({ ...f, scores: f.scores.map((x, j) => (j === i ? v : x)) });

  return (
    <div className="space-y-8">
      {/* A */}
      <section className="space-y-4">
        <h3 className="card-title">{tx("क. सामान्य विवरण", "A. General information")}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PlanField label={tx("अवलोकित शिक्षकको नाम *", "Teacher observed *")}>
            <select className={INPUT} value={f.observedId} onChange={(e) => set({ ...f, observedId: e.target.value })}>
              <option value="">{tx("शिक्षक छान्नुहोस्", "Select teacher")}</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <FieldError code={errors.observedId} />
          </PlanField>
          <PlanField label={tx("अवलोकनकर्ताको नाम", "Observer name")}>
            <input className={`${INPUT} bg-slate-50`} value={observerName} readOnly />
          </PlanField>
          <PlanField label={tx("विभाग", "Department")}>
            <input className={INPUT} value={f.department} onChange={(e) => set({ ...f, department: e.target.value })} />
          </PlanField>
          <PlanField label={tx("कक्षा / तह", "Class / level")}>
            <input className={INPUT} placeholder={tx("जस्तै: BBS 1st year / MBS III", "e.g. BBS 1st year / MBS III")} value={f.classLevel} onChange={(e) => set({ ...f, classLevel: e.target.value })} />
          </PlanField>
          <PlanField label={tx("विषय", "Subject")}>
            <input className={INPUT} value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })} />
          </PlanField>
          <PlanField label={tx("पाठको विषय *", "Topic *")}>
            <input className={INPUT} aria-invalid={!!errors.topic} placeholder={tx("जस्तै: Concept and Meaning of Research", "e.g. Concept and Meaning of Research")} value={f.topic} onChange={(e) => set({ ...f, topic: e.target.value })} />
            <FieldError code={errors.topic} />
          </PlanField>
          <div><BsDateInput label={tx("अवलोकन मिति (BS) *", "Observation date (BS) *")} value={f.date} onChange={(iso) => set({ ...f, date: iso })} /><FieldError code={errors.date} /></div>
          <PlanField label={tx("समय / अवधि", "Time / duration")}>
            <input className={INPUT} placeholder={tx("जस्तै: ५५ मिनेट", "e.g. 55 min")} value={f.duration} onChange={(e) => set({ ...f, duration: e.target.value })} />
          </PlanField>
          <PlanField label={tx("विद्यार्थी संख्या", "Number of students")}>
            <input className={INPUT} type="number" min={0} inputMode="numeric" value={f.studentsCount} onChange={(e) => set({ ...f, studentsCount: Number(e.target.value) })} />
          </PlanField>
        </div>
      </section>

      {/* B */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="card-title">{tx("ख. कक्षा अवलोकन (१ = कमजोर, ५ = उत्कृष्ट)", "B. Classroom observation (1 = weak, 5 = excellent)")}</h3>
          <div className="rounded-lg bg-brand-soft px-3 py-1.5 text-sm font-semibold text-brand num">
            {tx("जम्मा", "Total")}: {total} / {MAX_SCORE} · {pct}% · {tx("ग्रेड", "Grade")} {grade}
          </div>
        </div>
        <div className="space-y-3">
          {CRITERIA.map((c, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <p className="body-text font-medium text-slate-900"><span className="num">{i + 1}.</span> {lang === "ne" ? c.ne : c.en}</p>
              <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label={lang === "ne" ? c.ne : c.en}>
                {[1, 2, 3, 4, 5].map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={f.scores[i] === v} onClick={() => setScore(i, v)}
                    className={`h-11 w-11 rounded-lg border text-sm font-semibold num md:h-10 md:w-10 ${f.scores[i] === v ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
                    {v}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <FieldError code={errors.scores} />
      </section>

      {/* C */}
      <section className="space-y-4 border-t border-slate-200 pt-6">
        <h3 className="card-title">{tx("ग. प्रतिक्रिया र सुझाव", "C. Feedback and suggestions")}</h3>
        <div className="grid grid-cols-1 gap-4">
          <PlanField label={tx("पाठका बलियो पक्षहरू", "Strengths of the lesson")}><textarea className={AREA} value={f.strengths} onChange={(e) => set({ ...f, strengths: e.target.value })} /></PlanField>
          <PlanField label={tx("सुधार गर्नुपर्ने क्षेत्र", "Areas for improvement")}><textarea className={AREA} value={f.improvements} onChange={(e) => set({ ...f, improvements: e.target.value })} /></PlanField>
          <PlanField label={tx("सुधारका लागि सुझाव", "Suggestions for improvement")}>
            <textarea className={AREA} value={f.suggestions} onChange={(e) => set({ ...f, suggestions: e.target.value })} />
            <FieldHint text={tx("व्यावहारिक र सानो कदमका सुझाव दिनुहोस्।", "Give practical, small-step suggestions.")} />
          </PlanField>
          <PlanField label={tx("समग्र टिप्पणी", "Overall remarks")}><textarea className={AREA} value={f.overallRemarks} onChange={(e) => set({ ...f, overallRemarks: e.target.value })} /></PlanField>
        </div>
      </section>
    </div>
  );
}
