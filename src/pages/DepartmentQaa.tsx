import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Download, FileSpreadsheet, Printer, Save, X } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { supabase } from "../lib/supabase";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { downloadCsv, downloadExcel, printOrPdf, type ExportTable } from "../lib/exporters";
import { logAudit } from "../lib/audit";
import { toggleRecordActive } from "../lib/recordCrud";
import RecordActionsBar from "../components/common/RecordActionsBar";
import RecordDetailModal from "../components/common/RecordDetailModal";
import BudgetPanel from "../components/department/BudgetPanel";
import SupervisionPanel from "../components/department/SupervisionPanel";
import {
  useDepartmentQaa,
  type DeptQualityRow,
  type DeptRecordPriority,
  type DeptRecordStatus,
  type DeptRecordType,
} from "../hooks/useDepartmentQaa";

export default function DepartmentQaa() {
  const { tx, pick } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const campusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const qaa = useDepartmentQaa();

  const canManage = can.campusAdmin || can.deptHead || can.superAdmin;

  const [sectionTab, setSectionTab] = useState<"qaa" | "budget" | "supervision">("qaa");
  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | DeptRecordStatus>("");
  const [busy, setBusy] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<DeptQualityRow | null>(null);
  const [departmentId, setDepartmentId] = useState("");
  const [recordType, setRecordType] = useState<DeptRecordType>("admin_task");
  const [recordDate, setRecordDate] = useState(todayIso());
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<DeptRecordPriority>("medium");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [outcome, setOutcome] = useState("");

  const deptLabel = (id: string) => {
    const d = qaa.departments.find((x) => x.id === id);
    return d ? pick(d.name, d.nameEn) : "—";
  };

  const typeLabel = (t: DeptRecordType) =>
    ({
      admin_task: tx("प्रशासनिक कार्य", "Admin task"),
      meeting: tx("बैठक / माइन्युट", "Meeting / minutes"),
      qaa_evidence: tx("QAA प्रमाण अभिलेख", "QAA evidence"),
      audit: tx("आन्तरिक गुणस्तर अडिट", "Quality audit"),
      improvement: tx("सुधार कार्ययोजना", "Improvement plan"),
    })[t];

  const statusLabel = (s: DeptRecordStatus) =>
    ({
      pending: tx("बाँकी", "Pending"),
      in_progress: tx("प्रक्रियामा", "In progress"),
      completed: tx("सम्पन्न", "Completed"),
      archived: tx("संग्रहित", "Archived"),
    })[s];

  const filtered = useMemo(() => {
    return qaa.rows.filter((r) => {
      if (deptFilter && r.departmentId !== deptFilter) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      return true;
    });
  }, [qaa.rows, deptFilter, statusFilter]);

  const kpis = useMemo(() => {
    const total = filtered.length;
    const pending = filtered.filter((r) => r.status === "pending").length;
    const inProgress = filtered.filter((r) => r.status === "in_progress").length;
    const completed = filtered.filter((r) => r.status === "completed").length;
    const qaaCount = filtered.filter((r) => r.recordType === "qaa_evidence" || r.recordType === "audit").length;
    return { total, pending, inProgress, completed, qaaCount };
  }, [filtered]);

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setDescription("");
    setOutcome("");
    setDueDate("");
  };

  const startEdit = (r: DeptQualityRow) => {
    setEditingId(r.id);
    setDepartmentId(r.departmentId);
    setRecordType(r.recordType);
    setRecordDate(r.recordDate);
    setDueDate(r.dueDate ?? "");
    setPriority(r.priority);
    setTitle(r.title);
    setDescription(r.description);
    setOutcome(r.outcome);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = departmentId || qaa.departments[0]?.id || "";
    if (!targetDept) {
      toast.error(tx("विभाग छनोट गर्नुहोस्।", "Select a department."));
      return;
    }
    if (title.trim().length < 3) {
      toast.error(tx("कम्तीमा ३ अक्षरको शीर्षक लेख्नुहोस्।", "Title must be at least 3 characters."));
      return;
    }
    setBusy(true);
    if (editingId) {
      const { error } = await supabase
        .from("department_quality_records")
        .update({
          department_id: targetDept,
          record_type: recordType,
          record_date: recordDate,
          due_date: dueDate || null,
          priority,
          title: title.trim(),
          description: description.trim(),
          outcome: outcome.trim(),
        })
        .eq("id", editingId);
      setBusy(false);
      if (error) { toast.error(error.message); return; }
      toast.success(tx("विभागीय अभिलेख अद्यावधिक भयो।", "Department record updated."));
      resetForm();
      void qaa.reload();
      return;
    }
    const err = await qaa.addRecord({
      departmentId: targetDept,
      recordType,
      recordDate,
      dueDate,
      priority,
      title,
      description,
      outcome,
    });
    setBusy(false);
    if (err) {
      toast.error(err);
      return;
    }
    toast.success(tx("विभागीय अभिलेख सुरक्षित भयो।", "Department record saved."));
    void logAudit({
      action: "create",
      entityType: "department_quality",
      summary: `Dept QAA ${recordType}: ${title.trim().slice(0, 80)}`,
    });
    resetForm();
  };

  const toggleActive = async (r: DeptQualityRow) => {
    const err = await toggleRecordActive("department_quality_records", r.id, !r.isActive);
    if (err) toast.error(err);
    else { toast.success(!r.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void qaa.reload(); }
  };

  const exportTable = (): ExportTable => ({
    title: tx("विभागीय प्रशासनिक तथा गुणस्तर (QAA) प्रतिवेदन", "Department Administration & Quality (QAA) Report"),
    campus: campusName,
    meta: [
      [tx("कुल अभिलेख", "Total records"), String(kpis.total)],
      [tx("सम्पन्न", "Completed"), String(kpis.completed)],
      [tx("प्रक्रियामा", "In progress"), String(kpis.inProgress)],
      [tx("बाँकी", "Pending"), String(kpis.pending)],
      [tx("QAA / अडिट अभिलेख", "QAA / audit records"), String(kpis.qaaCount)],
    ],
    headers: [
      tx("मिति", "Date"),
      tx("विभाग", "Department"),
      tx("प्रकार", "Type"),
      tx("शीर्षक", "Title"),
      tx("अन्तिम मिति", "Due date"),
      tx("स्थिति", "Status"),
      tx("निर्णय / उपलब्धि", "Outcome"),
    ],
    rows: filtered.map((r) => [
      displayDate(r.recordDate, datePref),
      deptLabel(r.departmentId),
      typeLabel(r.recordType),
      r.title,
      r.dueDate ? displayDate(r.dueDate, datePref) : "—",
      statusLabel(r.status),
      r.outcome,
    ]),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="page-title">{tx("विभागीय प्रशासनिक तथा गुणस्तर कार्य (QAA)", "Department Admin & Quality (QAA)")}</h1>
          <p className="helper mt-1">{tx("विभागीय बैठक, प्रशासनिक कार्य, QAA प्रमाण, आन्तरिक अडिट र सुधार योजनाको अभिलेख।", "Track department meetings, administrative tasks, QAA evidence, audits, and improvement plans.")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost" disabled={!filtered.length} onClick={() => downloadCsv(exportTable(), "department-qaa")}>
            <Download className="h-4 w-4" aria-hidden="true" /> CSV
          </button>
          <button type="button" className="btn-ghost" disabled={!filtered.length} onClick={() => downloadExcel(exportTable(), "department-qaa")}>
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn-ghost" disabled={!filtered.length} onClick={() => printOrPdf(exportTable())}>
            <Printer className="h-4 w-4" aria-hidden="true" /> {tx("छाप्नुहोस्", "Print")}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-700">
        <button type="button" className={sectionTab === "qaa" ? "btn-primary" : "btn-ghost"} onClick={() => setSectionTab("qaa")}>{tx("प्रशासनिक / QAA", "Admin / QAA")}</button>
        <button type="button" className={sectionTab === "budget" ? "btn-primary" : "btn-ghost"} onClick={() => setSectionTab("budget")}>{tx("बजेट र खर्च", "Budget & expenses")}</button>
        <button type="button" className={sectionTab === "supervision" ? "btn-primary" : "btn-ghost"} onClick={() => setSectionTab("supervision")}>{tx("सुपरिवेक्षण र समीक्षा", "Supervision & review")}</button>
      </div>
      {sectionTab === "budget" ? <BudgetPanel departments={qaa.departments} /> : sectionTab === "supervision" ? <SupervisionPanel departments={qaa.departments} /> : (<>
      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("कुल अभिलेख", "Total")}</div><div className="mt-1 text-2xl font-semibold">{kpis.total}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("बाँकी", "Pending")}</div><div className="mt-1 text-2xl font-semibold text-amber-700">{kpis.pending}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("प्रक्रियामा", "In progress")}</div><div className="mt-1 text-2xl font-semibold text-sky-700">{kpis.inProgress}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("सम्पन्न", "Completed")}</div><div className="mt-1 text-2xl font-semibold text-emerald-700">{kpis.completed}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("QAA / अडिट", "QAA / audit")}</div><div className="mt-1 text-2xl font-semibold">{kpis.qaaCount}</div></div>
      </div>

      {qaa.error && <div className="card text-sm text-red-700">{qaa.error}</div>}

      {canManage && (
        <form onSubmit={submit} className="card space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">{editingId ? tx("विभागीय अभिलेख सम्पादन", "Edit department record") : tx("नयाँ विभागीय अभिलेख थप्नुहोस्", "Add department record")}</h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="btn-ghost text-xs">
                <X className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रद्द", "Cancel")}
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <select className="field" value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} required>
              <option value="">{tx("विभाग छनोट गर्नुहोस्…", "Select department…")}</option>
              {qaa.departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
            </select>
            <select className="field" value={recordType} onChange={(e) => setRecordType(e.target.value as DeptRecordType)}>
              <option value="admin_task">{tx("प्रशासनिक कार्य", "Admin task")}</option>
              <option value="meeting">{tx("बैठक / माइन्युट", "Meeting / minutes")}</option>
              <option value="qaa_evidence">{tx("QAA प्रमाण अभिलेख", "QAA evidence")}</option>
              <option value="audit">{tx("आन्तरिक गुणस्तर अडिट", "Quality audit")}</option>
              <option value="improvement">{tx("सुधार कार्ययोजना", "Improvement plan")}</option>
            </select>
            <input className="field" type="date" required value={recordDate} onChange={(e) => setRecordDate(e.target.value)} title={tx("अभिलेख मिति", "Record date")} />
            <input className="field" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} title={tx("अन्तिम मिति (वैकल्पिक)", "Due date (optional)")} />
            <input className="field sm:col-span-2 lg:col-span-3" required placeholder={tx("कार्य वा अभिलेखको शीर्षक", "Task or record title")} value={title} onChange={(e) => setTitle(e.target.value)} />
            <select className="field" value={priority} onChange={(e) => setPriority(e.target.value as DeptRecordPriority)}>
              <option value="low">{tx("सामान्य", "Low")}</option>
              <option value="medium">{tx("मध्यम", "Medium")}</option>
              <option value="high">{tx("अति आवश्यक", "High")}</option>
            </select>
            <textarea className="field sm:col-span-2 min-h-20" placeholder={tx("विवरण / एजेन्डा", "Description / agenda")} value={description} onChange={(e) => setDescription(e.target.value)} />
            <textarea className="field sm:col-span-2 min-h-20" placeholder={tx("निर्णय / उपलब्धि / प्रमाण लिङ्क", "Outcome / decision / evidence note")} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
          </div>
          <button type="submit" disabled={busy} className="btn-primary">
            {editingId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {editingId ? tx("अद्यावधिक गर्नुहोस्", "Save changes") : tx("अभिलेख सुरक्षित गर्नुहोस्", "Save record")}
          </button>
        </form>
      )}

      {/* Filters */}
      <div className="card flex flex-wrap gap-3 p-3">
        <select className="field max-w-xs" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
          <option value="">{tx("सबै विभाग", "All departments")}</option>
          {qaa.departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
        </select>
        <select className="field max-w-xs" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | DeptRecordStatus)}>
          <option value="">{tx("सबै स्थिति", "All statuses")}</option>
          <option value="pending">{tx("बाँकी", "Pending")}</option>
          <option value="in_progress">{tx("प्रक्रियामा", "In progress")}</option>
          <option value="completed">{tx("सम्पन्न", "Completed")}</option>
          <option value="archived">{tx("संग्रहित", "Archived")}</option>
        </select>
      </div>

      {/* Records List */}
      <div className="space-y-3">
        {qaa.loading ? (
          <div className="card text-sm text-slate-500">{tx("लोड हुँदैछ…", "Loading…")}</div>
        ) : !filtered.length ? (
          <div className="card text-sm text-slate-500">{tx("कुनै विभागीय अभिलेख भेटिएन।", "No department records found.")}</div>
        ) : (
          filtered.map((r) => (
            <div key={r.id} className={`card space-y-2 ${!r.isActive ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{r.title}</div>
                  <div className="text-xs text-slate-500">
                    {deptLabel(r.departmentId)} · {typeLabel(r.recordType)} · {displayDate(r.recordDate, datePref)}
                    {r.dueDate ? ` → ${displayDate(r.dueDate, datePref)}` : ""}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!r.isActive && <span className="badge badge-warning">{tx("निष्क्रिय", "Inactive")}</span>}
                  <span className="badge badge-neutral">{r.priority}</span>
                  <span className={`badge ${r.status === "completed" ? "badge-success" : r.status === "pending" ? "badge-warning" : "badge-neutral"}`}>
                    {statusLabel(r.status)}
                  </span>
                </div>
              </div>
              {r.description && <p className="text-sm">{r.description}</p>}
              {r.outcome && <p className="text-sm text-emerald-700 dark:text-emerald-400"><strong>{tx("निर्णय / उपलब्धि:", "Outcome:")}</strong> {r.outcome}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap gap-2">
                  {canManage && r.status !== "in_progress" && r.status !== "completed" && (
                    <button type="button" className="btn-ghost text-xs" onClick={async () => {
                      const err = await qaa.updateStatus(r.id, "in_progress");
                      if (err) toast.error(err);
                      else toast.success(tx("प्रक्रियामा सारियो", "Moved to in progress"));
                    }}>{tx("प्रक्रियामा सार्नुहोस्", "Start")}</button>
                  )}
                  {canManage && r.status !== "completed" && (
                    <button type="button" className="btn-primary text-xs" onClick={async () => {
                      const note = window.prompt(tx("निर्णय वा उपलब्धि टिप्पणी:", "Outcome note:"), r.outcome);
                      if (note === null) return;
                      const err = await qaa.updateStatus(r.id, "completed", note);
                      if (err) toast.error(err);
                      else {
                        toast.success(tx("सम्पन्न भयो", "Marked completed"));
                        void logAudit({ action: "status_change", entityType: "department_quality", entityId: r.id, summary: `Completed: ${r.title.slice(0, 80)}` });
                      }
                    }}>{tx("सम्पन्न चिन्ह लगाउनुहोस्", "Mark completed")}</button>
                  )}
                </div>
                <RecordActionsBar
                  compact
                  onView={() => setViewing(r)}
                  onEdit={canManage ? () => startEdit(r) : undefined}
                  onToggleActive={canManage ? () => void toggleActive(r) : undefined}
                  isActive={r.isActive}
                  onDelete={canManage ? async () => {
                    if (!window.confirm(tx("यो अभिलेख मेटाउने?", "Delete this record?"))) return;
                    const err = await qaa.removeRecord(r.id);
                    if (err) toast.error(err);
                    else toast.success(tx("मेटियो", "Deleted"));
                  } : undefined}
                />
              </div>
            </div>
          ))
        )}
      </div>

      {viewing && (
        <RecordDetailModal
          title={viewing.title}
          subtitle={`${deptLabel(viewing.departmentId)} · ${typeLabel(viewing.recordType)}`}
          isActive={viewing.isActive}
          fields={[
            { label: tx("विभाग", "Department"), value: deptLabel(viewing.departmentId) },
            { label: tx("प्रकार", "Type"), value: typeLabel(viewing.recordType) },
            { label: tx("मिति", "Date"), value: displayDate(viewing.recordDate, datePref) },
            { label: tx("अन्तिम मिति", "Due date"), value: viewing.dueDate ? displayDate(viewing.dueDate, datePref) : "—" },
            { label: tx("प्राथमिकता", "Priority"), value: viewing.priority },
            { label: tx("स्थिति", "Status"), value: statusLabel(viewing.status) },
            { label: tx("विवरण", "Description"), value: viewing.description },
            { label: tx("निर्णय / उपलब्धि", "Outcome"), value: viewing.outcome },
          ]}
          onClose={() => setViewing(null)}
        />
      )}
      </>)}
    </div>
  );
}
