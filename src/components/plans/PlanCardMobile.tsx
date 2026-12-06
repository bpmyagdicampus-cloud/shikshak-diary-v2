import { Eye, Pencil, Send, CheckCircle2, Trash2, type LucideIcon } from "lucide-react";
import { useT } from "../../lib/i18n";
import PlanStatusBadge from "./PlanStatusBadge";
import type { PlanActionKey, PlanRow } from "./planTypes";

/** Mobile कार्ड: मुख्य विवरण, BS मिति, स्थिति, र icon + लेबल सहित ४४px tap बटन */

const ICON: Record<PlanActionKey, LucideIcon> = { view: Eye, edit: Pencil, submit: Send, approve: CheckCircle2, delete: Trash2 };

export default function PlanCardMobile({ rows, onOpen }: { rows: PlanRow[]; onOpen: (r: PlanRow) => void }) {
  const { tx } = useT();
  const kindLabel = (k: PlanRow["kind"]) => (k === "unit" ? tx("एकाइ", "Unit") : tx("पाठ", "Lesson"));
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((r) => (
        <li key={`${r.kind}-${r.id}`} className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <button type="button" onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left">
              <p className="helper">{kindLabel(r.kind)}</p>
              <p className="card-title mt-0.5 line-clamp-2">{r.title}</p>
            </button>
            <PlanStatusBadge status={r.status} />
          </div>
          <div className="helper mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 num">
            <span>{r.dateLabel}</span>
            <span aria-hidden="true">·</span>
            <span>LH {r.lh}</span>
          </div>
          {r.actions.length > 0 && (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              {r.actions.map((a) => {
                const Icon = ICON[a.key];
                return (
                  <button
                    key={a.key}
                    type="button"
                    onClick={a.onClick}
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors ${a.danger ? "border-rose-200 text-rose-600 hover:bg-rose-50" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {a.label}
                  </button>
                );
              })}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
