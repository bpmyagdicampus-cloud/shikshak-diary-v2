import { useState } from "react";
import { useT } from "../../lib/i18n";
import BsDateInput from "../common/BsDateInput";
import FieldError from "../common/FieldError";
import FieldHint from "../common/FieldHint";
import PlanField from "../plans/PlanField";
import type { ActivityDraft } from "../../hooks/useTeachingActivities";
import { MAX_PDF_BYTES } from "../../hooks/useTeachingActivities";
import type { ActCategory } from "../../hooks/useActivityCategories";
import { unitLabel } from "../../hooks/useTeachingActivities";

/** शिक्षणबाहेक गतिविधि फारम: category, मिति, शीर्षक, विवरण, संख्या/घण्टा, PDF प्रमाण */

const INPUT = "field text-base md:text-sm";

interface Props {
  d: ActivityDraft;
  setD: (d: ActivityDraft) => void;
  categories: ActCategory[];
  file: File | null;
  setFile: (f: File | null) => void;
  currentFileName: string | null;
  errors: Record<string, string>;
}

export default function ActivityForm({ d, setD, categories, file, setFile, currentFileName, errors }: Props) {
  const { tx, pick } = useT();
  const [fileErr, setFileErr] = useState<string | null>(null);
  const cat = categories.find((c) => c.id === d.categoryId);

  const pickFile = (f: File | null) => {
    setFileErr(null);
    if (!f) return setFile(null);
    if (f.type !== "application/pdf") { setFileErr(tx("PDF फाइल मात्र छान्नुहोस्।", "Choose a PDF file only.")); return; }
    if (f.size > MAX_PDF_BYTES) { setFileErr(tx("फाइल ५ MB भन्दा सानो हुनुपर्छ।", "The file must be under 5 MB.")); return; }
    setFile(f);
  };

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div><BsDateInput label={tx("मिति *", "Date *")} value={d.date} onChange={(iso) => setD({ ...d, date: iso })} /><FieldError code={errors.date} /></div>
      <PlanField label={tx("गतिविधिको प्रकार *", "Category *")}>
        <select className={INPUT} value={d.categoryId} onChange={(e) => setD({ ...d, categoryId: e.target.value })}>
          <option value="">{tx("छान्नुहोस्", "Select")}</option>
          {categories.filter((c) => c.isActive || c.id === d.categoryId).map((c) => (
            <option key={c.id} value={c.id}>{pick(c.nameNe, c.nameEn)}</option>
          ))}
        </select>
        <FieldError code={errors.categoryId} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("शीर्षक *", "Title *")}>
          <input className={INPUT} aria-invalid={!!errors.title} placeholder={tx("जस्तै: Journal article: Financial Reporting in Nepal", "e.g. Journal article: Financial reporting in Nepal")} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        </PlanField>
        <FieldError code={errors.title} />
      </div>
      <PlanField label={cat ? `${tx("संख्या / घण्टा", "Quantity / hours")} (${unitLabel(cat, tx)}) *` : tx("संख्या / घण्टा *", "Quantity / hours *")}>
        <input className={INPUT} type="number" min={0} step={0.5} inputMode="decimal" value={d.quantity} onChange={(e) => setD({ ...d, quantity: Number(e.target.value) })} />
        <FieldHint text={cat?.unit === "hours" ? tx("घण्टामा लेख्नुहोस्, जस्तै 1.5", "Enter hours, e.g. 1.5") : tx("संख्या लेख्नुहोस्, जस्तै 1", "Enter a count, e.g. 1")} />
        <FieldError code={errors.quantity} />
      </PlanField>
      <div className="sm:col-span-2">
        <PlanField label={tx("विवरण / परिणाम", "Details / outcome")}>
          <textarea className={`${INPUT} min-h-20 leading-relaxed`} placeholder={tx("कहाँ, कसरी, के उपलब्धि भयो लेख्नुहोस्।", "Where, how, and what was achieved.")} value={d.details} onChange={(e) => setD({ ...d, details: e.target.value })} />
        </PlanField>
      </div>
      <div className="sm:col-span-2 space-y-2">
        <PlanField label={tx("प्रमाण (PDF, अधिकतम ५ MB)", "Evidence (PDF, max 5 MB)")}>
          <input type="file" accept="application/pdf" className="block w-full text-sm text-slate-700 file:mr-3 file:min-h-[44px] file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:text-sm file:font-medium md:file:min-h-[40px]"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)} />
        </PlanField>
        {file && <p className="helper">{tx("नयाँ फाइल", "New file")}: {file.name}</p>}
        {!file && currentFileName && <p className="helper">{tx("हालको प्रमाण", "Current evidence")}: {currentFileName}</p>}
        {fileErr && <p role="alert" className="text-xs text-rose-600">{fileErr}</p>}
        <FieldHint text={tx("प्रमाणपत्र, प्रकाशनको पहिलो पृष्ठ, वा कार्यक्रमको सूचना PDF मा अपलोड गर्नुहोस्।", "Upload a certificate, the first page of a publication, or an event notice as PDF.")} />
      </div>
    </div>
  );
}
