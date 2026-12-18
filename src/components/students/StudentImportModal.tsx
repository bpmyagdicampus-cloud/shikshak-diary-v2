import { Download, Upload } from "lucide-react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import type { ImportChecked } from "../../hooks/useStudents";

/** Excel import: छनोट → पूर्वावलोकन (त्रुटि रातो) → मान्य मात्र import */

interface Props {
  open: boolean;
  checked: ImportChecked[] | null;
  busy: boolean;
  onPick: (file: File) => void;
  onRun: () => void;
  onTemplate: () => void;
  onClose: () => void;
}

export default function StudentImportModal({ open, checked, busy, onPick, onRun, onTemplate, onClose }: Props) {
  const { tx } = useT();
  if (!open) return null;

  const errLabel = (code: string | null): string => {
    if (!code) return tx("मान्य", "OK");
    if (code === "name") return tx("नाम खाली छ", "Name is empty");
    if (code === "section") return tx("सेक्सन छनोट गर्नुहोस्", "Select the section");
    if (code === "roll") return tx("यो सेक्सनमा रोल नं दोहोरिन्छ", "Roll number already used in this section");
    if (code.startsWith("class:")) return tx(`कक्षा भेटिएन: ${code.slice(6)}`, `Class not found: ${code.slice(6)}`);
    return code;
  };

  const valid = checked?.filter((x) => !x.error).length ?? 0;
  const invalid = checked ? checked.length - valid : 0;

  const body = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <label className="btn cursor-pointer">
          <Upload className="h-4 w-4" aria-hidden="true" />
          {tx("Excel फाइल छान्नुहोस्", "Choose Excel file")}
          <input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
        </label>
        <button type="button" onClick={onTemplate} className="btn-ghost">
          <Download className="h-4 w-4" aria-hidden="true" />
          {tx("खाली टेम्प्लेट", "Blank template")}
        </button>
      </div>

      {checked && (
        <>
          <p className="body-text" role="status">
            {tx(`${valid} मान्य पङ्क्ति`, `${valid} valid row(s)`)}
            {invalid > 0 && <span className="text-rose-600">{tx(` · ${invalid} मा त्रुटि छ`, ` · ${invalid} with errors`)}</span>}
          </p>
          <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
            <table className="tbl">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>{tx("पङ्क्ति", "Row")}</th>
                  <th>{tx("नाम", "Name")}</th>
                  <th>{tx("रोल", "Roll")}</th>
                  <th>{tx("कक्षा", "Class")}</th>
                  <th>{tx("सेक्सन", "Section")}</th>
                  <th>{tx("स्थिति", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {checked.map((x) => (
                  <tr key={x.row.line} className={x.error ? "bg-rose-50" : ""}>
                    <td className="num">{x.row.line}</td>
                    <td>{x.row.name}</td>
                    <td className="num">{x.row.rollNo}</td>
                    <td>{x.row.className}</td>
                    <td>{x.row.sectionName}</td>
                    <td className={x.error ? "text-rose-700" : "text-emerald-700"}>{errLabel(x.error)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <button type="button" onClick={onRun} disabled={busy || valid === 0} className="btn">
              {busy ? tx("आयात हुँदैछ…", "Importing…") : tx(`${valid} विद्यार्थी import गर्नुहोस्`, `Import ${valid} student(s)`)}
            </button>
          </div>
        </>
      )}
    </div>
  );

  return <RecordModal open title={tx("Excel बाट विद्यार्थी import", "Import students from Excel")} onClose={onClose} viewContent={body} />;
}
