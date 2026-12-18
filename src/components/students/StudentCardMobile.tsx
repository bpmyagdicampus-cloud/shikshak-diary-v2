import { useT } from "../../lib/i18n";
import { STUDENT_ICON } from "./studentActions";
import type { StudentAction, StudentRow } from "./studentTypes";

/** Mobile कार्ड: नाम र स्थिति, रोल नं र कक्षा/सेक्सन, सम्पर्क, र icon + लेबल सहित ४४px बटन */

interface Props {
  rows: StudentRow[];
  actionsFor: (r: StudentRow) => StudentAction[];
  onOpen: (r: StudentRow) => void;
}

export default function StudentCardMobile({ rows, actionsFor, onOpen }: Props) {
  const { tx } = useT();
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className={`card p-4 ${r.active ? "" : "opacity-60"}`}>
          <div className="flex items-start justify-between gap-3">
            <button type="button" onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left">
              <p className="card-title truncate">{r.name}</p>
              <p className="helper font-mono">{r.code}</p>
            </button>
            <span className={`badge shrink-0 ${r.active ? "badge-success" : "badge-neutral"}`}>{r.active ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}</span>
          </div>
          <div className="body-text mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="num">{tx("रोल", "Roll")}: {r.roll || "—"}</span>
            <span aria-hidden="true">·</span>
            {r.classLabel ? <span>{r.classLabel}{r.sectionLabel ? ` · ${r.sectionLabel}` : ""}</span> : <span className="badge badge-warning">{tx("तोकिएको छैन", "Unassigned")}</span>}
          </div>
          <p className="helper mt-1 num">{r.phone || "—"}{r.guardianPhone ? ` · ${tx("अभि.", "Guardian")}: ${r.guardianPhone}` : ""}</p>
          {r.isSqcRep && <span className="badge badge-success mt-2">{tx("SQC प्रतिनिधि", "SQC rep")}</span>}
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
            {actionsFor(r).filter((a) => a.key !== "view").map((a) => {
              const Icon = STUDENT_ICON[a.key];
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
        </li>
      ))}
    </ul>
  );
}
