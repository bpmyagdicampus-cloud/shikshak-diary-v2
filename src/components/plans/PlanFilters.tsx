import { useState } from "react";
import { SlidersHorizontal, Search } from "lucide-react";
import { useT } from "../../lib/i18n";

/** फिल्टर पट्टी: tab, कक्षा-विषय, र खोज. Mobile मा collapse. */

export type PlanTab = "units" | "lessons" | "blended" | "approve";
export interface CsOption { id: string; label: string }

interface Props {
  tab: PlanTab;
  onTab: (t: PlanTab) => void;
  canApprove: boolean;
  pendingCount: number;
  csId: string;
  onCs: (id: string) => void;
  csOptions: CsOption[];
  search: string;
  onSearch: (v: string) => void;
}

const SEL = "field h-10 text-base md:h-9 md:text-sm";

export default function PlanFilters(p: Props) {
  const { tx } = useT();
  const [open, setOpen] = useState(false);

  const tabs: { key: PlanTab; label: string; show: boolean }[] = [
    { key: "units", label: tx("एकाइ योजना", "Unit plans"), show: true },
    { key: "lessons", label: tx("दैनिक पाठ योजना", "Daily lesson plans"), show: true },
    { key: "blended", label: tx("ब्लेन्डेड योजना", "Blended lesson plans"), show: true },
    { key: "approve", label: tx(`स्वीकृति (${p.pendingCount})`, `Approvals (${p.pendingCount})`), show: p.canApprove },
  ];

  const controls = (
    <>
      <select className={SEL} value={p.csId} onChange={(e) => p.onCs(e.target.value)} aria-label={tx("कक्षा-विषय", "Class-subject")}>
        <option value="">{tx("कक्षा-विषय छान्नुहोस्", "Select class-subject")}</option>
        {p.csOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          className="field h-10 pl-9 text-base md:h-9 md:text-sm"
          placeholder={tx("शीर्षक खोज्नुहोस्", "Search title")}
          value={p.search}
          onChange={(e) => p.onSearch(e.target.value)}
          aria-label={tx("खोज्नुहोस्", "Search")}
        />
      </label>
    </>
  );

  return (
    <div className="space-y-3">
      {/* Tabs (desktop र mobile दुवै) */}
      <div className="flex gap-1 overflow-x-auto no-scrollbar border-b border-slate-200" role="tablist">
        {tabs.filter((t) => t.show).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={p.tab === t.key}
            onClick={() => p.onTab(t.key)}
            className={`whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${p.tab === t.key ? "border-brand text-brand" : "border-transparent text-slate-500 hover:text-slate-700"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {p.tab !== "approve" && p.tab !== "blended" && (
        <div className="card p-3 sm:p-4">
          <div className="flex items-center gap-3 md:hidden">
            <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="btn-ghost min-h-[44px] flex-1">
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {tx("फिल्टर", "Filters")}
            </button>
          </div>
          {open && <div className="mt-3 grid grid-cols-1 gap-3 md:hidden">{controls}</div>}
          <div className="hidden flex-wrap items-center gap-3 md:flex">{controls}</div>
        </div>
      )}
    </div>
  );
}
