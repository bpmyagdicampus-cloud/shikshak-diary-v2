import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Search, Upload, UserPlus, Users } from "lucide-react";
import { useT } from "../../lib/i18n";
import { UNASSIGNED, type ClassLite, type SectionLite, type YearLite } from "./studentTypes";
import { type StatusFilter, type StudentFilterState } from "./studentFilter";

interface Props {
  filter: StudentFilterState;
  onChange: (next: StudentFilterState) => void;
  years: YearLite[];
  classes: ClassLite[];
  sections: SectionLite[];
  subjectOptions: { id: string; label: string }[];
  canEdit: boolean;
  canExport: boolean;
  onShowList: () => void;
  onAddStudent: () => void;
  onImport: () => void;
  onExport: () => void;
}

/**
 * Compact collapsible left ERP filter sidebar (v43 — modeled after user screenshot):
 * Academic Year, Class, Section, Major/Optional Subject, Status, Search + Show List / Add Student.
 */
export default function StudentFilters({
  filter,
  onChange,
  years,
  classes,
  sections,
  subjectOptions,
  canEdit,
  canExport,
  onShowList,
  onAddStudent,
  onImport,
  onExport,
}: Props) {
  const { tx } = useT();
  const [collapsed, setCollapsed] = useState(false);

  const yearClasses = classes.filter(
    (c) => !filter.year || filter.year === UNASSIGNED || c.academic_year_id === filter.year,
  );
  const classSections = sections.filter((s) => s.class_id === filter.classId);

  const set = (patch: Partial<StudentFilterState>) => onChange({ ...filter, ...patch });

  if (collapsed) {
    return (
      <div className="print:hidden">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          title={tx("फिल्टर प्यानल खोल्नुहोस्", "Expand filter panel")}
        >
          <ChevronRight className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          <span>{tx("फिल्टर", "Filters")}</span>
        </button>
      </div>
    );
  }

  return (
    <aside className="print:hidden w-full shrink-0 rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm lg:w-[270px] dark:border-slate-700 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Users className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">{tx("विद्यार्थी सूची", "Student List")}</h2>
            <p className="truncate text-[11px] text-slate-500">{tx("फिल्टर र खोज गर्नुहोस्", "Filter & explore")}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          aria-label={tx("प्यानल सानो बनाउनुहोस्", "Collapse panel")}
          className="hidden h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 lg:inline-flex dark:border-slate-700"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Compact Filters */}
      <div className="space-y-2.5">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">
            {tx("नाम, कोड वा रोल खोज्नुहोस्", "Search Name / Code / Roll")}
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              className="field h-9 pl-8 text-xs"
              placeholder={tx("खोज्नुहोस्...", "Type to search...")}
              value={filter.query}
              onChange={(e) => set({ query: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शैक्षिक वर्ष", "Academic Year")}</label>
          <select
            className="field h-9 text-xs"
            value={filter.year}
            onChange={(e) => set({ year: e.target.value, classId: "", sectionId: "", optionalSubjectId: "" })}
          >
            <option value="">{tx("-- सबै शैक्षिक वर्ष --", "-- All Academic Years --")}</option>
            {years.map((y) => (
              <option key={y.id} value={y.id}>{y.name}</option>
            ))}
            <option value={UNASSIGNED}>{tx("कक्षा नतोकिएको", "Unassigned")}</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("कक्षा / कार्यक्रम", "Class / Program")}</label>
          <select
            className="field h-9 text-xs"
            value={filter.classId}
            onChange={(e) => set({ classId: e.target.value, sectionId: "", optionalSubjectId: "" })}
          >
            <option value="">{tx("-- सबै कक्षा --", "-- All Classes --")}</option>
            {yearClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("सेक्सन", "Section")}</label>
          <select
            className="field h-9 text-xs"
            value={filter.sectionId}
            disabled={!filter.classId}
            onChange={(e) => set({ sectionId: e.target.value })}
          >
            <option value="">{tx("-- सबै सेक्सन --", "-- All Sections --")}</option>
            {classSections.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("Major / वैकल्पिक विषय", "Major / Optional Subject")}</label>
          <select
            className="field h-9 text-xs"
            value={filter.optionalSubjectId}
            onChange={(e) => set({ optionalSubjectId: e.target.value })}
          >
            <option value="">{tx("-- सबै विषय --", "-- All Subjects --")}</option>
            {subjectOptions.map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("विद्यार्थीको स्थिति", "Student Status")}</label>
          <select
            className="field h-9 text-xs"
            value={filter.status}
            onChange={(e) => set({ status: e.target.value as StatusFilter })}
          >
            <option value="active">{tx("अध्ययनरत (सक्रिय)", "Studying (Active)")}</option>
            <option value="all">{tx("सबै विद्यार्थी", "All Students")}</option>
            <option value="inactive">{tx("निष्क्रिय / छाडेका", "Inactive / Left")}</option>
          </select>
        </div>

        <div className="space-y-2 pt-2">
          <button type="button" onClick={onShowList} className="btn h-9 w-full justify-center text-xs font-semibold">
            {tx("सूची देखाउनुहोस्", "Show List")}
          </button>

          {canEdit && (
            <>
              <button type="button" onClick={onAddStudent} className="btn-ghost h-9 w-full justify-center text-xs font-semibold">
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                {tx("नयाँ विद्यार्थी", "Add Student")}
              </button>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" onClick={onImport} className="btn-ghost h-8 justify-center px-2 text-[11px]">
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("Import", "Import")}
                </button>
                <button type="button" onClick={onExport} disabled={!canExport} className="btn-ghost h-8 justify-center px-2 text-[11px]">
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  {tx("Export", "Export")}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
