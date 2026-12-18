import { useState } from "react";
import { SlidersHorizontal, Search } from "lucide-react";
import { useT } from "../../lib/i18n";
import { UNASSIGNED, type ClassLite, type SectionLite, type YearLite } from "./studentTypes";
import { type StudentFilterState, activeFilterCount } from "./studentFilter";

/** फिल्टर पट्टी: शैक्षिक वर्ष → कक्षा → सेक्सन (सेक्सन-लिंक अनुसार), र खोज. Mobile मा collapse. */

interface Props {
  filter: StudentFilterState;
  onChange: (f: StudentFilterState) => void;
  years: YearLite[];
  classes: ClassLite[];
  sections: SectionLite[];
}

const SEL = "field h-10 text-base md:h-9 md:text-sm";

export default function StudentFilters({ filter, onChange, years, classes, sections }: Props) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);

  // वर्ष अनुसार कक्षा; "सबै"/"तोकिएको छैन" मा सबै कक्षा देखिन्छ
  const yearIsId = filter.year && filter.year !== UNASSIGNED;
  const classOpts = yearIsId ? classes.filter((c) => c.academic_year_id === filter.year) : classes;
  const sectionOpts = filter.classId ? sections.filter((s) => s.class_id === filter.classId) : [];

  const set = (patch: Partial<StudentFilterState>) => {
    const next = { ...filter, ...patch };
    // वर्ष/कक्षा बदलिँदा तल्लो फिल्टर रिसेट
    if (patch.year !== undefined) { next.classId = ""; next.sectionId = ""; }
    if (patch.classId !== undefined) next.sectionId = "";
    onChange(next);
  };

  const controls = (
    <>
      <select className={SEL} value={filter.year} onChange={(e) => set({ year: e.target.value })} aria-label={tx("शैक्षिक वर्ष", "Academic year")}>
        <option value="">{tx("सबै वर्ष", "All years")}</option>
        {years.map((y) => <option key={y.id} value={y.id}>{y.name}{y.is_active ? ` (${tx("सक्रिय", "active")})` : ""}</option>)}
        <option value={UNASSIGNED}>{tx("तोकिएको छैन (सेक्सन नभएका)", "Unassigned (no section)")}</option>
      </select>
      <select className={SEL} value={filter.classId} onChange={(e) => set({ classId: e.target.value })} aria-label={tx("कक्षा", "Class")}>
        <option value="">{tx("सबै कक्षा", "All classes")}</option>
        {classOpts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select className={SEL} value={filter.sectionId} onChange={(e) => set({ sectionId: e.target.value })} disabled={!filter.classId} aria-label={tx("सेक्सन", "Section")}>
        <option value="">{tx("सबै सेक्सन", "All sections")}</option>
        {sectionOpts.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          className="field h-10 pl-9 text-base md:h-9 md:text-sm"
          placeholder={tx("नाम, ID वा रोल नं", "Name, ID or roll no")}
          value={filter.query}
          onChange={(e) => set({ query: e.target.value })}
          aria-label={tx("खोज्नुहोस्", "Search")}
        />
      </label>
    </>
  );

  const count = activeFilterCount(filter);
  return (
    <div className="card p-3 sm:p-4">
      <div className="flex items-center gap-3 md:hidden">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-ghost min-h-[44px] flex-1">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {tx("फिल्टर", "Filters")}
          {count > 0 && <span className="badge badge-neutral ml-1 num">{count}</span>}
        </button>
      </div>
      {open && <div className="mt-3 grid grid-cols-1 gap-3 md:hidden">{controls}</div>}
      <div className="hidden flex-wrap items-center gap-3 md:flex">{controls}</div>
    </div>
  );
}
