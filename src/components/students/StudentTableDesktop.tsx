import { useT } from "../../lib/i18n";
import { STUDENT_ICON } from "./studentActions";
import type { StudentAction, StudentRow } from "./studentTypes";

/** Desktop तालिका: sticky header, hover, class/section/roll स्पष्ट स्तम्भ, icon actions (tooltip सहित) */

interface Props {
  rows: StudentRow[];
  actionsFor: (r: StudentRow) => StudentAction[];
  onOpen: (r: StudentRow) => void;
}

export default function StudentTableDesktop({ rows, actionsFor, onOpen }: Props) {
  const { tx } = useT();
  return (
    <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block">
      <table className="tbl">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="whitespace-nowrap">ID</th>
            <th>{tx("नाम", "Name")}</th>
            <th className="whitespace-nowrap">{tx("रोल नं", "Roll no")}</th>
            <th>{tx("कक्षा / सेक्सन", "Class / Section")}</th>
            <th>{tx("सम्पर्क", "Contact")}</th>
            <th>{tx("स्थिति", "Status")}</th>
            <th className="w-44 text-right">{tx("कार्य", "Actions")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} onDoubleClick={() => onOpen(r)} className={`cursor-pointer ${r.active ? "" : "opacity-60"}`}>
              <td className="whitespace-nowrap font-mono text-xs text-slate-500">{r.code}</td>
              <td>
                <span className="block max-w-[14rem] truncate font-medium text-slate-900">{r.name}</span>
                {r.isSqcRep && <span className="badge badge-success mt-1">{tx("SQC प्रतिनिधि", "SQC rep")}</span>}
              </td>
              <td className="num">{r.roll || "—"}</td>
              <td>
                {r.classLabel ? (
                  <span className="block truncate">{r.classLabel}{r.sectionLabel ? ` · ${r.sectionLabel}` : ""}</span>
                ) : (
                  <span className="badge badge-warning">{tx("तोकिएको छैन", "Unassigned")}</span>
                )}
                {r.yearLabel && <span className="helper block">{r.yearLabel}</span>}
              </td>
              <td className="num">
                <span className="block">{r.phone || "—"}</span>
                {r.guardianPhone && <span className="helper block">{tx("अभि.", "Guardian")}: {r.guardianPhone}</span>}
              </td>
              <td>
                <span className={`badge ${r.active ? "badge-success" : "badge-neutral"}`}>{r.active ? tx("सक्रिय", "Active") : tx("निष्क्रिय", "Inactive")}</span>
              </td>
              <td>
                <div className="flex items-center justify-end gap-1">
                  {actionsFor(r).map((a) => {
                    const Icon = STUDENT_ICON[a.key];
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
