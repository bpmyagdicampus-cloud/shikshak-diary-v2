import { useState } from "react";
import { toast } from "sonner";
import { Send } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { logAudit } from "../../lib/audit";
import { deleteRecordById, toggleRecordActive } from "../../lib/recordCrud";
import RecordActionsBar from "../common/RecordActionsBar";
import RecordDetailModal from "../common/RecordDetailModal";
import {
  useReportSubmissions,
  type ReportSubmissionRow,
  type SubmissionKind,
  type SubmissionStatus,
} from "../../hooks/useReportSubmissions";

interface Props {
  currentPeriodKey: string;
  currentSummary: Record<string, unknown>;
}

export default function SubmissionsInbox({ currentPeriodKey, currentSummary }: Props) {
  const { tx } = useT();
  const { can } = useAuth();
  const subs = useReportSubmissions();
  const reviewer = can.campusAdmin || can.deptHead || can.superAdmin;

  const [kind, setKind] = useState<SubmissionKind>("monthly");
  const [filter, setFilter] = useState<"all" | SubmissionStatus>("all");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [viewing, setViewing] = useState<ReportSubmissionRow | null>(null);
  const [busy, setBusy] = useState(false);

  const kindLabel = (k: SubmissionKind) =>
    ({
      monthly: tx("मासिक प्रतिवेदन", "Monthly report"),
      daily: tx("दैनिक प्रतिवेदन", "Daily report"),
      annual: tx("वार्षिक / एकाइ योजना", "Annual / unit plan"),
    })[k];

  const statusLabel = (s: SubmissionStatus) =>
    ({
      submitted: tx("प्रतीक्षारत", "Awaiting review"),
      approved: tx("स्वीकृत", "Approved"),
      returned: tx("फिर्ता गरियो", "Returned"),
    })[s];

  const handleSubmit = async () => {
    setBusy(true);
    const err = await subs.submitReport(kind, currentPeriodKey || "current", currentSummary);
    setBusy(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("प्रतिवेदन स्वीकृतिका लागि पेश भयो।", "Report submitted for review."));
    void logAudit({ action: "submit", entityType: "report_submission", summary: `Submitted ${kind} report for ${currentPeriodKey}` });
  };

  const act = async (id: string, status: "approved" | "returned") => {
    const note = (notes[id] ?? "").trim();
    if (status === "returned" && !note) {
      toast.error(tx("फिर्ता पठाउँदा कारण लेख्न अनिवार्य छ।", "Please write a reason when returning a report."));
      return;
    }
    const err = await subs.respondSubmission(id, status, note);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(statusLabel(status));
    void logAudit({ action: status === "approved" ? "approve" : "status_change", entityType: "report_submission", entityId: id, summary: `Submission ${status}` });
  };

  const toggleActive = async (r: ReportSubmissionRow) => {
    const err = await toggleRecordActive("report_submissions", r.id, !r.isActive);
    if (err) toast.error(err);
    else { toast.success(!r.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void subs.reload(); }
  };

  const remove = async (r: ReportSubmissionRow) => {
    if (!window.confirm(tx("यो पेश गरिएको प्रतिवेदन मेटाउने?", "Delete this submission?"))) return;
    const err = await deleteRecordById("report_submissions", r.id);
    if (err) toast.error(err);
    else { toast.success(tx("मेटियो", "Deleted")); void subs.reload(); }
  };

  const shown = filter === "all" ? subs.rows : subs.rows.filter((r) => r.status === filter);
  const waiting = subs.rows.filter((r) => r.status === "submitted" && r.teacherUserId !== subs.currentUserId && r.isActive).length;

  return (
    <section className="card space-y-4 print:hidden">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold">{tx("पेश गरिएका प्रतिवेदन (Inbox)", "Submitted reports inbox")}</h2>
          <p className="helper">{tx("मासिक, दैनिक वा वार्षिक योजना पेश गर्ने र HOD/Admin बाट स्वीकृति लिने प्रणाली।", "Submit monthly, daily, or annual reports for HOD/Admin review and approval.")}</p>
        </div>
        {reviewer && waiting > 0 && (
          <span className="badge badge-warning">{waiting} {tx("समीक्षा बाँकी", "awaiting review")}</span>
        )}
      </div>

      {/* Submit current report bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
        <select className="field max-w-xs" value={kind} onChange={(e) => setKind(e.target.value as SubmissionKind)}>
          <option value="monthly">{tx("मासिक प्रतिवेदन", "Monthly report")}</option>
          <option value="daily">{tx("दैनिक प्रतिवेदन", "Daily report")}</option>
          <option value="annual">{tx("वार्षिक / एकाइ योजना", "Annual / unit plan")}</option>
        </select>
        <button type="button" disabled={busy} onClick={() => void handleSubmit()} className="btn-primary">
          <Send className="h-4 w-4" aria-hidden="true" /> {tx("हालको अवधि पेश गर्नुहोस्", "Submit current period")}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {(["all", "submitted", "returned", "approved"] as const).map((f) => (
          <button key={f} type="button" className={filter === f ? "btn-primary text-xs" : "btn-ghost text-xs"} onClick={() => setFilter(f)}>
            {f === "all" ? tx("सबै", "All") : statusLabel(f)}
          </button>
        ))}
      </div>

      {subs.error && <p className="text-sm text-red-700">{subs.error}</p>}

      {subs.loading ? (
        <p className="text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</p>
      ) : !shown.length ? (
        <p className="text-sm text-slate-500">{tx("कुनै पेश गरिएको प्रतिवेदन छैन।", "No submitted reports found.")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                <th className="py-2 pr-3">{tx("शिक्षक", "Teacher")}</th>
                <th className="py-2 pr-3">{tx("प्रकार", "Type")}</th>
                <th className="py-2 pr-3">{tx("अवधि", "Period")}</th>
                <th className="py-2 pr-3">{tx("स्थिति", "Status")}</th>
                <th className="py-2 pr-3">{tx("टिप्पणी", "Remarks")}</th>
                <th className="py-2 pr-3">{tx("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const canRespond = reviewer && r.status === "submitted" && r.teacherUserId !== subs.currentUserId;
                const canManageRow = reviewer || r.teacherUserId === subs.currentUserId;
                return (
                  <tr key={r.id} className={`border-b border-slate-100 dark:border-slate-800 ${!r.isActive ? "opacity-60" : ""}`}>
                    <td className="py-2 pr-3">{String(r.snapshot?.teacher_name ?? "—")}</td>
                    <td className="py-2 pr-3">{kindLabel(r.kind)}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{r.periodKey}</td>
                    <td className="py-2 pr-3">
                      <span className={`badge ${r.status === "approved" ? "badge-success" : r.status === "returned" ? "badge-danger" : "badge-warning"}`}>
                        {statusLabel(r.status)}
                      </span>
                    </td>
                    <td className="py-2 pr-3">
                      {canRespond ? (
                        <input className="field min-w-[140px]" placeholder={tx("टिप्पणी लेख्नुहोस्", "Add remark")} value={notes[r.id] ?? ""} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
                      ) : (
                        r.responseNote || "—"
                      )}
                    </td>
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {canRespond && (
                          <>
                            <button type="button" className="btn-ghost text-xs text-rose-700" onClick={() => void act(r.id, "returned")}>{tx("फिर्ता", "Return")}</button>
                            <button type="button" className="btn-primary text-xs" onClick={() => void act(r.id, "approved")}>{tx("स्वीकृत", "Approve")}</button>
                          </>
                        )}
                        <RecordActionsBar
                          compact
                          onView={() => setViewing(r)}
                          onToggleActive={canManageRow ? () => void toggleActive(r) : undefined}
                          isActive={r.isActive}
                          onDelete={canManageRow ? () => void remove(r) : undefined}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {viewing && (
        <RecordDetailModal
          title={kindLabel(viewing.kind)}
          subtitle={viewing.periodKey}
          isActive={viewing.isActive}
          fields={[
            { label: tx("शिक्षक", "Teacher"), value: String(viewing.snapshot?.teacher_name ?? "—") },
            { label: tx("प्रकार", "Type"), value: kindLabel(viewing.kind) },
            { label: tx("अवधि", "Period"), value: viewing.periodKey },
            { label: tx("स्थिति", "Status"), value: statusLabel(viewing.status) },
            { label: tx("पेश मिति", "Submitted at"), value: viewing.submittedAt },
            { label: tx("टिप्पणी", "Response note"), value: viewing.responseNote },
            { label: tx("सारांश", "Snapshot"), value: JSON.stringify(viewing.snapshot, null, 2) },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
    </section>
  );
}
