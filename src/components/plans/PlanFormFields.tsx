import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import PlanField from "./PlanField";
import FieldError from "../common/FieldError";
import type { UnitDraft, LessonDraft, UnitRow } from "../../hooks/usePlanning";
import { parseLessonSteps, serializeLessonSteps } from "../../lib/planSteps";
import { Plus, Trash2 } from "lucide-react";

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
      <div className="sm:col-span-2 space-y-3">
        <div className="card-title">{tx("शिक्षण चरणहरू", "Teaching steps")}</div>
        {parseLessonSteps(d.steps).map((row, i, all) => (
          <div key={i} className="rounded-lg border border-slate-200 p-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <PlanField label={tx("समय / परिचय", "Time / motivation")}><input className={INPUT} value={row.time} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, time: e.target.value } : r))) })} /></PlanField>
            <PlanField label={tx("क्रियाकलाप", "Activity")}><input className={INPUT} value={row.activity} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, activity: e.target.value } : r))) })} /></PlanField>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1"><PlanField label={tx("सिकाइ सिद्धान्त / मोडल", "Learning theory / model")}><input className={INPUT} value={row.theory} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, theory: e.target.value } : r))) })} /></PlanField></div>
              <button type="button" aria-label={tx("पङ्क्ति मेटाउनुहोस्", "Remove row")} onClick={() => set({ ...d, steps: serializeLessonSteps(all.filter((_, j) => j !== i)) })} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        ))}
        <button type="button" onClick={() => set({ ...d, steps: serializeLessonSteps([...parseLessonSteps(d.steps), { time: "", activity: "", theory: "" }]) })} className="btn-ghost"><Plus className="h-4 w-4" aria-hidden="true" />{tx("पङ्क्ति थप्नुहोस्", "Add row")}</button>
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
