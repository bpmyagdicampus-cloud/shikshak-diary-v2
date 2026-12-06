import type { ReactNode } from "react";

/** फारम वा view को एक फिल्ड: label + मान (UI_RULES §५) */
export default function PlanField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 block text-sm font-medium text-slate-700">{label}</div>
      {children}
    </div>
  );
}
