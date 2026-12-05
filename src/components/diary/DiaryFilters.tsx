import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { useT } from "../../lib/i18n";

/** फिल्टर पट्टी: desktop मा सबै एउटै पङ्क्तिमा; mobile मा "फिल्टर" बटनभित्र collapse */

export interface Option { value: string; label: string }

interface Props {
  search: string;
  onSearch: (v: string) => void;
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
}

const INPUT = "field h-10 text-base md:h-9 md:text-sm";

export default function DiaryFilters(p: Props) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);

  const fields = (
    <>
      <input className={`${INPUT} md:max-w-[14rem]`} type="search" placeholder={tx("शीर्षक वा टिप्पणी खोज्नुहोस्", "Search topic or remarks")} value={p.search} onChange={(e) => p.onSearch(e.target.value)} aria-label={tx("खोज्नुहोस्", "Search")} />
      <select className={INPUT} value={p.month} onChange={(e) => p.onMonth(e.target.value)} aria-label={tx("BS महिना", "BS month")}>
        <option value="all">{tx("सबै महिना", "All months")}</option>
        {p.monthOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <select className={INPUT} value={p.classValue} onChange={(e) => p.onClass(e.target.value)} aria-label={tx("कक्षा", "Class")}>
        <option value="">{tx("सबै कक्षा", "All classes")}</option>
        {p.classOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <select className={INPUT} value={p.subjectValue} onChange={(e) => p.onSubject(e.target.value)} aria-label={tx("विषय", "Subject")}>
        <option value="">{tx("सबै विषय", "All subjects")}</option>
        {p.subjectOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </>
  );

  return (
    <div className="card p-3 sm:p-4">
      {/* Mobile: collapse बटन */}
      <div className="flex items-center justify-between gap-3 md:hidden">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-ghost min-h-[44px] flex-1">
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          {tx("फिल्टर", "Filters")}
          {p.activeCount > 0 && <span className="badge badge-neutral ml-1 num">{p.activeCount}</span>}
        </button>
      </div>
      {open && <div className="mt-3 grid grid-cols-1 gap-3 md:hidden">{fields}</div>}

      {/* Desktop: एउटै पङ्क्ति */}
      <div className="hidden flex-wrap items-center gap-3 md:flex">{fields}</div>
    </div>
  );
}
