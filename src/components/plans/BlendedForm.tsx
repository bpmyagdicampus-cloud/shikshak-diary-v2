import type { ReactNode } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import PlanField from "./PlanField";
import type { BlendedDraft, BlendedStep } from "../../hooks/useBlendedPlans";
import type { UnitRow } from "../../hooks/usePlanning";

/** Blended lesson plan फारम: पुरानो प्रणालीको खण्ड अनुसार (१–८) */

const INPUT = "field text-base md:text-sm";
const AREA = `${INPUT} min-h-20 leading-relaxed`;

interface Props {
  d: BlendedDraft;
  set: (nd: BlendedDraft) => void;
  units: UnitRow[];
  errors?: Record<string, string>;
}

function Section({ no, title, children }: { no: string; title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-t border-slate-200 pt-5 first:border-t-0 first:pt-0">
      <h3 className="card-title">{no}. {title}</h3>
      {children}
    </section>
  );
}

export default function BlendedForm({ d, set, units, errors = {} }: Props) {
  const { tx } = useT();
  const steps = d.steps;
  const setStep = (i: number, patch: Partial<BlendedStep>) =>
    set({ ...d, steps: steps.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });
  const addStep = () => set({ ...d, steps: [...steps, { time: "", teacher: "", student: "", method: "" }] });
  const delStep = (i: number) => set({ ...d, steps: steps.length > 1 ? steps.filter((_, idx) => idx !== i) : steps });

  return (
    <div className="space-y-5">
      <Section no="1" title={tx("आधारभूत विवरण", "Basic information")}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <PlanField label={tx("एकाइ (वैकल्पिक)", "Unit (optional)")}>
            <select className={INPUT} value={d.unitId ?? ""} onChange={(e) => set({ ...d, unitId: e.target.value || null })}>
              <option value="">{tx("छान्नुहोस्", "Select")}</option>
              {units.map((u) => <option key={u.id} value={u.id}>{`${u.unitNo}: ${u.title}`}</option>)}
            </select>
          </PlanField>
          <div><BsDateInput label={tx("मिति", "Date")} value={d.planDate} onChange={(iso) => set({ ...d, planDate: iso })} /><FieldError code={errors.planDate} /></div>
          <div className="sm:col-span-2">
            <PlanField label={tx("पाठको विषय *", "Lesson topic *")}>
              <input className={INPUT} aria-invalid={!!errors.title} value={d.title} onChange={(e) => set({ ...d, title: e.target.value })} />
            </PlanField>
            <FieldError code={errors.title} />
          </div>
          <PlanField label={tx("शिक्षण अवधि", "Teaching duration")}>
            <input className={INPUT} placeholder={tx("जस्तै: ५५ मिनेट, १ लेक्चर घण्टा", "e.g. 55 mins, 1 lecture hour")} value={d.duration} onChange={(e) => set({ ...d, duration: e.target.value })} />
          </PlanField>
        </div>
      </Section>

      <Section no="2" title={tx("सिकाइ परिणाम", "Learning outcomes")}>
        <PlanField label={tx("पाठपछि विद्यार्थीले के जान्ने, बुझ्ने वा गर्न सक्ने?", "What will students know, explain or do after the lesson?")}>
          <textarea className={AREA} value={d.outcomes} onChange={(e) => set({ ...d, outcomes: e.target.value })} />
        </PlanField>
      </Section>

      <Section no="3" title={tx("कक्षा पूर्व सिकाइ", "Pre-class learning")}>
        <div className="grid grid-cols-1 gap-4">
          <PlanField label={tx("शिक्षकको गतिविधि", "Teacher's activities")}>
            <textarea className={AREA} value={d.preTeacher} onChange={(e) => set({ ...d, preTeacher: e.target.value })} />
          </PlanField>
          <PlanField label={tx("विद्यार्थीको गतिविधि", "Students' activities")}>
            <textarea className={AREA} value={d.preStudent} onChange={(e) => set({ ...d, preStudent: e.target.value })} />
          </PlanField>
          <PlanField label={tx("सिकाइ सामग्री", "Learning materials")}>
            <textarea className={AREA} value={d.preMaterials} onChange={(e) => set({ ...d, preMaterials: e.target.value })} />
          </PlanField>
        </div>
      </Section>

      <Section no="4" title={tx("कक्षा भित्रका क्रियाकलाप", "Face-to-face learning activities")}>
        <div className="space-y-3">
          {steps.map((s, i) => (
            <div key={i} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="helper num">#{i + 1}</span>
                <button type="button" onClick={() => delStep(i)} aria-label={tx("पङ्क्ति मेटाउनुहोस्", "Remove row")} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PlanField label={tx("समय", "Time")}><input className={INPUT} placeholder={tx("जस्तै: ०–५ मिनेट", "e.g. 0–5 min")} value={s.time} onChange={(e) => setStep(i, { time: e.target.value })} /></PlanField>
                <PlanField label={tx("विधि / सामग्री", "Method / materials")}><input className={INPUT} value={s.method} onChange={(e) => setStep(i, { method: e.target.value })} /></PlanField>
                <PlanField label={tx("शिक्षकको गतिविधि", "Teacher's activities")}><textarea className={AREA} value={s.teacher} onChange={(e) => setStep(i, { teacher: e.target.value })} /></PlanField>
                <PlanField label={tx("विद्यार्थीको गतिविधि", "Students' activities")}><textarea className={AREA} value={s.student} onChange={(e) => setStep(i, { student: e.target.value })} /></PlanField>
              </div>
            </div>
          ))}
          <button type="button" onClick={addStep} className="btn-ghost"><Plus className="h-4 w-4" aria-hidden="true" />{tx("पङ्क्ति थप्नुहोस्", "Add row")}</button>
        </div>
      </Section>

      <Section no="5" title={tx("कक्षा पछिको सिकाइ", "Post-class learning")}>
        <div className="grid grid-cols-1 gap-4">
          <PlanField label={tx("शिक्षकको गतिविधि", "Teacher's activities")}><textarea className={AREA} value={d.postTeacher} onChange={(e) => set({ ...d, postTeacher: e.target.value })} /></PlanField>
          <PlanField label={tx("विद्यार्थीको गतिविधि", "Students' activities")}><textarea className={AREA} value={d.postStudent} onChange={(e) => set({ ...d, postStudent: e.target.value })} /></PlanField>
          <PlanField label={tx("असाइनमेन्ट", "Assignment")}><textarea className={AREA} value={d.assignment} onChange={(e) => set({ ...d, assignment: e.target.value })} /></PlanField>
        </div>
      </Section>

      <Section no="6" title={tx("सिकाइ स्रोत र प्रविधि", "Learning resources & technology")}>
        <PlanField label={tx("स्रोत", "Resources")}><textarea className={AREA} value={d.resources} onChange={(e) => set({ ...d, resources: e.target.value })} /></PlanField>
      </Section>

      <Section no="7" title={tx("मूल्याङ्कन", "Assessment")}>
        <PlanField label={tx("मूल्याङ्कन विधि", "Assessment method")}><textarea className={AREA} value={d.assessment} onChange={(e) => set({ ...d, assessment: e.target.value })} /></PlanField>
      </Section>

      <Section no="8" title={tx("पृष्ठपोषण र सुधार", "Feedback & improvement")}>
        <div className="grid grid-cols-1 gap-4">
          <PlanField label={tx("के राम्रो भयो?", "What worked well?")}><textarea className={AREA} value={d.reflectionGood} onChange={(e) => set({ ...d, reflectionGood: e.target.value })} /></PlanField>
          <PlanField label={tx("अर्को पाठमा के सुधार्ने?", "What should be improved next lesson?")}><textarea className={AREA} value={d.reflectionImprove} onChange={(e) => set({ ...d, reflectionImprove: e.target.value })} /></PlanField>
        </div>
      </Section>
    </div>
  );
}
