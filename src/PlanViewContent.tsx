import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import PlanField from "./PlanField";
import PlanStatusBadge from "./PlanStatusBadge";
import type { UnitDraft, LessonDraft, PlanStatus } from "../../hooks/usePlanning";

/** View मोडल: विवरण पढ्न मात्र, ठूलो अक्षरमा अनुकूल layout */

export function UnitView({ d, status, datePref }: { d: UnitDraft; status: PlanStatus; datePref: "bs" | "ad" }) {
  const { tx } = useT();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3"><PlanStatusBadge status={status} /><span className="helper num">LH {d.plannedLh}</span></div>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PlanField label={tx("सुरु मिति", "From")}><p className="body-text num">{d.startDate ? displayDate(d.startDate, datePref) : "—"}</p></PlanField>
        <PlanField label={tx("अन्त्य मिति", "To")}><p className="body-text num">{d.endDate ? displayDate(d.endDate, datePref) : "—"}</p></PlanField>
        <div className="sm:col-span-2"><PlanField label={tx("मुख्य विषयवस्तु", "Main topics")}><p className="body-text whitespace-pre-wrap">{d.topics || "—"}</p></PlanField></div>
        <div className="sm:col-span-2"><PlanField label={tx("शिक्षण विधि", "Teaching methods")}><p className="body-text whitespace-pre-wrap">{d.methods || "—"}</p></PlanField></div>
        <div className="sm:col-span-2"><PlanField label={tx("सामग्री", "Materials")}><p className="body-text whitespace-pre-wrap">{d.materials || "—"}</p></PlanField></div>
        <div className="sm:col-span-2"><PlanField label={tx("मूल्याङ्कन", "Assessment")}><p className="body-text whitespace-pre-wrap">{d.assessment || "—"}</p></PlanField></div>
      </dl>
    </div>
  );
}

export function LessonView({ d, status, steps, datePref }: { d: LessonDraft; status: PlanStatus; steps: string[]; datePref: "bs" | "ad" }) {
  const { tx } = useT();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3"><PlanStatusBadge status={status} /><span className="helper num">LH {d.lh}</span></div>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <PlanField label={tx("मिति", "Date")}><p className="body-text num">{displayDate(d.planDate, datePref)}</p></PlanField>
        <div className="sm:col-span-2"><PlanField label={tx("उद्देश्य", "Objectives")}><p className="body-text whitespace-pre-wrap">{d.objectives || "—"}</p></PlanField></div>
        <div className="sm:col-span-2">
          <PlanField label={tx("चरणहरू", "Steps")}>
            <ol className="body-text list-decimal space-y-1 pl-5">{steps.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </PlanField>
        </div>
        <div className="sm:col-span-2"><PlanField label={tx("सामग्री", "Resources")}><p className="body-text whitespace-pre-wrap">{d.resources || "—"}</p></PlanField></div>
        <div className="sm:col-span-2"><PlanField label={tx("मूल्याङ्कन", "Assessment")}><p className="body-text whitespace-pre-wrap">{d.assessment || "—"}</p></PlanField></div>
      </dl>
    </div>
  );
}
