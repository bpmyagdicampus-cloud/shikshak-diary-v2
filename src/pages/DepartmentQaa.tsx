import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Plus, FileText, FileSpreadsheet, Printer, ShieldCheck, Wallet, Eye } from "lucide-react";
import { useT } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { useAuthStore } from "../lib/store";
import { supabase } from "../lib/supabase";
import { displayDate } from "../lib/dates";
import { todayIso } from "../lib/calendarDays";
import { downloadWord, downloadExcel, printOrPdf, type ExportTable } from "../lib/exporters";
import { logAudit } from "../lib/audit";
import { toggleRecordActive } from "../lib/recordCrud";
import { useReportOrg } from "../components/reports/ReportLetterhead";
import { usePersistedModal } from "../hooks/usePersistedModal";
import RecordActionsBar from "../components/common/RecordActionsBar";
import RecordDetailModal from "../components/common/RecordDetailModal";
import RecordModal from "../components/common/RecordModal";
import DateField from "../components/common/DateField";
import BudgetPanel from "../components/department/BudgetPanel";
import SupervisionPanel from "../components/department/SupervisionPanel";
import {
  useDepartmentQaa,
  type DeptQualityRow,
  type DeptRecordPriority,
  type DeptRecordStatus,
  type DeptRecordType,
} from "../hooks/useDepartmentQaa";

type DeptTab = "admin" | "budget" | "supervision";

interface DeptDraft {
  editingId: string | null;
  departmentId: string;
  recordType: DeptRecordType;
  recordDate: string;
  dueDate: string;
  priority: DeptRecordPriority;
  title: string;
  description: string;
  outcome: string;
}

const blankDeptDraft = (defaultDept = ""): DeptDraft => ({
  editingId: null,
  departmentId: defaultDept,
  recordType: "admin_task",
  recordDate: todayIso(),
  dueDate: "",
  priority: "medium",
  title: "",
  description: "",
  outcome: "",
});

const isNewDeptDraft = (d: DeptDraft) => d.editingId === null;

