import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../lib/store";
import { usePlanSignatories } from "../../hooks/usePlanSignatories";
import { toast } from "sonner";
import { Printer, FileSpreadsheet, FileText, Send, Settings2 } from "lucide-react";
import { useT } from "../../lib/i18n";
import { ReportLetterhead } from "../reports/ReportLetterhead";
import { useAuth } from "../../lib/auth";
import { downloadExcel, downloadWord, type ExportTable } from "../../lib/exporters";
import { useEvaluation, type SchemePart } from "../../hooks/useEvaluation";
import { useAssessmentTypes } from "../../hooks/useAssessmentTypes";
import EvaluationSchemeEditor from "./EvaluationSchemeEditor";
import AssessmentTypeManager from "./AssessmentTypeManager";

/** आन्तरिक मूल्याङ्कन: class छनोट → योजना (भार) → विद्यार्थी अनुसार अंक → प्रिन्ट/निर्यात/पठाउने */

interface Props {
  csOptions: { id: string; label: string }[];
}

interface OrgInfo { name: string; name_en: string | null; address: string | null; phone?: string | null; email?: string | null; website?: string | null; logo_url?: string | null }

const TH = "border border-slate-400 bg-slate-100 px-2 py-1.5 text-left text-xs font-semibold text-slate-700";
const TD = "border border-slate-400 px-2 py-1.5 text-sm text-slate-900";

