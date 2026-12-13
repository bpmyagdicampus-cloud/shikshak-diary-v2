import { useState } from "react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import type { AssessType } from "../../hooks/useAssessmentTypes";

/** मूल्याङ्कन प्रकार व्यवस्थापन: थप्ने, नाम सम्पादन, सक्रिय/निष्क्रिय, र मेटाउने (system बाहेक) */

interface Props {
  types: AssessType[];
  canManage: boolean;
  onAdd: (ne: string, en: string) => Promise<string | null>;
  onUpdate: (id: string, patch: { name_ne?: string; name_en?: string; is_active?: boolean }) => Promise<string | null>;
  onRemove: (id: string) => Promise<string | null>;
  onClose: () => void;
  onNotify: (msg: string | null) => void;
}

const INPUT = "field h-10 text-base md:h-9 md:text-sm";

export default function AssessmentTypeManager({ types, canManage, onAdd, onUpdate, onRemove, onClose, onNotify }: Props) {
  const { tx } = useT();
  const [ne, setNe] = useState("");
  const [en, setEn] = useState("");

  const run = async (p: Promise<string | null>) => onNotify(await p);

  const body = (
    <div className="space-y-4">
      {canManage && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("नेपाली नाम", "Nepali name")}</label><input className={INPUT} value={ne} onChange={(e) => setNe(e.target.value)} /></div>
          <div><label className="mb-1.5 block text-sm font-medium text-slate-700">{tx("English name", "English name")}</label><input className={INPUT} value={en} onChange={(e) => setEn(e.target.value)} /></div>
          <button type="button" className="btn" disabled={!ne.trim() || !en.trim()}
            onClick={() => void run(onAdd(ne, en).then((e) => { if (!e) { setNe(""); setEn(""); } return e; }))}>
            {tx("थप्नुहोस्", "Add")}
          </button>
        </div>
      )}
      <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {types.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
            <div className="min-w-0">
              <p className={`card-title truncate ${t.isActive ? "" : "text-slate-400 line-through"}`}>{t.nameNe} · {t.nameEn}</p>
              {t.isSystem && <span className="badge badge-neutral mt-1">{tx("system", "system")}</span>}
            </div>
            {canManage && (
              <div className="flex gap-2">
                <button type="button" className="btn-ghost min-h-[40px]" onClick={() => void run(onUpdate(t.id, { is_active: !t.isActive }))}>
                  {t.isActive ? tx("निष्क्रिय", "Deactivate") : tx("सक्रिय", "Activate")}
                </button>
                {!t.isSystem && (
                  <button type="button" className="btn-ghost min-h-[40px] text-rose-600" onClick={() => { if (confirm(tx("यो प्रकार मेटाउने?", "Delete this type?"))) void run(onRemove(t.id)); }}>
                    {tx("मेटाउनुहोस्", "Delete")}
                  </button>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );

  return <RecordModal open title={tx("मूल्याङ्कन प्रकार व्यवस्थापन", "Assessment types")} onClose={onClose} viewContent={body} />;
}
