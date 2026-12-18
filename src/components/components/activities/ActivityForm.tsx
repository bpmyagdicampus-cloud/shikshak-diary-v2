import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import PlanField from "../plans/PlanField";
import type { ActivityCategory, ActivityDraft } from "../../hooks/useActivities";

/** क्रियाकलाप फारम: मिति (BS), category (संख्या/घण्टा एकाइसहित), शीर्षक, विवरण */

const INPUT = "field text-base md:text-sm";

interface Props {
  d: ActivityDraft;
  setD: (d: ActivityDraft) => void;
  categories: ActivityCategory[];
  errors: Record<string, string>;
}

export default function ActivityForm({ d, setD, categories, errors }: Props) {
  const { tx, pick } = useT();
  const active = categories.filter((c) => c.isActive || c.id === d.categoryId);
  const selected = categories.find((c) => c.id === d.categoryId);
  const unitLabel = selected?.unit === "hours" ? tx("घण्टा", "hours") : tx("संख्या", "count");

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><BsDateInput label={tx("मिति (BS) *", "Date (BS) *")} value={d.date} onChange={(iso) => setD({ ...d, date: iso })} /><FieldError code={errors.date} /></div>
      <PlanField label={tx("Category *", "Category *")}>
        <select className={INPUT} value={d.categoryId} onChange={(e) => setD({ ...d, categoryId: e.target.value })}>
          <option value="">{tx("छान्नुहोस्", "Select")}</option>
          {active.map((c) => <option key={c.id} value={c.id}>{pick(c.nameNe, c.nameEn)} ({c.unit === "hours" ? tx("घण्टा", "hours") : tx("संख्या", "count")})</option>)}
        </select>
        <FieldError code={errors.categoryId} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("शीर्षक *", "Title *")}>
          <input className={INPUT} value={d.title} placeholder={tx("जस्तै: Journal of Management Studies मा लेख प्रकाशित", "e.g. Article published in Journal of Management Studies")} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </PlanField>
        <FieldError code={errors.title} />
      </div>
      <PlanField label={tx(`${unitLabel} *`, `${unitLabel === "घण्टा" ? "Hours" : "Count"} *`)}>
        <input className={INPUT} type="number" min={0.01} step={unitLabel === "घण्टा" ? 0.5 : 1} inputMode="decimal" value={d.quantity} onChange={(e) => setD({ ...d, quantity: Number(e.target.value) })} />
        <p className="helper mt-1.5">{selected?.unit === "hours" ? tx("कति घण्टा गरिएको हो लेख्नुहोस्।", "Enter how many hours.") : tx("कति वटा हो लेख्नुहोस्।", "Enter how many.")}</p>
        <FieldError code={errors.quantity} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("विवरण / परिणाम", "Details / outcome")}>
          <textarea className={`${INPUT} min-h-20 leading-relaxed`} value={d.details} placeholder={tx("थप विवरण वा परिणाम (वैकल्पिक)", "Optional details or outcome")} onChange={(e) => setD({ ...d, details: e.target.value })} />
        </PlanField>
      </div>
    </div>
  );
}
