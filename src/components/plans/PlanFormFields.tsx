import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import PlanField from "./PlanField";
import FieldError from "../common/FieldError";
import type { UnitDraft, LessonDraft, UnitRow } from "../../hooks/usePlanning";

/** एकाइ र पाठ योजनाका फारम फिल्डहरू (modal भित्र प्रयोग हुने) */

const INPUT = "field text-base md:text-sm";
const AREA = `${INPUT} min-h-20 leading-relaxed`;

export function UnitFormFields({ d, set, errors = {} }: { d: UnitDraft; set: (nd: UnitDraft) => void; errors?: Record<string, string> }) {
  const { tx } = useT();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <PlanField label={tx("एकाइको नाम *", "Unit name *")}>
          <input className={INPUT} value={d.title} aria-invalid={!!errors.title} onChange={(e) => set({ ...d, title: e.target.value })} />
          <FieldError code={errors.title} />
        </PlanField>
      </div>
      <div className="sm:col-span-2">
        <PlanField label={tx("मुख्य विषयवस्तु", "Main topics")}>
          <textarea className={AREA} value={d.topics} onChange={(e) => set({ ...d, topics: e.target.value })} />
        </PlanField>
      </div>
      <PlanField label={tx("पढाउने घण्टा (LH)", "Lecture hours (LH)")}>
        <input className={INPUT} type="number" min={0} step={0.5} inputMode="decimal" value={d.plannedLh} onChange={(e) => set({ ...d, plannedLh: Number(e.target.value) })} />
        <FieldError code={errors.plannedLh} />
      </PlanField>
      <div className="hidden sm:block" />
      <BsDateInput label={tx("सुरु मिति", "From")} value={d.startDate} onChange={(iso) => set({ ...d, startDate: iso })} />
      <div><BsDateInput label={tx("अन्त्य मिति", "To")} value={d.endDate} onChange={(iso) => set({ ...d, endDate: iso })} /><FieldError code={errors.endDate} /></div>
      <div className="sm:col-span-2">
        <PlanField label={tx("शिक्षण विधि", "Teaching methods")}>
          <textarea className={AREA} value={d.methods} onChange={(e) => set({ ...d, methods: e.target.value })} />
        </PlanField>
      </div>
      <div className="sm:col-span-2">
        <PlanField label={tx("सामग्री", "Materials")}>
          <textarea className={AREA} value={d.materials} onChange={(e) => set({ ...d, materials: e.target.value })} />
        </PlanField>
      </div>
      <div className="sm:col-span-2">
        <PlanField label={tx("मूल्याङ्कन", "Assessment")}>
          <textarea className={AREA} value={d.assessment} onChange={(e) => set({ ...d, assessment: e.target.value })} />
        </PlanField>
      </div>
    </div>
  );
}

export function LessonFormFields({ d, set, units, errors = {} }: { d: LessonDraft; set: (nd: LessonDraft) => void; units: UnitRow[]; errors?: Record<string, string> }) {
  const { tx } = useT();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <PlanField label={tx("एकाइ (वैकल्पिक)", "Unit (optional)")}>
        <select className={INPUT} value={d.unitId} onChange={(e) => set({ ...d, unitId: e.target.value })}>
          <option value="">{tx("छान्नुहोस्", "Select")}</option>
          {units.map((u) => <option key={u.id} value={u.id}>{`${u.unitNo}: ${u.title}`}</option>)}
        </select>
      </PlanField>
      <BsDateInput label={tx("मिति", "Date")} value={d.planDate} onChange={(iso) => set({ ...d, planDate: iso })} />
      <div className="sm:col-span-2">
        <PlanField label={tx("पाठको शीर्षक *", "Lesson title *")}>
          <input className={INPUT} value={d.title} aria-invalid={!!errors.title} onChange={(e) => set({ ...d, title: e.target.value })} />
          <FieldError code={errors.title} />
        </PlanField>
      </div>
      <PlanField label="LH">
        <input className={INPUT} type="number" min={0.5} max={12} step={0.5} inputMode="decimal" value={d.lh} onChange={(e) => set({ ...d, lh: Number(e.target.value) })} />
        <FieldError code={errors.lh} />
      </PlanField>
      <PlanField label={tx("उद्देश्य", "Objectives")}>
        <textarea className={AREA} value={d.objectives} onChange={(e) => set({ ...d, objectives: e.target.value })} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("चरणहरू (प्रत्येक लाइनमा एउटा)", "Steps (one per line)")}>
          <textarea className={`${INPUT} min-h-24 leading-relaxed`} value={d.steps} onChange={(e) => set({ ...d, steps: e.target.value })} />
        </PlanField>
      </div>
      <PlanField label={tx("सामग्री", "Resources")}>
        <textarea className={AREA} value={d.resources} onChange={(e) => set({ ...d, resources: e.target.value })} />
      </PlanField>
      <PlanField label={tx("मूल्याङ्कन", "Assessment")}>
        <textarea className={AREA} value={d.assessment} onChange={(e) => set({ ...d, assessment: e.target.value })} />
      </PlanField>
    </div>
  );
}
