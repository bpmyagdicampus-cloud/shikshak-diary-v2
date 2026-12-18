import { useState } from "react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import type { ActCategory, ActUnit } from "../../hooks/useActivityCategories";

/** Category व्यवस्थापन (Admin/HOD): थप्ने, नाम, एकाइ (संख्या/घण्टा), सक्रिय/निष्क्रिय, मेटाउने (system बाहेक) */

interface Props {
  items: ActCategory[];
  onAdd: (ne: string, en: string, unit: ActUnit) => Promise<string | null>;
  onUpdate: (id: string, patch: { name_ne?: string; name_en?: string; unit?: ActUnit; is_active?: boolean }) => Promise<string | null>;
  onRemove: (id: string) => Promise<string | null>;
  onClose: () => void;
  onNotify: (m: string | null) => void;
}

const INPUT = "field h-10 text-base md:h-9 md:text-sm";

export default function CategoryManager({ items, onAdd, onUpdate, onRemove, onClose, onNotify }: Props) {
  const { tx } = useT();
  const [ne, setNe] = useState("");
  const [en, setEn] = useState("");
  const [unit, setUnit] = useState<ActUnit>("count");

  const body = (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_8rem_auto] sm:items-end">
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("नेपाली नाम", "Nepali name")}</label><input className={INPUT} value={ne} onChange={(e) => setNe(e.target.value)} placeholder={tx("जस्तै: जर्नल लेख", "e.g. जर्नल लेख")} /></div>
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("English name", "English name")}</label><input className={INPUT} value={en} onChange={(e) => setEn(e.target.value)} placeholder="e.g. Journal article" /></div>
        <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("एकाइ", "Unit")}</label>
          <select className={INPUT} value={unit} onChange={(e) => setUnit(e.target.value as ActUnit)}><option value="count">{tx("संख्या", "Count")}</option><option value="hours">{tx("घण्टा", "Hours")}</option></select></div>
        <button type="button" className="btn" disabled={!ne.trim() || !en.trim()}
          onClick={() => void onAdd(ne, en, unit).then((e) => { onNotify(e); if (!e) { setNe(""); setEn(""); } })}>{tx("थप्नुहोस्", "Add")}</button>
      </div>
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {items.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className={`card-title truncate ${c.isActive ? "" : "text-slate-400 line-through"}`}>{c.nameNe} · {c.nameEn}</p>
              <p className="helper">{c.unit === "hours" ? tx("घण्टा", "Hours") : tx("संख्या", "Count")}{c.isSystem ? ` · ${tx("system", "system")}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost min-h-[40px]" onClick={() => void onUpdate(c.id, { is_active: !c.isActive }).then(onNotify)}>
                {c.isActive ? tx("निष्क्रिय", "Deactivate") : tx("सक्रिय", "Activate")}
              </button>
              <button type="button" className="btn-ghost min-h-[40px]" onClick={() => void onUpdate(c.id, { unit: c.unit === "hours" ? "count" : "hours" }).then(onNotify)}>
                {c.unit === "hours" ? tx("संख्या बनाउनुहोस्", "Make count") : tx("घण्टा बनाउनुहोस्", "Make hours")}
              </button>
              {!c.isSystem && (
                <button type="button" className="btn-ghost min-h-[40px] text-rose-600" onClick={() => { if (confirm(tx("यो category मेटाउने?", "Delete this category?"))) void onRemove(c.id).then(onNotify); }}>
                  {tx("मेटाउनुहोस्", "Delete")}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );

  return <RecordModal open title={tx("गतिविधि प्रकार व्यवस्थापन", "Activity categories")} onClose={onClose} viewContent={body} />;
}
