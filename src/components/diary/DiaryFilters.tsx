import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { useT } from "../../lib/i18n";

export interface Option { value: string; label: string }

interface Props {
  search: string;
  onSearch: (v: string) => void;
  dateValue: string;
  onDate: (v: string) => void;
  month: string;
  onMonth: (v: string) => void;
  monthOptions: Option[];
  classValue: string;
  onClass: (v: string) => void;
  classOptions: Option[];
  subjectValue: string;
  onSubject: (v: string) => void;
  subjectOptions: Option[];
  activeCount: number;
  onReset?: () => void;
}

const INPUT = "field min-h-[38px] py-1.5 text-sm";

export default function DiaryFilters(p: Props) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);

  const fields = (
    <>
      <input
        className={`${INPUT} md:w-48`}
        type="search"
        placeholder={tx("शीर्षक वा टिप्पणी खोज्नुहोस्", "Search topic or note")}
        value={p.search}
        onChange={(e) => p.onSearch(e.target.value)}
        aria-label={tx("खोज्नुहोस्", "Search")}
      />
      <input
        className={`${INPUT} md:w-40`}
        type="date"
        value={p.dateValue}
        onChange={(e) => p.onDate(e.target.value)}
        aria-label={tx("मिति अनुसार खोज्नुहोस्", "Filter by date")}
        title={tx("मिति अनुसार खोज्नुहोस्", "Filter by date")}
      />
      <select className={`${INPUT} md:w-36`} value={p.month} onChange={(e) => p.onMonth(e.target.value)} aria-label={tx("BS महिना", "BS month")}>
        <option value="all">{tx("सबै महिना", "All months")}</option>
        {p.monthOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <select className={`${INPUT} md:w-36`} value={p.classValue} onChange={(e) => p.onClass(e.target.value)} aria-label={tx("कक्षा", "Class")}>
        <option value="">{tx("सबै कक्षा", "All classes")}</option>
        {p.classOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <select className={`${INPUT} md:w-40`} value={p.subjectValue} onChange={(e) => p.onSubject(e.target.value)} aria-label={tx("विषय", "Subject")}>
        <option value="">{tx("सबै विषय", "All subjects")}</option>
        {p.subjectOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {p.activeCount > 0 && p.onReset && (
        <button type="button" onClick={p.onReset} className="btn-ghost btn-sm whitespace-nowrap">
          <X className="h-3.5 w-3.5" aria-hidden="true" />
          {tx("सफा गर्नुहोस्", "Reset")}
        </button>
      )}
    </>
  );

  return (
    <div className="card p-3 sm:p-3.5">
      <div className="flex items-center justify-between gap-2 md:hidden">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-ghost btn-sm flex-1">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {tx("मिति र विषय अनुसार खोज्नुहोस्", "Search by date & subject")}
          {p.activeCount > 0 && <span className="badge badge-neutral ml-1 num">{p.activeCount}</span>}
        </button>
      </div>
      {open && <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:hidden">{fields}</div>}

      <div className="hidden flex-wrap items-center gap-2.5 md:flex">{fields}</div>
    </div>
  );
}
