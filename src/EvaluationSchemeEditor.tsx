import { Plus, Trash2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { validateWeights } from "../../lib/evaluation";
import type { AssessType } from "../../hooks/useAssessmentTypes";
import type { SchemePart } from "../../hooks/useEvaluation";

/** मूल्याङ्कन योजना सम्पादक: पूर्णाङ्क, भागहरू (प्रकार + भार), जम्मा जाँच */

interface Props {
  fullMarks: number;
  parts: SchemePart[];
  types: AssessType[];
  onChange: (fullMarks: number, parts: SchemePart[]) => void;
  onSave: () => void;
  busy: boolean;
}

const INPUT = "field h-10 text-base md:h-9 md:text-sm";

export default function EvaluationSchemeEditor({ fullMarks, parts, types, onChange, onSave, busy }: Props) {
  const { tx } = useT();
  const sum = parts.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  const err = validateWeights(parts, fullMarks);
  const label = (code: string) => {
    const t = types.find((x) => x.code === code);
    return t ? tx(t.nameNe, t.nameEn) : code;
  };
  const available = types.filter((t) => t.isActive);

  return (
    <div className="space-y-4">
      <div className="max-w-xs">
        <label className="mb-1.5 block text-sm font-medium text-slate-700" htmlFor="eval-fm">{tx("पूर्णाङ्क", "Full marks")}</label>
        <input id="eval-fm" className={INPUT} type="number" min={1} step={1} inputMode="numeric" value={fullMarks} onChange={(e) => onChange(Number(e.target.value), parts)} />
      </div>

      <div className="space-y-2">
        {parts.map((p, i) => (
          <div key={i} className="grid grid-cols-[1fr_7rem_auto] items-center gap-2">
            <select className={INPUT} value={p.typeCode} aria-label={tx("प्रकार", "Type")}
              onChange={(e) => onChange(fullMarks, parts.map((x, j) => (j === i ? { ...x, typeCode: e.target.value } : x)))}>
              {available.map((t) => <option key={t.code} value={t.code}>{tx(t.nameNe, t.nameEn)}</option>)}
              {!available.some((t) => t.code === p.typeCode) && <option value={p.typeCode}>{label(p.typeCode)}</option>}
            </select>
            <input className={INPUT} type="number" min={0.5} step={0.5} inputMode="decimal" aria-label={tx("भार", "Weight")} value={p.weight}
              onChange={(e) => onChange(fullMarks, parts.map((x, j) => (j === i ? { ...x, weight: Number(e.target.value) } : x)))} />
            <button type="button" aria-label={tx("भाग हटाउनुहोस्", "Remove part")} onClick={() => onChange(fullMarks, parts.filter((_, j) => j !== i))}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 md:h-10 md:w-10">
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className="btn-ghost" onClick={() => onChange(fullMarks, [...parts, { typeCode: available[0]?.code ?? "", weight: 1 }])}>
          <Plus className="h-4 w-4" aria-hidden="true" />{tx("भाग थप्नुहोस्", "Add part")}
        </button>
        <p className={`text-sm font-medium num ${err ? "text-rose-600" : "text-emerald-700"}`}>
          {tx("जम्मा भार", "Total weight")}: {sum} / {fullMarks} {err ? "✗" : "✓"}
        </p>
        <button type="button" className="btn" disabled={busy || !!err} onClick={onSave}>{tx("योजना सेभ गर्नुहोस्", "Save scheme")}</button>
      </div>
      {err && <p className="helper text-rose-600">{tx("भारको जम्मा पूर्णाङ्कसँग बराबर हुनुपर्छ।", "Total weight must equal the full marks.")}</p>}
    </div>
  );
}
