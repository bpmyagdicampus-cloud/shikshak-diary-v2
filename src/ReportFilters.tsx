import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useT } from "../../lib/i18n";
import type { ReportFilters as F, Period } from "../../hooks/useReports";

/** फिल्टर पट्टी: शैक्षिक वर्ष, BS महिना वा पूरा वर्ष, विभाग, विषय, शिक्षक. Mobile मा collapse. */

interface Opt { id: string; label: string }
interface YearOpt { id: string; name: string }

interface Props {
  filters: F;
  onChange: (f: F) => void;
  years: YearOpt[];
  months: string[];
  depts: Opt[];
  subjects: Opt[];
  teachers: Opt[];
}

const SEL = "field h-10 text-base md:h-9 md:text-sm";

export default function ReportFilters({ filters, onChange, years, months, depts, subjects, teachers }: Props) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);
  const set = (p: Partial<F>) => onChange({ ...filters, ...p });

  const controls = (
    <>
      <select className={SEL} value={filters.yearId} onChange={(e) => set({ yearId: e.target.value })} aria-label={tx("शैक्षिक वर्ष", "Academic year")}>
        <option value="">{tx("सक्रिय वर्ष", "Active year")}</option>
        {years.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
      </select>
      <select className={SEL} value={filters.period} onChange={(e) => set({ period: e.target.value as Period })} aria-label={tx("समय दायरा", "Period")}>
        <option value="month">{tx("BS महिना", "BS month")}</option>
        <option value="year">{tx("पूरा शैक्षिक वर्ष", "Full academic year")}</option>
      </select>
      <select className={SEL} value={filters.bsYm} disabled={filters.period === "year"} onChange={(e) => set({ bsYm: e.target.value })} aria-label={tx("BS महिना", "BS month")}>
        {months.map((m) => <option key={m} value={m}>{m}</option>)}
      </select>
      <select className={SEL} value={filters.deptId} onChange={(e) => set({ deptId: e.target.value })} aria-label={tx("विभाग", "Department")}>
        <option value="">{tx("सबै विभाग", "All departments")}</option>
        {depts.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
      </select>
      <select className={SEL} value={filters.subjectId} onChange={(e) => set({ subjectId: e.target.value })} aria-label={tx("विषय", "Subject")}>
        <option value="">{tx("सबै विषय", "All subjects")}</option>
        {subjects.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
      </select>
      <select className={SEL} value={filters.teacherId} onChange={(e) => set({ teacherId: e.target.value })} aria-label={tx("शिक्षक", "Teacher")}>
        <option value="">{tx("सबै शिक्षक", "All teachers")}</option>
        {teachers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </>
  );

  return (
    <div data-print-hide className="card p-3 sm:p-4 print:hidden">
      <div className="md:hidden">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-ghost min-h-[44px] w-full">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {tx("फिल्टर", "Filters")}
        </button>
        {open && <div className="mt-3 grid grid-cols-1 gap-3">{controls}</div>}
      </div>
      <div className="hidden flex-wrap items-center gap-3 md:flex">{controls}</div>
    </div>
  );
}