export default function DepartmentQaa() {
  const { tx, lang, pick } = useT();
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const org = useReportOrg();
  const fallbackCampusName = useAuthStore((s) => s.campuses.find((c) => c.id === s.currentCampusId)?.name ?? "");
  const campusName = org ? pick(org.name, org.name_en) : fallbackCampusName;
  const qaa = useDepartmentQaa();

  const canManage = can.campusAdmin || can.deptHead || can.superAdmin;

  const [params] = useSearchParams();
  const rawTab = params.get("tab") as DeptTab | null;
  const activeTab: DeptTab =
    rawTab === "budget" || rawTab === "supervision" || rawTab === "admin" ? rawTab : "admin";

  const [deptFilter, setDeptFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | DeptRecordStatus>("");
  const [busy, setBusy] = useState(false);

  const [draft, setDraft] = useState<DeptDraft | null>(null);
  usePersistedModal<DeptDraft>("department:admin-form", draft, setDraft, isNewDeptDraft);
  const [viewing, setViewing] = useState<DeptQualityRow | null>(null);

  const isDirty = useMemo(() => {
    if (!draft) return false;
    return Boolean(draft.title.trim() || draft.description.trim() || draft.outcome.trim() || draft.dueDate);
  }, [draft]);

  const deptLabel = (id: string) => {
    const d = qaa.departments.find((x) => x.id === id);
    return d ? pick(d.name, d.nameEn) : "—";
  };

  const typeLabel = (t: DeptRecordType) =>
    ({
      admin_task: tx("प्रशासनिक कार्य", "Admin task"),
      meeting: tx("बैठक / माइन्युट", "Meeting / minutes"),
      qaa_evidence: tx("गुणस्तर प्रमाण अभिलेख", "Quality evidence"),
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
    const qualityCount = filtered.filter((r) => r.recordType === "qaa_evidence" || r.recordType === "audit").length;
    return { total, pending, inProgress, completed, qualityCount };
  }, [filtered]);

  const startEdit = (r: DeptQualityRow) => {
    setDraft({
      editingId: r.id,
      departmentId: r.departmentId,
      recordType: r.recordType,
      recordDate: r.recordDate,
      dueDate: r.dueDate ?? "",
      priority: r.priority,
      title: r.title,
      description: r.description,
      outcome: r.outcome,
    });
  };

  const handleSave = async (): Promise<boolean> => {
    if (!draft) return false;
    const targetDept = draft.departmentId || qaa.departments[0]?.id || "";
    if (!targetDept) {
      toast.error(tx("विभाग छनोट गर्नुहोस्।", "Select a department."));
      return false;
    }
    if (draft.title.trim().length < 3) {
      toast.error(tx("कम्तीमा ३ अक्षरको शीर्षक लेख्नुहोस्।", "Title must be at least 3 characters."));
      return false;
    }
    setBusy(true);
    if (draft.editingId) {
      const { error } = await supabase
        .from("department_quality_records")
        .update({
          department_id: targetDept,
          record_type: draft.recordType,
          record_date: draft.recordDate,
          due_date: draft.dueDate || null,
          priority: draft.priority,
          title: draft.title.trim(),
          description: draft.description.trim(),
          outcome: draft.outcome.trim(),
        })
        .eq("id", draft.editingId);
      setBusy(false);
      if (error) {
        toast.error(error.message);
        return false;
      }
      toast.success(tx("विभागीय अभिलेख अद्यावधिक भयो।", "Department record updated."));
      setDraft(null);
      void qaa.reload();
      return true;
    }
    const err = await qaa.addRecord({
      departmentId: targetDept,
      recordType: draft.recordType,
      recordDate: draft.recordDate,
      dueDate: draft.dueDate,
      priority: draft.priority,
      title: draft.title,
      description: draft.description,
      outcome: draft.outcome,
    });
    setBusy(false);
    if (err) {
      toast.error(err);
      return false;
    }
    toast.success(tx("विभागीय अभिलेख सुरक्षित भयो।", "Department record saved."));
    void logAudit({
      action: "create",
      entityType: "department_quality",
      summary: `Dept Admin ${draft.recordType}: ${draft.title.trim().slice(0, 80)}`,
    });
    setDraft(null);
    return true;
  };

  const handleCancel = () => {
    setDraft(null);
    toast.info(tx("फाराम रद्द गरियो।", "Form cancelled."));
  };

  const toggleActive = async (r: DeptQualityRow) => {
    const err = await toggleRecordActive("department_quality_records", r.id, !r.isActive);
    if (err) toast.error(err);
    else {
      toast.success(!r.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated"));
      void qaa.reload();
    }
  };

  const exportTable = (): ExportTable => ({
    title: tx("विभागीय प्रशासन तथा गुणस्तर प्रतिवेदन", "Department Admin & Quality Report"),
    campus: campusName,
    campusAddress: org ? pick(org.address ?? "", org.address_en) : "",
    campusPhone: org?.phone ?? undefined,
    campusEmail: org?.email ?? undefined,
    campusWebsite: org?.website ?? undefined,
    campusLogo: org?.logo_url ?? undefined,
    lang,
    meta: [
      [tx("कुल अभिलेख", "Total records"), String(kpis.total)],
      [tx("सम्पन्न", "Completed"), String(kpis.completed)],
      [tx("प्रक्रियामा", "In progress"), String(kpis.inProgress)],
      [tx("बाँकी", "Pending"), String(kpis.pending)],
      [tx("गुणस्तर / अडिट अभिलेख", "Quality / audit records"), String(kpis.qualityCount)],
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
    signatures: [
      { role: tx("तयार गर्ने", "Prepared By"), name: "" },
      { role: tx("विभागीय प्रमुख", "Department Head"), name: "" },
      { role: tx("क्याम्पस प्रमुख", "Campus Chief"), name: org?.head_name ?? "" },
    ],
  });

  const pageMeta =
    activeTab === "budget"
      ? {
          icon: Wallet,
          title: tx("बजेट र खर्च व्यवस्थापन", "Budget & Expenses"),
          desc: tx("विभागीय बजेट विनियोजन, खर्च र वित्तीय विवरणको अभिलेख।", "Track departmental budgets, expenses, and utilization records."),
        }
      : activeTab === "supervision"
        ? {
            icon: Eye,
            title: tx("सुपरिवेक्षण र समीक्षा", "Supervision & Review"),
            desc: tx("कक्षा अवलोकन र विभागीय मासिक समीक्षा नोटहरू।", "Classroom supervision logs and monthly departmental review notes."),
          }
        : {
            icon: ShieldCheck,
            title: tx("विभागीय प्रशासन तथा गुणस्तर", "Department Admin & Quality"),
            desc: tx("विभागीय बैठक, प्रशासनिक कार्य, गुणस्तर प्रमाण, आन्तरिक अडिट र सुधार योजनाको अभिलेख।", "Track department meetings, administrative tasks, quality evidence, audits, and improvement plans."),
          };

  const PageIcon = pageMeta.icon;

  return (
    <div className="space-y-4">
      <div className="page-toolbar">
        <div>
          <h1 className="page-title flex items-center gap-2 text-lg sm:text-xl">
            <PageIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            {pageMeta.title}
          </h1>
          <p className="helper mt-0.5 text-xs sm:text-[13px]">{pageMeta.desc}</p>
        </div>
        {activeTab === "admin" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-ghost btn-sm h-9 whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadWord(exportTable(), "department-admin-quality")}>
              <FileText className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" /> MS Word
            </button>
            <button type="button" className="btn-ghost btn-sm h-9 whitespace-nowrap" disabled={!filtered.length} onClick={() => downloadExcel(exportTable(), "department-admin-quality")}>
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> Excel
            </button>
            <button type="button" className="btn-ghost btn-sm h-9 whitespace-nowrap" disabled={!filtered.length} onClick={() => printOrPdf(exportTable())}>
              <Printer className="h-3.5 w-3.5" aria-hidden="true" /> {tx("छाप्नुहोस् / PDF", "Print / PDF")}
            </button>
            {canManage && (
              <button type="button" className="btn btn-sm h-9 whitespace-nowrap" onClick={() => setDraft(blankDeptDraft(qaa.departments[0]?.id ?? ""))}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {tx("नयाँ अभिलेख", "New Record")}
              </button>
            )}
          </div>
        )}
      </div>

      {activeTab === "budget" ? (
        <BudgetPanel departments={qaa.departments} />
      ) : activeTab === "supervision" ? (
        <SupervisionPanel departments={qaa.departments} />
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div className="card p-3.5"><div className="text-xs text-slate-500">{tx("कुल अभिलेख", "Total")}</div><div className="mt-1 text-2xl font-bold num">{kpis.total}</div></div>
            <div className="card p-3.5"><div className="text-xs text-slate-500">{tx("बाँकी", "Pending")}</div><div className="mt-1 text-2xl font-bold text-amber-700 num">{kpis.pending}</div></div>
            <div className="card p-3.5"><div className="text-xs text-slate-500">{tx("प्रक्रियामा", "In progress")}</div><div className="mt-1 text-2xl font-bold text-sky-700 num">{kpis.inProgress}</div></div>
            <div className="card p-3.5"><div className="text-xs text-slate-500">{tx("सम्पन्न", "Completed")}</div><div className="mt-1 text-2xl font-bold text-emerald-700 num">{kpis.completed}</div></div>
            <div className="card p-3.5"><div className="text-xs text-slate-500">{tx("गुणस्तर / अडिट", "Quality / audit")}</div><div className="mt-1 text-2xl font-bold num">{kpis.qualityCount}</div></div>
          </div>

          {qaa.error && <div className="card text-sm text-red-700">{qaa.error}</div>}

          {/* Filters */}
          <div className="card flex flex-wrap gap-3 p-3">
            <select className="field h-9 max-w-xs text-sm" value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)}>
              <option value="">{tx("सबै विभाग", "All departments")}</option>
              {qaa.departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
            </select>
            <select className="field h-9 max-w-xs text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "" | DeptRecordStatus)}>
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
              <div className="card py-10 text-center text-sm text-slate-500">{tx("कुनै विभागीय अभिलेख भेटिएन।", "No department records found.")}</div>
            ) : (
              filtered.map((r) => (
                <div key={r.id} className={`card space-y-2 p-4 ${!r.isActive ? "opacity-60" : ""}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold">{r.title}</div>
                      <div className="text-xs text-slate-500 num">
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

          {/* Add / Edit RecordModal (Students standard + BS DateField) */}
          {canManage && draft && (
            <RecordModal
              open={Boolean(draft)}
              startInEdit
              dirty={isDirty}
              saving={busy}
              title={draft.editingId ? tx("विभागीय अभिलेख सम्पादन", "Edit Department Record") : tx("नयाँ विभागीय अभिलेख थप्नुहोस्", "Add Department Record")}
              breadcrumb={tx("विभाग र प्रशासन / विभागीय प्रशासन तथा गुणस्तर", "Department & Admin / Department Admin & Quality")}
              saveLabel={draft.editingId ? tx("अद्यावधिक गर्नुहोस्", "Save Changes") : tx("अभिलेख सुरक्षित गर्नुहोस्", "Save Record")}
              cancelLabel={tx("रद्द", "Cancel")}
              onClose={handleCancel}
              onCancel={handleCancel}
              onSave={handleSave}
              viewContent={<div />}
              editContent={
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("विभाग *", "Department *")}</label>
                    <select className="field h-9 text-sm" value={draft.departmentId} onChange={(e) => setDraft((p) => (p ? { ...p, departmentId: e.target.value } : p))} required>
                      <option value="">{tx("विभाग छनोट गर्नुहोस्…", "Select department…")}</option>
                      {qaa.departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("प्रकार", "Type")}</label>
                    <select className="field h-9 text-sm" value={draft.recordType} onChange={(e) => setDraft((p) => (p ? { ...p, recordType: e.target.value as DeptRecordType } : p))}>
                      <option value="admin_task">{tx("प्रशासनिक कार्य", "Admin task")}</option>
                      <option value="meeting">{tx("बैठक / माइन्युट", "Meeting / minutes")}</option>
                      <option value="qaa_evidence">{tx("गुणस्तर प्रमाण अभिलेख", "Quality evidence")}</option>
                      <option value="audit">{tx("आन्तरिक गुणस्तर अडिट", "Quality audit")}</option>
                      <option value="improvement">{tx("सुधार कार्ययोजना", "Improvement plan")}</option>
                    </select>
                  </div>
                  <DateField
                    label={tx("अभिलेख मिति (BS)", "Record Date (BS)")}
                    value={draft.recordDate}
                    onChange={(iso) => setDraft((p) => (p ? { ...p, recordDate: iso } : p))}
                  />
                  <DateField
                    label={tx("अन्तिम मिति (BS, वैकल्पिक)", "Due Date (BS, optional)")}
                    value={draft.dueDate}
                    onChange={(iso) => setDraft((p) => (p ? { ...p, dueDate: iso } : p))}
                  />
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("शीर्षक *", "Title *")}</label>
                    <input className="field h-9 text-sm" required placeholder={tx("कार्य वा अभिलेखको शीर्षक", "Task or record title")} value={draft.title} onChange={(e) => setDraft((p) => (p ? { ...p, title: e.target.value } : p))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("प्राथमिकता", "Priority")}</label>
                    <select className="field h-9 text-sm" value={draft.priority} onChange={(e) => setDraft((p) => (p ? { ...p, priority: e.target.value as DeptRecordPriority } : p))}>
                      <option value="low">{tx("सामान्य", "Low")}</option>
                      <option value="medium">{tx("मध्यम", "Medium")}</option>
                      <option value="high">{tx("अति आवश्यक", "High")}</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("विवरण / एजेन्डा", "Description / agenda")}</label>
                    <textarea className="field min-h-24 text-sm" value={draft.description} onChange={(e) => setDraft((p) => (p ? { ...p, description: e.target.value } : p))} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200">{tx("निर्णय / उपलब्धि / प्रमाण लिङ्क", "Outcome / decision / evidence note")}</label>
                    <textarea className="field min-h-24 text-sm" value={draft.outcome} onChange={(e) => setDraft((p) => (p ? { ...p, outcome: e.target.value } : p))} />
                  </div>
                </div>
              }
            />
          )}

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
        </>
      )}
    </div>
  );
}
