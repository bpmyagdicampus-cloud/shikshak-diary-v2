import { useState, type ChangeEvent } from "react";
import { Download, FileSpreadsheet, Upload, X, Check } from "lucide-react";
import { toast } from "sonner";
import { useT } from "../../lib/i18n";
import { parseUnitPlanExcel, downloadUnitPlanTemplate } from "../../lib/planExcel";
import type { UnitDraft } from "../../hooks/usePlanning";

interface Props {
  open: boolean;
  startUnitNo: number;
  subjectLabel: string;
  onClose: () => void;
  onImport: (rows: UnitDraft[]) => Promise<boolean>;
}

export default function PlanExcelImportModal({ open, startUnitNo, subjectLabel, onClose, onImport }: Props) {
  const { tx } = useT();
  const [rows, setRows] = useState<UnitDraft[]>([]);
  const [fileName, setFileName] = useState("");
  const [importing, setImporting] = useState(false);

  if (!open) return null;

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseUnitPlanExcel(file, startUnitNo);
      if (!parsed.length) {
        toast.error(tx("फाइलमा मान्य एकाइ पङ्क्ति भेटिएन। कृपया नमुना टेम्प्लेट प्रयोग गर्नुहोस्।", "No valid unit rows found. Please use the sample template."));
        setRows([]);
        return;
      }
      setFileName(file.name);
      setRows(parsed);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : tx("फाइल पढ्न सकिएन", "Failed to read file"));
    }
  };

  const handleImport = async () => {
    if (!rows.length) return;
    setImporting(true);
    const ok = await onImport(rows);
    setImporting(false);
    if (ok) {
      setRows([]);
      setFileName("");
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <FileSpreadsheet className="h-5 w-5 shrink-0" aria-hidden="true" />
              {tx("Excel बाट वार्षिक / एकाइ योजना अपलोड", "Upload Annual / Unit Plan from Excel")}
            </h2>
            <p className="truncate text-xs text-indigo-100">{subjectLabel}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-white/85 hover:bg-white/15 hover:text-white" aria-label={tx("बन्द गर्नुहोस्", "Close")}>
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 dark:border-indigo-500/30 dark:bg-indigo-950/30">
            <p className="text-xs text-slate-700 dark:text-slate-300">
              {tx("सजिलोका लागि पहिले नमुना Excel फाइल डाउनलोड गरी एकाइहरू भर्नुहोस् र तल अपलोड गर्नुहोस्।", "Download the sample Excel template, fill in your units, then upload it below.")}
            </p>
            <button type="button" onClick={downloadUnitPlanTemplate} className="btn-ghost inline-flex items-center gap-1.5 border border-indigo-300 bg-white text-xs dark:border-indigo-600 dark:bg-slate-800">
              <Download className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              {tx("नमुना Excel डाउनलोड", "Download Sample Template")}
            </button>
          </div>

          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center transition-colors hover:border-indigo-400 hover:bg-indigo-50/30 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-indigo-500">
            <Upload className="h-7 w-7 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              {fileName || tx("Excel (.xlsx, .xls) वा CSV फाइल छान्नुहोस्", "Choose Excel (.xlsx, .xls) or CSV file")}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {tx("BS (2083/04/15) वा AD (2026-08-01) दुवै मिति स्वीकार गर्छ", "Supports both BS (2083/04/15) and AD (2026-08-01) dates")}
            </span>
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => void onFile(e)} />
          </label>

          {rows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {tx(`जम्मा ${rows.length} एकाइ आयातका लागि तयार छन्:`, `Ready to import ${rows.length} units:`)}
              </p>
              <div className="max-h-60 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="tbl text-xs">
                  <thead className="sticky top-0 bg-slate-100 dark:bg-slate-800">
                    <tr>
                      <th>#</th>
                      <th>{tx("एकाइ", "Unit")}</th>
                      <th>{tx("मुख्य विषयवस्तु", "Topics")}</th>
                      <th className="text-right">LH</th>
                      <th>{tx("सुरु", "From")}</th>
                      <th>{tx("अन्त्य", "To")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td className="num">{r.unitNo}</td>
                        <td className="font-medium">{r.title}</td>
                        <td className="max-w-xs truncate">{r.topics || "—"}</td>
                        <td className="num text-right">{r.plannedLh}</td>
                        <td className="num whitespace-nowrap">{r.startDate || "—"}</td>
                        <td className="num whitespace-nowrap">{r.endDate || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
            <button type="button" className="btn-ghost" onClick={onClose}>{tx("रद्द", "Cancel")}</button>
            <button type="button" disabled={rows.length === 0 || importing} onClick={() => void handleImport()} className="btn inline-flex items-center gap-1.5 disabled:opacity-50">
              <Check className="h-4 w-4" aria-hidden="true" />
              {importing ? tx("आयात हुँदैछ…", "Importing…") : tx("आयात गर्नुहोस्", "Import Units")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
