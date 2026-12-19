import { useState } from "react";
import { toast } from "sonner";
import { Plus, Save, X } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { supabase } from "../../lib/supabase";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { logAudit } from "../../lib/audit";
import { deleteRecordById, toggleRecordActive } from "../../lib/recordCrud";
import RecordActionsBar from "../common/RecordActionsBar";
import RecordDetailModal from "../common/RecordDetailModal";
import { useLeaveRequests, type LeaveRow, type LeaveStatus, type LeaveType } from "../../hooks/useLeaveRequests";

export default function LeavePanel() {
  const { tx } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const leave = useLeaveRequests();

  const canApprove = can.campusAdmin || can.deptHead || can.superAdmin;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<LeaveRow | null>(null);
  const [leaveType, setLeaveType] = useState<LeaveType>("casual");
  const [startDate, setStartDate] = useState(todayIso());
  const [endDate, setEndDate] = useState(todayIso());
  const [reason, setReason] = useState("");
  const [substituteNote, setSubstituteNote] = useState("");
  const [busy, setBusy] = useState(false);

  const typeLabel = (t: LeaveType) =>
    ({
      casual: tx("भैपरी बिदा", "Casual leave"),
      sick: tx("बिरामी बिदा", "Sick leave"),
      official: tx("कार्यालयीय काज", "Official duty"),
      academic: tx("शैक्षिक / अध्ययन बिदा", "Academic leave"),
      other: tx("अन्य", "Other"),
    })[t];

  const statusLabel = (s: LeaveStatus) =>
    ({
      pending: tx("प्रतीक्षारत", "Pending"),
      approved: tx("स्वीकृत", "Approved"),
      rejected: tx("अस्वीकृत", "Rejected"),
      cancelled: tx("रद्द", "Cancelled"),
    })[s];

  const resetForm = () => {
    setEditingId(null);
    setLeaveType("casual");
    setStartDate(todayIso());
    setEndDate(todayIso());
    setReason("");
    setSubstituteNote("");
  };

  const startEdit = (r: LeaveRow) => {
    setEditingId(r.id);
    setLeaveType(r.leaveType);
    setStartDate(r.startDate);
    setEndDate(r.endDate);
    setReason(r.reason);
    setSubstituteNote(r.substituteNote);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (endDate < startDate) {
      toast.error(tx("अन्तिम मिति सुरु मितिभन्दा पछि हुनुपर्छ।", "End date must be on or after start date."));
      return;
    }
    if (reason.trim().length < 3) {
      toast.error(tx("बिदाको कारण लेख्नुहोस्।", "Please enter a reason."));
      return;
    }
    setBusy(true);
    if (editingId) {
      const { error } = await supabase
        .from("leave_requests")
        .update({ leave_type: leaveType, start_date: startDate, end_date: endDate, reason: reason.trim(), substitute_note: substituteNote.trim() })
        .eq("id", editingId);
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success(tx("बिदा अनुरोध अद्यावधिक भयो।", "Leave request updated."));
      resetForm();
      void leave.reload();
      return;
    }
    const err = await leave.submitLeave({ leaveType, startDate, endDate, reason, substituteNote });
    setBusy(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("बिदा अनुरोध पेश भयो।", "Leave request submitted."));
    void logAudit({ action: "submit", entityType: "leave_request", summary: `Leave ${leaveType} ${startDate}..${endDate}` });
    resetForm();
  };

  const decide = async (id: string, status: LeaveStatus) => {
    const note = status === "cancelled" ? "" : window.prompt(tx("टिप्पणी (वैकल्पिक):", "Decision note (optional):")) ?? "";
    const err = await leave.decideLeave(id, status, note);
    if (err) toast.error(err);
    else {
      toast.success(statusLabel(status));
      void logAudit({ action: "status_change", entityType: "leave_request", entityId: id, summary: `Leave marked ${status}` });
    }
  };

  const toggleActive = async (r: LeaveRow) => {
    const err = await toggleRecordActive("leave_requests", r.id, !r.isActive);
    if (err) toast.error(err);
    else { toast.success(!r.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void leave.reload(); }
  };

  const remove = async (r: LeaveRow) => {
    if (!window.confirm(tx("यो बिदा अनुरोध मेटाउने?", "Delete this leave request?"))) return;
    const err = await deleteRecordById("leave_requests", r.id);
    if (err) toast.error(err);
    else { toast.success(tx("मेटियो", "Deleted")); void leave.reload(); }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="card space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{editingId ? tx("बिदा अनुरोध सम्पादन", "Edit leave request") : tx("नयाँ बिदा अनुरोध", "New leave request")}</h2>
          {editingId && (
            <button type="button" onClick={resetForm} className="btn-ghost text-xs">
              <X className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रद्द", "Cancel")}
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select className="field" value={leaveType} onChange={(e) => setLeaveType(e.target.value as LeaveType)}>
            <option value="casual">{tx("भैपरी बिदा", "Casual leave")}</option>
            <option value="sick">{tx("बिरामी बिदा", "Sick leave")}</option>
            <option value="official">{tx("कार्यालयीय काज", "Official duty")}</option>
            <option value="academic">{tx("शैक्षिक / अध्ययन बिदा", "Academic leave")}</option>
            <option value="other">{tx("अन्य", "Other")}</option>
          </select>
          <input className="field" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <input className="field" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <textarea className="field sm:col-span-2 min-h-20" required placeholder={tx("बिदाको कारण", "Reason for leave")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <textarea className="field min-h-20" placeholder={tx("वैकल्पिक कक्षा व्यवस्था (वैकल्पिक)", "Substitute arrangement (optional)")} value={substituteNote} onChange={(e) => setSubstituteNote(e.target.value)} />
        </div>
        <button type="submit" disabled={busy} className="btn-primary">
          {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {editingId ? tx("अद्यावधिक गर्नुहोस्", "Save changes") : tx("अनुरोध पेश गर्नुहोस्", "Submit request")}
        </button>
      </form>

      {leave.error && <div className="card text-sm text-red-700">{leave.error}</div>}

      <div className="space-y-3">
        {leave.loading ? (
          <div className="card text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</div>
        ) : !leave.rows.length ? (
          <div className="card text-sm text-slate-500">{tx("कुनै बिदा अनुरोध छैन।", "No leave requests yet.")}</div>
        ) : (
          leave.rows.map((r) => {
            const isOwner = r.userId === leave.currentUserId;
            const canManageRow = canApprove || (isOwner && r.status === "pending");
            return (
              <div key={r.id} className={`card space-y-2 ${!r.isActive ? "opacity-60" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold">
                    {typeLabel(r.leaveType)} · <span className="text-sm font-normal text-slate-600">{displayDate(r.startDate, datePref)} – {displayDate(r.endDate, datePref)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!r.isActive && <span className="badge badge-warning">{tx("निष्क्रिय", "Inactive")}</span>}
                    <span className={`badge ${r.status === "approved" ? "badge-success" : r.status === "pending" ? "badge-warning" : r.status === "rejected" ? "badge-danger" : "badge-neutral"}`}>
                      {statusLabel(r.status)}
                    </span>
                  </div>
                </div>
                <p className="text-sm">{r.reason}</p>
                {r.substituteNote && <p className="text-xs text-slate-500"><strong>{tx("वैकल्पिक व्यवस्था:", "Substitute:")}</strong> {r.substituteNote}</p>}
                {r.decisionNote && <p className="text-xs text-emerald-700"><strong>{tx("निर्णय टिप्पणी:", "Decision note:")}</strong> {r.decisionNote}</p>}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {canApprove && r.status === "pending" && (
                      <>
                        <button type="button" className="btn-primary text-xs" onClick={() => void decide(r.id, "approved")}>{tx("स्वीकृत गर्नुहोस्", "Approve")}</button>
                        <button type="button" className="btn-ghost text-xs text-rose-700" onClick={() => void decide(r.id, "rejected")}>{tx("अस्वीकृत गर्नुहोस्", "Reject")}</button>
                      </>
                    )}
                    {isOwner && r.status === "pending" && (
                      <button type="button" className="btn-ghost text-xs" onClick={() => void decide(r.id, "cancelled")}>{tx("रद्द गर्नुहोस्", "Cancel")}</button>
                    )}
                  </div>
                  <RecordActionsBar
                    compact
                    onView={() => setViewing(r)}
                    onEdit={canManageRow ? () => startEdit(r) : undefined}
                    onToggleActive={canApprove ? () => void toggleActive(r) : undefined}
                    isActive={r.isActive}
                    onDelete={canManageRow ? () => void remove(r) : undefined}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {viewing && (
        <RecordDetailModal
          title={typeLabel(viewing.leaveType)}
          subtitle={`${displayDate(viewing.startDate, datePref)} – ${displayDate(viewing.endDate, datePref)}`}
          isActive={viewing.isActive}
          fields={[
            { label: tx("प्रकार", "Type"), value: typeLabel(viewing.leaveType) },
            { label: tx("सुरु मिति", "Start date"), value: displayDate(viewing.startDate, datePref) },
            { label: tx("अन्तिम मिति", "End date"), value: displayDate(viewing.endDate, datePref) },
            { label: tx("स्थिति", "Status"), value: statusLabel(viewing.status) },
            { label: tx("कारण", "Reason"), value: viewing.reason },
            { label: tx("वैकल्पिक व्यवस्था", "Substitute note"), value: viewing.substituteNote },
            { label: tx("निर्णय टिप्पणी", "Decision note"), value: viewing.decisionNote },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}
