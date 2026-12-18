import { useState } from "react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import type { ActivityCategory } from "../../hooks/useActivities";

/** Category व्यवस्थापन (Admin/HOD): थप्ने, नाम, एकाइ (संख्या/घण्टा), सक्रिय/निष्क्रिय */

const INPUT = "field h-10 text-base md:h-9 md:text-sm";

interface Props {
  categories: ActivityCategory[];
  onAdd: (ne: string, en: string, unit: "count" | "hours") => Promise<string | null>;
  onUpdate: (id: string, patch: { name_ne?: string; name_en?: string; unit?: "count" | "hours"; is_active?: boolean }) => Promise<string | null>;
  onClose: () => void;
  onNotify: (m: string | null) => void;
}

export default function ActivityCategoryManager({ categories, onAdd, onUpdate, onClose, onNotify }: Props) {
  const { tx } = useT();
  const [ne, setNe] = useState("");
  const [en, setEn] = useState("");
  const [unit, setUnit] = useState<"count" | "hours">("count");

  const body = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("नेपाली नाम", "Nepali name")}</label><input className={INPUT} value={ne} onChange={(e) => setNe(e.target.value)} /></div>
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("English name", "English name")}</label><input className={INPUT} value={en} onChange={(e) => setEn(e.target.value)} /></div>
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("एकाइ", "Unit")}</label>
          <select className={INPUT} value={unit} onChange={(e) => setUnit(e.target.value as "count" | "hours")}>
            <option value="count">{tx("संख्या", "Count")}</option>
            <option value="hours">{tx("घण्टा", "Hours")}</option>
          </select>
        </div>
        <button type="button" className="btn" disabled={!ne.trim() || !en.trim()} onClick={() => void onAdd(ne, en, unit).then((e) => { onNotify(e); if (!e) { setNe(""); setEn(""); } })}>{tx("थप्नुहोस्", "Add")}</button>
      </div>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {categories.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className={`card-title truncate ${c.isActive ? "" : "text-slate-400 line-through"}`}>{c.nameNe} · {c.nameEn}</p>
              <p className="helper">{c.unit === "hours" ? tx("घण्टा", "Hours") : tx("संख्या", "Count")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-ghost min-h-[40px]" onClick={() => void onUpdate(c.id, { unit: c.unit === "count" ? "hours" : "count" }).then(onNotify)}>
                {tx("एकाइ बदल्नुहोस्", "Switch unit")}
              </button>
              <button type="button" className="btn-ghost min-h-[40px]" onClick={() => void onUpdate(c.id, { is_active: !c.isActive }).then(onNotify)}>
                {c.isActive ? tx("निष्क्रिय", "Deactivate") : tx("सक्रिय", "Activate")}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
  return <RecordModal open title={tx("Category व्यवस्थापन", "Manage categories")} onClose={onClose} viewContent={body} />;
}
