import { Download, Upload } from "lucide-react";
import { useT } from "../../lib/i18n";
import RecordModal from "../common/RecordModal";
import type { ImportChecked } from "../../hooks/useStudents";
import type { ClassLite, SectionLite } from "./studentTypes";

/** Excel import: पहिला कक्षा छनोट (धेरै सेक्सन भए मात्र सेक्सन छान्ने) → फाइल → पूर्वावलोकन → मान्य मात्र import */

interface Props {
  open: boolean;
  checked: ImportChecked[] | null;
  busy: boolean;
  classes: ClassLite[];
  sections: SectionLite[];
  selectedClassId: string;
  selectedSectionId: string;
  onClassChange: (classId: string) => void;
  onSectionChange: (sectionId: string) => void;
  onPick: (file: File) => void;
  onRun: () => void;
  onTemplate: () => void;
  onClose: () => void;
}

export default function StudentImportModal({
  open,
  checked,
  busy,
  classes,
  sections,
  selectedClassId,
  selectedSectionId,
  onClassChange,
  onSectionChange,
  onPick,
  onRun,
  onTemplate,
  onClose,
}: Props) {
  const { tx } = useT();
  if (!open) return null;

  const classSections = selectedClassId ? sections.filter((s) => s.class_id === selectedClassId) : [];
  const hasMultipleSections = classSections.length > 1;
  const selectedClass = classes.find((c) => c.id === selectedClassId);
  const selectedSection = classSections.find((s) => s.id === selectedSectionId) ?? (classSections.length === 1 ? classSections[0] : undefined);

  const errLabel = (code: string | null): string => {
    if (!code) return tx("मान्य", "OK");
    if (code === "name") return tx("नाम खाली छ", "Name is empty");
    if (code === "section") return tx("सेक्सन छनोट गर्नुहोस्", "Select a section");
    if (code === "roll") return tx("यो सेक्सनमा रोल नं दोहोरिन्छ", "Roll number already used in this section");
    if (code.startsWith("class:")) return tx(`कक्षा छनोट गर्नुहोस्: ${code.slice(6)}`, `Select a class: ${code.slice(6)}`);
    return code;
  };

  const valid = checked?.filter((x) => !x.error).length ?? 0;
  const invalid = checked ? checked.length - valid : 0;

  const body = (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="imp-class">
            {tx("१. कक्षा छनोट गर्नुहोस्", "1. Select Class")}
          </label>
          <select
            id="imp-class"
            className={`input w-full ${!selectedClassId ? "border-amber-400 ring-1 ring-amber-200" : ""}`}
            value={selectedClassId}
            onChange={(e) => onClassChange(e.target.value)}
          >
            <option value="">{tx("— कक्षा छान्नुहोस् —", "— Choose class —")}</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        {hasMultipleSections ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700" htmlFor="imp-section">
              {tx("२. सेक्सन छनोट गर्नुहोस्", "2. Select Section")}
            </label>
            <select
              id="imp-section"
              className="input w-full"
              value={selectedSectionId}
              onChange={(e) => onSectionChange(e.target.value)}
            >
              <option value="">{tx("— सेक्सन छान्नुहोस् —", "— Choose section —")}</option>
              {classSections.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
        ) : (
          selectedClassId && (
            <div className="flex items-end pb-2">
              <p className="text-xs text-slate-600">
                {classSections.length === 1
                  ? tx(`सेक्सन स्वतः "${classSections[0].name}" छानिनेछ।`, `Auto-assigned to section "${classSections[0].name}".`)
                  : tx("यो कक्षामा सेक्सन छैन — छनोट गर्नु पर्दैन।", "No section in this class — selection not required.")}
              </p>
            </div>
          )
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="btn cursor-pointer">
          <Upload className="h-4 w-4" aria-hidden="true" />
          {tx("Excel फाइल छान्नुहोस्", "Choose Excel file")}
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onPick(f);
              e.target.value = "";
            }}
          />
        </label>
        <button type="button" onClick={onTemplate} className="btn-ghost">
          <Download className="h-4 w-4" aria-hidden="true" />
          {tx("खाली टेम्प्लेट", "Blank template")}
        </button>
      </div>

      <p className="text-xs text-slate-500">
        {tx("नोट: फाइलमा केवल StudentName (नाम) राखेपछि import हुन्छ। अरू विवरण पछि सम्पादन गरेर भर्न सकिन्छ।", "Note: Only StudentName is required to import. Other details can be filled in later.")}
      </p>

      {checked && (
        <>
          {!selectedClassId && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              {tx("पहिले माथि '1. कक्षा छनोट गर्नुहोस्' बाट कक्षा छान्नुहोस् — त्यसपछि सबै मान्य पङ्क्ति स्वतः हरियो हुनेछन्।", "Please choose a class in '1. Select Class' above — all valid rows will automatically turn OK.")}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="body-text" role="status">
              {tx(`${valid} मान्य पङ्क्ति`, `${valid} valid row(s)`)}
              {invalid > 0 && <span className="text-rose-600">{tx(` · ${invalid} मा त्रुटि छ`, ` · ${invalid} with errors`)}</span>}
            </p>
            {selectedClass && (
              <span className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                {selectedClass.name}
                {selectedSection ? ` · ${selectedSection.name}` : ""}
              </span>
            )}
          </div>
          <div className="max-h-72 overflow-auto rounded-lg border border-slate-200">
            <table className="tbl">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th>{tx("पङ्क्ति", "Row")}</th>
                  <th>{tx("कोड", "Code")}</th>
                  <th>{tx("नाम", "Name")}</th>
                  <th>{tx("लिङ्ग", "Gender")}</th>
                  <th>{tx("मोबाइल", "Mobile")}</th>
                  <th>{tx("स्थिति", "Status")}</th>
                </tr>
              </thead>
              <tbody>
                {checked.map((x) => (
                  <tr key={x.row.line} className={x.error ? "bg-rose-50" : ""}>
                    <td className="num">{x.row.line}</td>
                    <td className="num">{x.row.codeNumber || x.row.rollNo}</td>
                    <td>{x.row.name}</td>
                    <td>{x.row.gender}</td>
                    <td className="num">{x.row.phone}</td>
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
