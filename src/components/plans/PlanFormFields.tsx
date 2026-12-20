import { useState } from "react";
import { Plus, Trash2, Sparkles } from "lucide-react";
import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import PlanField from "./PlanField";
import FieldError from "../common/FieldError";
import type { UnitDraft, LessonDraft, UnitRow } from "../../hooks/usePlanning";
import { parseLessonSteps, serializeLessonSteps } from "../../lib/planSteps";
import { calculateUnitDateRange } from "../../lib/planScheduler";

/** एकाइ र पाठ योजनाका फारम फिल्डहरू (LH बाट विभागीय क्यालेन्डर अनुसार स्वतः मिति गणना सहित) */

const INPUT = "field text-base md:text-sm";
const AREA = `${INPUT} min-h-20 leading-relaxed`;

export function UnitFormFields({
  d,
  set,
  errors = {},
  offDates,
  weeklyOff = [6],
  defaultStartDate,
}: {
  d: UnitDraft;
  set: (nd: UnitDraft) => void;
  errors?: Record<string, string>;
  offDates?: Set<string>;
  weeklyOff?: number[];
  defaultStartDate?: string;
}) {
  const { tx } = useT();
  const [autoDate, setAutoDate] = useState(true);
  const [lastSkipped, setLastSkipped] = useState<number | null>(null);

  const applyAutoDates = (startIso: string, lh: number): { startDate: string; endDate: string } | null => {
    if (!autoDate || !offDates || !startIso || lh <= 0) return null;
    const calc = calculateUnitDateRange(startIso, lh, offDates, weeklyOff);
    setLastSkipped(calc.skippedDays);
    return { startDate: calc.startDate, endDate: calc.endDate };
  };

  const handleLhChange = (lh: number) => {
    const baseStart = d.startDate || defaultStartDate || "";
    const auto = applyAutoDates(baseStart, lh);
    if (auto) {
      set({ ...d, plannedLh: lh, startDate: auto.startDate, endDate: auto.endDate });
    } else {
      set({ ...d, plannedLh: lh });
    }
  };

  const handleStartChange = (iso: string) => {
    const auto = applyAutoDates(iso, d.plannedLh);
    if (auto) {
      set({ ...d, startDate: auto.startDate, endDate: auto.endDate });
    } else {
      set({ ...d, startDate: iso });
    }
  };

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
        <input
          className={INPUT}
          type="number"
          min={0}
          step={0.5}
          inputMode="decimal"
          value={d.plannedLh}
          onChange={(e) => handleLhChange(Number(e.target.value))}
        />
        <FieldError code={errors.plannedLh} />
      </PlanField>

      <div className="flex flex-col justify-end pb-1">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs font-medium text-indigo-800 dark:border-indigo-500/40 dark:bg-indigo-950/40 dark:text-indigo-200">
          <input
            type="checkbox"
            checked={autoDate}
            onChange={(e) => {
              const checked = e.target.checked;
              setAutoDate(checked);
              if (checked && offDates && d.plannedLh > 0) {
                const baseStart = d.startDate || defaultStartDate || "";
                if (baseStart) {
                  const calc = calculateUnitDateRange(baseStart, d.plannedLh, offDates, weeklyOff);
                  setLastSkipped(calc.skippedDays);
                  set({ ...d, startDate: calc.startDate, endDate: calc.endDate });
                }
              }
            }}
            className="h-3.5 w-3.5 rounded border-indigo-300 text-indigo-600"
          />
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
          <span>{tx("LH र क्यालेन्डर अनुसार मिति स्वतः मिलाउने", "Auto-set dates from LH & calendar")}</span>
        </label>
        {autoDate && d.plannedLh > 0 && lastSkipped !== null && (
          <p className="mt-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {tx(`स्वतः गणना: ${Math.ceil(d.plannedLh)} शिक्षण दिन (${lastSkipped} बिदा/शनिबार कटाएर)`, `Auto-calculated: ${Math.ceil(d.plannedLh)} teaching days (${lastSkipped} off/holidays skipped)`)}
          </p>
        )}
      </div>

      <BsDateInput label={tx("सुरु मिति", "From")} value={d.startDate} onChange={handleStartChange} />
      <div>
        <BsDateInput label={tx("अन्त्य मिति", "To")} value={d.endDate} onChange={(iso) => set({ ...d, endDate: iso })} />
        <FieldError code={errors.endDate} />
      </div>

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
          <div key={i} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-3">
            <PlanField label={tx("समय / परिचय", "Time / motivation")}><input className={INPUT} value={row.time} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, time: e.target.value } : r))) })} /></PlanField>
            <PlanField label={tx("क्रियाकलाप", "Activity")}><input className={INPUT} value={row.activity} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, activity: e.target.value } : r))) })} /></PlanField>
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1"><PlanField label={tx("सिकाइ सिद्धान्त / मोडल", "Learning theory / model")}><input className={INPUT} value={row.theory} onChange={(e) => set({ ...d, steps: serializeLessonSteps(all.map((r, j) => (j === i ? { ...r, theory: e.target.value } : r))) })} /></PlanField></div>
              <button type="button" aria-label={tx("पङ्क्ति मेटाउनुहोस्", "Remove row")} onClick={() => set({ ...d, steps: serializeLessonSteps(all.filter((_, j) => j !== i)) })} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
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
