import { Eye, Pencil, Send, CheckCircle2, Trash2, type LucideIcon } from "lucide-react";
import { useT } from "../../lib/i18n";
import PlanStatusBadge from "./PlanStatusBadge";
import type { PlanAction, PlanActionKey, PlanRow } from "./planTypes";

/** Desktop DataTable: sticky header, hover, स्थिति badge, icon-only actions (tooltip सहित) */

const ICON: Record<PlanActionKey, LucideIcon> = {
  view: Eye,
  edit: Pencil,
  submit: Send,
  approve: CheckCircle2,
  delete: Trash2,
};

export default function PlanTableDesktop({ rows, onOpen }: { rows: PlanRow[]; onOpen: (r: PlanRow) => void }) {
  const { tx } = useT();
  const kindLabel = (k: PlanRow["kind"]) => (k === "unit" ? tx("एकाइ", "Unit") : tx("पाठ", "Lesson"));

  return (
    <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block">
      <table className="tbl">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="w-24">{tx("प्रकार", "Type")}</th>
            <th>{tx("शीर्षक", "Title")}</th>
            <th className="whitespace-nowrap">{tx("मिति (BS)", "Date (BS)")}</th>
            <th className="text-right">LH</th>
            <th>{tx("स्थिति", "Status")}</th>
            <th className="w-40 text-right">{tx("कार्य", "Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}-${r.id}`} onDoubleClick={() => onOpen(r)} className="cursor-pointer">
              <td className="text-xs font-medium text-slate-500">{kindLabel(r.kind)}</td>
              <td className="max-w-xs truncate font-medium text-slate-900">{r.title}</td>
              <td className="whitespace-nowrap num">{r.dateLabel}</td>
              <td className="text-right num">{r.lh}</td>
              <td><PlanStatusBadge status={r.status} /></td>
              <td>
                <div className="flex items-center justify-end gap-1">
                  {r.actions.map((a: PlanAction) => {
                    const Icon = ICON[a.key];
                    return (
                      <button
                        key={a.key}
                        type="button"
                        onClick={a.onClick}
                        title={a.label}
                        aria-label={a.label}
                        className={`inline-flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-ring/40 ${a.danger ? "text-rose-600 hover:bg-rose-50" : "text-slate-600 hover:text-brand"}`}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
