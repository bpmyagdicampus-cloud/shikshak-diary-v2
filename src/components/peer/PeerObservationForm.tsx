import type { ReactNode } from "react";
import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import { CRITERIA, MAX_SCORE, totalOf, percentOf, gradeOf } from "../../lib/peerScore";
import type { PeerForm } from "../../hooks/usePeerObservations";

/** सहकर्मी अवलोकन फारम: A (विवरण), B (१० मापदण्ड), C (सुझाव). Desktop तालिका, mobile मा कार्ड. */

const INPUT = "field min-h-[44px] text-base md:min-h-[40px] md:text-sm";
const AREA = `${INPUT} min-h-20 leading-relaxed`;

interface Props {
  f: PeerForm;
  set: (nf: PeerForm) => void;
  teachers: { id: string; name: string }[];
  observerName: string;
  errors: Record<string, string>;
  departments: string[];
  classes: string[];
  subjects: string[];
}

/** टाइप गर्न पनि मिल्ने, सूचीबाट पनि छान्न मिल्ने इनपुट (native datalist) */
function ComboField({ id, label, value, onChange, options, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; options: string[]; placeholder?: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">{label}</label>
      <input id={id} list={`${id}-list`} className={INPUT} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
      <datalist id={`${id}-list`}>
        {options.map((o) => <option key={o} value={o} />)}
      </datalist>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 block text-sm font-medium text-slate-700">{label}</div>
      {children}
    </div>
  );
}

function SectionHead({ title }: { title: string }) {
  return <h3 className="border-b border-slate-200 pb-2 text-base font-semibold text-slate-900">{title}</h3>;
}

