import { useT } from "../../lib/i18n";
import ItemMenu from "../ItemMenu";
import type { StudentAction, StudentRow } from "./studentTypes";

/** Mobile कार्ड: नाम र स्थिति, दायाँतिर ⋮ (ItemMenu) बाट View/Edit/SQC/Login/Active/Delete खुल्ने */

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
          <div className="flex items-start justify-between gap-2">
            <button type="button" onClick={() => onOpen(r)} className="min-w-0 flex-1 text-left">
              <p className="card-title truncate">{r.name}</p>
              <p className="helper font-mono">{r.code}</p>
            </button>
            <div className="flex shrink-0 items-center gap-1">
              <span className={`badge shrink-0 ${r.active ? "badge-success" : "badge-neutral"}`}>
                {r.active ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}
              </span>
              <ItemMenu
                actions={actionsFor(r).map((a) => ({
                  label: a.label,
                  onClick: a.onClick,
                  danger: a.danger,
                }))}
              />
            </div>
          </div>
          <div className="body-text mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="num">{tx("रोल", "Roll")}: {r.roll || "—"}</span>
            <span aria-hidden="true">·</span>
            {r.classLabel ? (
              <span>{r.classLabel}{r.sectionLabel ? ` · ${r.sectionLabel}` : ""}</span>
            ) : (
              <span className="badge badge-warning">{tx("तोकिएको छैन", "Unassigned")}</span>
            )}
          </div>
          <p className="helper mt-1 num">
            {r.phone || "—"}{r.guardianPhone ? ` · ${tx("अभि.", "Guardian")}: ${r.guardianPhone}` : ""}
          </p>
          {r.isSqcRep && <span className="badge badge-success mt-2">{tx("SQC प्रतिनिधि", "SQC rep")}</span>}
        </li>
      ))}
    </ul>
  );
}
