import { useT } from "../../lib/i18n";
import { displayDate } from "../../lib/dates";
import { actionLabel } from "./AuditFilters";
import type { AuditRow } from "../../hooks/useAuditLogs";

/** Desktop तालिका (read-only): sticky header, hover, कार्य badge */

const TONE: Record<string, string> = {
  create: "badge-success", update: "badge-neutral", delete: "badge-danger", submit: "badge-warning",
  approve: "badge-success", import: "badge-neutral", sqc_set: "badge-neutral", login_request: "badge-warning",
};

export default function AuditTableDesktop({ rows, datePref }: { rows: AuditRow[]; datePref: "bs" | "ad" }) {
  const { tx } = useT();
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return (
    <div className="card hidden max-h-[70vh] overflow-auto p-0 md:block">
      <table className="tbl">
        <thead className="sticky top-0 z-10">
          <tr>
            <th className="whitespace-nowrap">{tx("मिति", "Date")}</th>
            <th>{tx("प्रयोगकर्ता", "User")}</th>
            <th>{tx("कार्य", "Action")}</th>
            <th>{tx("विवरण", "Summary")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="whitespace-nowrap num"><span className="block">{displayDate(r.createdAt.slice(0, 10), datePref)}</span><span className="helper">{time(r.createdAt)}</span></td>
              <td className="max-w-[12rem] truncate">{r.userName}</td>
              <td><span className={`badge ${TONE[r.action] ?? "badge-neutral"}`}>{actionLabel(r.action, tx)}</span></td>
              <td className="max-w-md truncate">{r.summary}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
