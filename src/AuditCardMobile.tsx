import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { actionLabel } from "./AuditFilters";
import type { AuditRow } from "../../hooks/useAuditLogs";

/** Mobile कार्ड (read-only) */
export default function AuditCardMobile({ rows, datePref }: { rows: AuditRow[]; datePref: "bs" | "ad" }) {
  const { tx } = useT();
  return (
    <ul className="space-y-3 md:hidden">
      {rows.map((r) => (
        <li key={r.id} className="card p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="card-title truncate">{r.userName}</p>
            <span className="badge badge-neutral shrink-0">{actionLabel(r.action, tx)}</span>
          </div>
          <p className="body-text mt-1.5 line-clamp-2">{r.summary}</p>
          <p className="helper mt-2 num">{displayDate(r.createdAt.slice(0, 10), datePref)}</p>
        </li>
      ))}
    </ul>
  );
}