export default function InternalEvaluation({ csOptions }: Props) {
  const { tx, pick } = useT();
  const orgId = useAuthStore((s) => s.currentCampusId);
  const [org, setOrg] = useState<OrgInfo | null>(null);
  const [showScheme, setShowScheme] = useState(false);
  useEffect(() => {
    if (!orgId) return;
    supabase.from("organizations").select("name,name_en,address,phone,email,website,logo_url").eq("id", orgId).maybeSingle().then(({ data }) => setOrg((data as OrgInfo | null) ?? null));
  }, [orgId]);
  const campusName = org ? pick(org.name, org.name_en) : "";
  const { can } = useAuth();
  const [csId, setCsId] = useState(csOptions[0]?.id ?? "");
  const sign = usePlanSignatories(csId || null);
  const ev = useEvaluation(csId || null);
  const types = useAssessmentTypes();
  const canManageTypes = can.campusAdmin || can.deptHead;

  const [fm, setFm] = useState(40);
  const [parts, setParts] = useState<SchemePart[]>([]);
  const [showTypes, setShowTypes] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!csId && csOptions[0]) setCsId(csOptions[0].id);
  }, [csId, csOptions]);

  useEffect(() => {
    setFm(ev.scheme.fullMarks);
    setParts(ev.scheme.parts);
  }, [ev.scheme]);

  const typeLabel = (code: string) => {
    const t = types.types.find((x) => x.code === code);
    return t ? tx(t.nameNe, t.nameEn) : code;
  };

  const csLabel = csOptions.find((o) => o.id === csId)?.label ?? "";
  const sumWeight = parts.reduce((s, p) => s + (Number(p.weight) || 0), 0);
  const hasScheme = ev.scheme.parts.length > 0;

  const exportTable = (): ExportTable => ({
    title: tx("आन्तरिक मूल्याङ्कन प्रतिवेदन", "Internal evaluation report"),
    campus: campusName,
    meta: [[tx("कक्षा-विषय", "Class-subject"), csLabel], [tx("पूर्णाङ्क", "Full marks"), String(ev.scheme.fullMarks)]],
    headers: ["S.N.", tx("विद्यार्थी", "Student"), ...ev.scheme.parts.map((p) => `${typeLabel(p.typeCode)} (${p.weight})`), tx("जम्मा", "Total")],
    rows: ev.rows.map((r, i) => [i + 1, r.name, ...ev.scheme.parts.map((p) => (r.parts[p.typeCode] === null || r.parts[p.typeCode] === undefined ? "—" : r.parts[p.typeCode]!.toFixed(1))), r.total.toFixed(1)]),
  });

  const saveScheme = async () => {
    setBusy(true);
    const err = await ev.saveScheme(fm, parts);
    setBusy(false);
    if (err) toast.error(err === "WEIGHT_MISMATCH" ? tx("भारको जम्मा पूर्णाङ्कसँग बराबर हुनुपर्छ।", "Total weight must equal full marks.") : err);
    else toast.success(tx("योजना सेभ भयो", "Scheme saved"));
  };

  const submit = async () => {
    if (!hasScheme) return toast.error(tx("पहिले योजना सेभ गर्नुहोस्।", "Save the scheme first."));
    if (!confirm(tx("अंक पठाउने? पठाएपछि यो अभिलेख सुरक्षित हुन्छ।", "Submit the marks? The record will be saved."))) return;
    setBusy(true);
    const err = await ev.submit();
    setBusy(false);
    if (err) toast.error(err); else toast.success(tx("अंक पठाइयो", "Marks submitted"));
  };

  const pending = useMemo(() => ev.rows.length === 0, [ev.rows]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <select className="field h-10 max-w-md text-base md:h-9 md:text-sm" value={csId} onChange={(e) => setCsId(e.target.value)} aria-label={tx("कक्षा", "Class")}>
          {csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        <div className="flex flex-wrap gap-2">
          {canManageTypes && <button type="button" className="btn-ghost" onClick={() => setShowTypes(true)}><Settings2 className="h-4 w-4" aria-hidden="true" />{tx("प्रकार व्यवस्थापन", "Manage types")}</button>}
          <button type="button" disabled={pending} className="btn-ghost" onClick={() => window.print()}><Printer className="h-4 w-4" aria-hidden="true" />{tx("प्रिन्ट / PDF", "Print / PDF")}</button>
          <button type="button" disabled={pending} className="btn-ghost" onClick={() => downloadExcel(exportTable(), "internal-evaluation")}><FileSpreadsheet className="h-4 w-4" aria-hidden="true" />Excel</button>
          <button type="button" disabled={pending} className="btn-ghost" onClick={() => downloadWord(exportTable(), "internal-evaluation")}><FileText className="h-4 w-4" aria-hidden="true" />Word</button>
          <button type="button" disabled={pending || busy} className="btn" onClick={() => void submit()}><Send className="h-4 w-4" aria-hidden="true" />{tx("अंक पठाउनुहोस्", "Submit marks")}</button>
        </div>
      </div>

      {/* योजना */}
      <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-slate-800">
        <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand focus:ring-brand-ring" checked={showScheme} onChange={(e) => setShowScheme(e.target.checked)} />
        {tx("मूल्याङ्कन योजना देखाउनुहोस्", "Show evaluation scheme")}
      </label>
      {showScheme && (
        <section className="card space-y-4">
          <h2 className="section-title">{tx("मूल्याङ्कन योजना", "Evaluation scheme")}</h2>
          <EvaluationSchemeEditor fullMarks={fm} parts={parts} types={types.types}
            onChange={(f, p) => { setFm(f); setParts(p); }} onSave={() => void saveScheme()} busy={busy} />
          <p className="helper num">{tx("हालको जम्मा भार", "Current total weight")}: {sumWeight}</p>
        </section>
      )}

      {/* प्रतिवेदन (स्क्रिन) */}
      <section className="space-y-3 print:hidden">
        <h2 className="section-title">{tx("आन्तरिक मूल्याङ्कन प्रतिवेदन", "Internal evaluation report")}</h2>
        {ev.loading && <div className="card space-y-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-10 w-full" />)}</div>}
        {ev.error && <p role="alert" className="body-text text-rose-600">{ev.error}</p>}
        {!ev.loading && !hasScheme && <div className="card py-8 text-center"><p className="card-title">{tx("पहिले योजना बनाउनुहोस्", "Create the scheme first")}</p></div>}
        {!ev.loading && hasScheme && ev.rows.length === 0 && <div className="card py-8 text-center"><p className="card-title">{tx("यस कक्षामा विद्यार्थी छैनन्", "No students in this class")}</p></div>}
        {hasScheme && ev.rows.length > 0 && (
          <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block">
            <table className="tbl">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th className="w-12">S.N.</th>
                  <th>{tx("विद्यार्थी", "Student")}</th>
                  {ev.scheme.parts.map((p) => <th key={p.typeCode} className="text-right whitespace-nowrap">{typeLabel(p.typeCode)} ({p.weight})</th>)}
                  <th className="text-right">{tx("जम्मा", "Total")} ({ev.scheme.fullMarks})</th>
                </tr>
              </thead>
              <tbody>
                {ev.rows.map((r, i) => (
                  <tr key={r.studentId}>
                    <td className="num">{i + 1}</td>
                    <td className="font-medium">{r.name}</td>
                    {ev.scheme.parts.map((p) => <td key={p.typeCode} className="text-right num">{r.parts[p.typeCode] === null || r.parts[p.typeCode] === undefined ? "—" : r.parts[p.typeCode]!.toFixed(1)}</td>)}
                    <td className="text-right num font-semibold">{r.total.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasScheme && ev.rows.length > 0 && (
          <ul className="space-y-3 md:hidden">
            {ev.rows.map((r) => (
              <li key={r.studentId} className="card p-4">
                <div className="flex items-center justify-between"><p className="card-title">{r.name}</p><span className="badge badge-neutral num">{r.total.toFixed(1)} / {ev.scheme.fullMarks}</span></div>
                <dl className="helper mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
                  {ev.scheme.parts.map((p) => <div key={p.typeCode} className="flex justify-between gap-2"><dt className="truncate">{typeLabel(p.typeCode)}</dt><dd className="num">{r.parts[p.typeCode] === null || r.parts[p.typeCode] === undefined ? "—" : r.parts[p.typeCode]!.toFixed(1)}</dd></div>)}
                </dl>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* प्रिन्ट रिपोर्ट (print मात्र) */}
      {hasScheme && ev.rows.length > 0 && (
        <div className="print-sheet hidden print:block text-black">
          <ReportLetterhead
            campusName={campusName}
            campusAddress={org?.address ?? undefined}
            campusPhone={org?.phone ?? undefined}
            campusEmail={org?.email ?? undefined}
            campusWebsite={org?.website ?? undefined}
            campusLogo={org?.logo_url ?? undefined}
            title={tx("आन्तरिक मूल्याङ्कन प्रतिवेदन", "Internal evaluation report")}
            metaLine={`${csLabel} · ${tx("पूर्णाङ्क", "Full marks")}: ${ev.scheme.fullMarks}`}
          />
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={TH}>S.N.</th><th className={TH}>{tx("विद्यार्थी", "Student")}</th>
                {ev.scheme.parts.map((p) => <th key={p.typeCode} className={TH}>{typeLabel(p.typeCode)} ({p.weight})</th>)}
                <th className={TH}>{tx("जम्मा", "Total")}</th>
              </tr>
            </thead>
            <tbody>
              {ev.rows.map((r, i) => (
                <tr key={r.studentId}>
                  <td className={TD}>{i + 1}</td><td className={TD}>{r.name}</td>
                  {ev.scheme.parts.map((p) => <td key={p.typeCode} className={`${TD} text-right num`}>{r.parts[p.typeCode] === null || r.parts[p.typeCode] === undefined ? "—" : r.parts[p.typeCode]!.toFixed(1)}</td>)}
                  <td className={`${TD} text-right num font-bold`}>{r.total.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <footer className="mt-14">
            <div className="w-64 text-center">
              <div className="mb-1 h-10 border-b border-black" />
              <p className="text-[11px] font-semibold">{sign.teacher || "\u00a0"}</p>
              <p className="text-[11px]">{tx("विषय शिक्षक", "Subject Teacher")}</p>
            </div>
          </footer>
        </div>
      )}

      {showTypes && (
        <AssessmentTypeManager
          types={types.types}
          canManage={canManageTypes}
          onAdd={types.add}
          onUpdate={types.update}
          onRemove={types.remove}
          onClose={() => setShowTypes(false)}
          onNotify={(m) => { if (m) toast.error(m); else void types.reload(); }}
        />
      )}
    </div>
  );
}