function ScoreButtons({ value, onPick, label }: { value: number; onPick: (v: number) => void; label: string }) {
  return (
    <div className="flex gap-1.5" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((v) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onPick(v)}
          className={`h-11 w-11 rounded-lg border text-sm font-semibold num md:h-9 md:w-9 ${value === v ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>
          {v}
        </button>
      ))}
    </div>
  );
}

export default function PeerObservationForm({ f, set, teachers, observerName, errors, departments, classes, subjects }: Props) {
  const { tx, lang } = useT();
  const total = totalOf(f.scores);
  const pct = percentOf(total);
  const grade = gradeOf(pct);
  const setScore = (i: number, v: number) => set({ ...f, scores: f.scores.map((x, j) => (j === i ? v : x)) });
  const crit = (i: number) => (lang === "ne" ? CRITERIA[i].ne : CRITERIA[i].en);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{tx("मायाग्दी बहुमुखी क्याम्पस, बेनी, मायाग्दी", "Myagdi Multiple Campus, Beni, Myagdi")}</p>
          <h2 className="mt-1 text-lg font-bold text-slate-900">{tx("सहकर्मी शिक्षण अवलोकन फारम", "Peer Teaching Observation Form")}</h2>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-right">
          <p className="helper">{tx("जम्मा अंक", "Total score")}</p>
          <p className="text-xl font-bold num">{total} <span className="text-sm font-normal text-slate-500">/ {MAX_SCORE}</span></p>
          <p className="helper num">{pct}% · {tx("ग्रेड", "Grade")} <b className="text-slate-900">{grade}</b></p>
        </div>
      </div>

      {/* A */}
      <section className="space-y-4">
        <SectionHead title={tx("खण्ड क: सामान्य विवरण", "Section A: General information")} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Field label={tx("शिक्षकको नाम *", "Teacher observed *")}>
            <select className={INPUT} value={f.observedId} onChange={(e) => set({ ...f, observedId: e.target.value })} aria-invalid={!!errors.observedId}>
              <option value="">{tx("शिक्षक छान्नुहोस्", "Select teacher")}</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <FieldError code={errors.observedId} />
          </Field>
          <Field label={tx("अवलोकनकर्ताको नाम", "Observer name")}>
            <input className={`${INPUT} bg-slate-50`} value={observerName} readOnly />
          </Field>
          <ComboField id="peer-dept" label={tx("विभाग", "Department")} value={f.department} onChange={(v) => set({ ...f, department: v })} options={departments} placeholder={tx("छान्नुहोस् वा टाइप गर्नुहोस्", "Select or type")} />
          <ComboField id="peer-class" label={tx("कक्षा / तह *", "Class / level *")} value={f.classLevel} onChange={(v) => set({ ...f, classLevel: v })} options={classes} placeholder={tx("जस्तै: BBS 1st Year", "e.g. BBS 1st Year")} />
          <ComboField id="peer-subject" label={tx("विषय", "Subject")} value={f.subject} onChange={(v) => set({ ...f, subject: v })} options={subjects} placeholder={tx("छान्नुहोस् वा टाइप गर्नुहोस्", "Select or type")} />
          <Field label={tx("पाठको शीर्षक *", "Topic *")}>
            <input className={INPUT} aria-invalid={!!errors.topic} placeholder={tx("जस्तै: Concept and Meaning of Research", "e.g. Concept and Meaning of Research")} value={f.topic} onChange={(e) => set({ ...f, topic: e.target.value })} />
            <FieldError code={errors.topic} />
          </Field>
          <div><BsDateInput label={tx("अवलोकन मिति (BS) *", "Observation date (BS) *")} value={f.date} onChange={(iso) => set({ ...f, date: iso })} /><FieldError code={errors.date} /></div>
          <Field label={tx("समय / अवधि", "Time / duration")}>
            <input className={INPUT} placeholder={tx("जस्तै: ४५ मिनेट", "e.g. 45 min")} value={f.duration} onChange={(e) => set({ ...f, duration: e.target.value })} />
          </Field>
          <Field label={tx("विद्यार्थी संख्या", "Number of students")}>
            <input className={INPUT} type="number" min={0} inputMode="numeric" value={f.studentsCount} onChange={(e) => set({ ...f, studentsCount: Number(e.target.value) })} />
          </Field>
        </div>
      </section>

      {/* B */}
      <section className="space-y-4">
        <SectionHead title={tx("खण्ड ख: कक्षा अवलोकन", "Section B: Classroom observation")} />
        <p className="helper">{tx("प्रत्येक सूचकमा १ देखि ५ सम्म उपयुक्त अंक दिनुहोस् (५ = उत्कृष्ट, ४ = धेरै राम्रो, ३ = राम्रो, २ = सन्तोषजनक, १ = सुधार आवश्यक)।", "Score each criterion from 1 to 5 (5 = excellent, 4 = very good, 3 = good, 2 = satisfactory, 1 = needs improvement).")}</p>

        {/* Desktop तालिका */}
        <div className="hidden overflow-hidden rounded-xl border border-slate-200 md:block">
          <table className="tbl">
            <thead>
              <tr>
                <th className="w-14 text-center">{tx("क्र.स.", "S.N.")}</th>
                <th>{tx("सूचक", "Observation criteria")}</th>
                <th className="w-64 text-center">{tx("अंक छनोट (1–5)", "Score (1–5)")}</th>
                <th className="w-24 text-center">{tx("प्राप्ताङ्क", "Marks")}</th>
              </tr>
            </thead>
            <tbody>
              {CRITERIA.map((c, i) => (
                <tr key={i}>
                  <td className="text-center num">{i + 1}</td>
                  <td><p className="font-medium text-slate-900">{lang === "ne" ? c.ne : c.en}</p><p className="helper">{lang === "ne" ? c.en : c.ne}</p></td>
                  <td><div className="flex justify-center"><ScoreButtons value={f.scores[i]} onPick={(v) => setScore(i, v)} label={crit(i)} /></div></td>
                  <td className="text-center text-base font-semibold num">{f.scores[i]}</td>
                </tr>
              ))}
              <tr className="bg-slate-50">
                <td colSpan={2} className="text-right font-semibold">{tx("जम्मा प्राप्ताङ्क", "Total marks")}</td>
                <td className="text-center font-semibold num">{pct}% · {grade}</td>
                <td className="text-center text-base font-bold num">{total}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Mobile कार्ड */}
        <ul className="space-y-3 md:hidden">
          {CRITERIA.map((c, i) => (
            <li key={i} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-slate-900"><span className="num">{i + 1}.</span> {lang === "ne" ? c.ne : c.en}</p>
                <span className="shrink-0 text-base font-semibold num">{f.scores[i]}</span>
              </div>
              <p className="helper mt-0.5">{lang === "ne" ? c.en : c.ne}</p>
              <div className="mt-3"><ScoreButtons value={f.scores[i]} onPick={(v) => setScore(i, v)} label={crit(i)} /></div>
            </li>
          ))}
        </ul>
        <FieldError code={errors.scores} />
      </section>

      {/* C */}
      <section className="space-y-4">
        <SectionHead title={tx("खण्ड ग: प्रतिक्रिया र सुझाव", "Section C: Feedback and suggestions")} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label={tx("पाठका बलियो पक्षहरू", "Strengths of the lesson")}><textarea className={AREA} value={f.strengths} onChange={(e) => set({ ...f, strengths: e.target.value })} /></Field>
          <Field label={tx("सुधार गर्नुपर्ने क्षेत्र", "Areas for improvement")}><textarea className={AREA} value={f.improvements} onChange={(e) => set({ ...f, improvements: e.target.value })} /></Field>
          <Field label={tx("सुधारका लागि सुझाव", "Suggestions for improvement")}><textarea className={AREA} value={f.suggestions} onChange={(e) => set({ ...f, suggestions: e.target.value })} /></Field>
          <Field label={tx("समग्र टिप्पणी", "Overall remarks")}><textarea className={AREA} value={f.overallRemarks} onChange={(e) => set({ ...f, overallRemarks: e.target.value })} /></Field>
        </div>
      </section>
    </div>
  );
}
