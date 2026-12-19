import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Save, X } from "lucide-react";
import { useT } from "../../lib/i18n";
import { useAuth } from "../../lib/auth";
import { useAuthStore } from "../../lib/store";
import { supabase } from "../../lib/supabase";
import { displayDate } from "../../lib/dates";
import { todayIso } from "../../lib/calendarDays";
import { deleteRecordById, toggleRecordActive } from "../../lib/recordCrud";
import RecordActionsBar from "../common/RecordActionsBar";
import RecordDetailModal from "../common/RecordDetailModal";
import { useDepartmentBudget, type BudgetLineRow, type BudgetLineStatus, type ExpenseRow } from "../../hooks/useDepartmentBudget";
import type { DeptOption } from "../../hooks/useDepartmentQaa";

const fmtMoney = (n: number, sym: string) => `${sym} ${Number(n || 0).toLocaleString("en-IN")}`;

export default function BudgetPanel({ departments }: { departments: DeptOption[] }) {
  const { tx, pick } = useT();
  const cur = tx("रु.", "NPR");
  const { can } = useAuth();
  const datePref = useAuthStore((s) => s.profile?.datePref ?? "bs");
  const budget = useDepartmentBudget();
  const isAdmin = can.campusAdmin || can.superAdmin;
  const canManage = isAdmin || can.deptHead;

  const [editingLineId, setEditingLineId] = useState<string | null>(null);
  const [viewingLine, setViewingLine] = useState<BudgetLineRow | null>(null);
  const [deptId, setDeptId] = useState("");
  const [fiscalYear, setFiscalYear] = useState("");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("academic");
  const [requestedAmount, setRequestedAmount] = useState<number>(0);
  const [remarks, setRemarks] = useState("");

  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [viewingExp, setViewingExp] = useState<ExpenseRow | null>(null);
  const [expDeptId, setExpDeptId] = useState("");
  const [expLineId, setExpLineId] = useState("");
  const [expDate, setExpDate] = useState(todayIso());
  const [expTitle, setExpTitle] = useState("");
  const [expVendor, setExpVendor] = useState("");
  const [expBillNo, setExpBillNo] = useState("");
  const [expAmount, setExpAmount] = useState<number>(0);
  const [expNotes, setExpNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const deptLabel = (id: string) => {
    const d = departments.find((x) => x.id === id);
    return d ? pick(d.name, d.nameEn) : "—";
  };

  const statusLabel = (s: BudgetLineStatus) =>
    ({
      draft: tx("मस्यौदा", "Draft"),
      submitted: tx("पेश गरिएको", "Submitted"),
      approved: tx("स्वीकृत", "Approved"),
      rejected: tx("अस्वीकृत", "Rejected"),
    })[s];

  const totals = useMemo(() => {
    const activeLines = budget.lines.filter((l) => l.isActive);
    const activeExp = budget.expenses.filter((e) => e.isActive);
    const requested = activeLines.reduce((a, b) => a + b.requestedAmount, 0);
    const approved = activeLines.filter((l) => l.status === "approved").reduce((a, b) => a + b.approvedAmount, 0);
    const spent = activeExp.reduce((a, b) => a + b.amount, 0);
    return { requested, approved, spent, balance: approved - spent };
  }, [budget.lines, budget.expenses]);

  if (!canManage) {
    return (
      <div className="card text-sm text-slate-500">
        {tx("बजेट र खर्च विवरण विभागीय प्रमुख र क्याम्पस प्रशासनले मात्र हेर्न सक्छन्।", "Budget and expenditure records are visible only to Department Heads and Campus Administration.")}
      </div>
    );
  }

  const resetLine = () => {
    setEditingLineId(null);
    setTitle("");
    setRequestedAmount(0);
    setRemarks("");
  };

  const startEditLine = (l: BudgetLineRow) => {
    setEditingLineId(l.id);
    setDeptId(l.departmentId);
    setFiscalYear(l.fiscalYear);
    setTitle(l.title);
    setCategory(l.category);
    setRequestedAmount(l.requestedAmount);
    setRemarks(l.remarks);
  };

  const resetExp = () => {
    setEditingExpId(null);
    setExpTitle("");
    setExpVendor("");
    setExpBillNo("");
    setExpAmount(0);
    setExpNotes("");
  };

  const startEditExp = (x: ExpenseRow) => {
    setEditingExpId(x.id);
    setExpDeptId(x.departmentId);
    setExpLineId(x.budgetLineId ?? "");
    setExpDate(x.expenseDate);
    setExpTitle(x.title);
    setExpVendor(x.vendor);
    setExpBillNo(x.billNo);
    setExpAmount(x.amount);
    setExpNotes(x.notes);
  };

  const submitLine = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = deptId || departments[0]?.id || "";
    if (!targetDept || !title.trim()) return toast.error(tx("विभाग र शीर्षक अनिवार्य छ।", "Department and title are required."));
    setBusy(true);
    if (editingLineId) {
      const { error } = await supabase
        .from("department_budget_lines")
        .update({ department_id: targetDept, fiscal_year: fiscalYear.trim(), title: title.trim(), category: category.trim(), requested_amount: requestedAmount, remarks: remarks.trim() })
        .eq("id", editingLineId);
      setBusy(false);
      if (error) toast.error(error.message);
      else { toast.success(tx("बजेट शीर्षक अद्यावधिक भयो", "Budget line updated")); resetLine(); void budget.reload(); }
      return;
    }
    const err = await budget.addLine({ departmentId: targetDept, fiscalYear, title, category, requestedAmount, remarks });
    setBusy(false);
    if (err) toast.error(err);
    else { toast.success(tx("बजेट शीर्षक थपियो", "Budget line added")); resetLine(); }
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDept = expDeptId || departments[0]?.id || "";
    if (!targetDept || !expTitle.trim() || expAmount <= 0) return toast.error(tx("विभाग, शीर्षक र रकम अनिवार्य छ।", "Department, title, and amount are required."));
    setBusy(true);
    if (editingExpId) {
      const { error } = await supabase
        .from("department_expenses")
        .update({ department_id: targetDept, budget_line_id: expLineId || null, expense_date: expDate, title: expTitle.trim(), vendor: expVendor.trim(), bill_no: expBillNo.trim(), amount: expAmount, notes: expNotes.trim() })
        .eq("id", editingExpId);
      setBusy(false);
      if (error) toast.error(error.message);
      else { toast.success(tx("खर्च अभिलेख अद्यावधिक भयो", "Expense updated")); resetExp(); void budget.reload(); }
      return;
    }
    const err = await budget.addExpense({ departmentId: targetDept, budgetLineId: expLineId, expenseDate: expDate, title: expTitle, vendor: expVendor, billNo: expBillNo, amount: expAmount, notes: expNotes });
    setBusy(false);
    if (err) toast.error(err);
    else { toast.success(tx("खर्च अभिलेख सुरक्षित भयो", "Expense recorded")); resetExp(); }
  };

  return (
    <div className="space-y-6">
      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("माग गरिएको बजेट", "Requested")}</div><div className="mt-1 text-lg font-semibold">{fmtMoney(totals.requested, cur)}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("स्वीकृत बजेट", "Approved")}</div><div className="mt-1 text-lg font-semibold text-emerald-700">{fmtMoney(totals.approved, cur)}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("कुल खर्च", "Spent")}</div><div className="mt-1 text-lg font-semibold text-amber-700">{fmtMoney(totals.spent, cur)}</div></div>
        <div className="card p-4"><div className="text-xs text-slate-500">{tx("बाँकी मौज्दात", "Balance")}</div><div className="mt-1 text-lg font-semibold">{fmtMoney(totals.balance, cur)}</div></div>
      </div>

      {budget.error && <div className="card text-sm text-red-700">{budget.error}</div>}

      {/* Add / Edit Budget Line */}
      <form onSubmit={submitLine} className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">{editingLineId ? tx("बजेट शीर्षक सम्पादन", "Edit budget line") : tx("नयाँ बजेट शीर्षक", "New budget line")}</h3>
          {editingLineId && <button type="button" onClick={resetLine} className="btn-ghost text-xs"><X className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रद्द", "Cancel")}</button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select className="field" value={deptId} onChange={(e) => setDeptId(e.target.value)} required>
            <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
          </select>
          <input className="field" placeholder={tx("आर्थिक वर्ष (जस्तै 2082/83)", "Fiscal year")} value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} />
          <input className="field" required placeholder={tx("बजेट शीर्षक", "Budget title")} value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="field" type="number" min={0} required placeholder={tx("माग रकम", "Requested amount")} value={requestedAmount || ""} onChange={(e) => setRequestedAmount(Number(e.target.value))} />
          <input className="field" placeholder={tx("श्रेणी (academic/lab/event)", "Category")} value={category} onChange={(e) => setCategory(e.target.value)} />
          <input className="field sm:col-span-3" placeholder={tx("कैफियत (वैकल्पिक)", "Remarks (optional)")} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </div>
        <button type="submit" disabled={busy} className="btn-primary">
          {editingLineId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {editingLineId ? tx("अद्यावधिक गर्नुहोस्", "Save changes") : tx("बजेट शीर्षक थप्नुहोस्", "Add budget line")}
        </button>
      </form>

      {/* Budget Lines List */}
      <div className="card overflow-x-auto">
        <h3 className="mb-3 text-base font-semibold">{tx("बजेट शीर्षक सूची", "Budget lines")}</h3>
        {!budget.lines.length ? (
          <p className="text-sm text-slate-500">{tx("कुनै बजेट शीर्षक छैन।", "No budget lines yet.")}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                <th className="py-2 pr-3">{tx("विभाग", "Department")}</th>
                <th className="py-2 pr-3">{tx("शीर्षक", "Title")}</th>
                <th className="py-2 pr-3">{tx("माग रकम", "Requested")}</th>
                <th className="py-2 pr-3">{tx("स्वीकृत", "Approved")}</th>
                <th className="py-2 pr-3">{tx("स्थिति", "Status")}</th>
                <th className="py-2 pr-3">{tx("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {budget.lines.map((l) => (
                <tr key={l.id} className={`border-b border-slate-100 dark:border-slate-800 ${!l.isActive ? "opacity-60" : ""}`}>
                  <td className="py-2 pr-3">{deptLabel(l.departmentId)}</td>
                  <td className="py-2 pr-3">{l.title}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{fmtMoney(l.requestedAmount, cur)}</td>
                  <td className="py-2 pr-3 whitespace-nowrap">{fmtMoney(l.approvedAmount, cur)}</td>
                  <td className="py-2 pr-3"><span className={`badge ${l.status === "approved" ? "badge-success" : l.status === "rejected" ? "badge-danger" : "badge-warning"}`}>{statusLabel(l.status)}</span></td>
                  <td className="py-2 pr-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {l.status === "draft" && (
                        <button type="button" className="btn-ghost text-xs" onClick={() => void budget.approveLine(l.id, "submitted")}>{tx("पेश", "Submit")}</button>
                      )}
                      {isAdmin && l.status === "submitted" && (
                        <button type="button" className="btn-primary text-xs" onClick={() => {
                          const raw = window.prompt(tx("स्वीकृत रकम:", "Approved amount:"), String(l.requestedAmount));
                          if (raw === null) return;
                          void budget.approveLine(l.id, "approved", Number(raw));
                        }}>{tx("स्वीकृत", "Approve")}</button>
                      )}
                      <RecordActionsBar
                        compact
                        onView={() => setViewingLine(l)}
                        onEdit={() => startEditLine(l)}
                        onToggleActive={async () => {
                          const err = await toggleRecordActive("department_budget_lines", l.id, !l.isActive);
                          if (err) toast.error(err);
                          else { toast.success(!l.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void budget.reload(); }
                        }}
                        isActive={l.isActive}
                        onDelete={async () => {
                          if (!window.confirm(tx("यो बजेट शीर्षक मेटाउने?", "Delete this budget line?"))) return;
                          const err = await deleteRecordById("department_budget_lines", l.id);
                          if (err) toast.error(err);
                          else { toast.success(tx("मेटियो", "Deleted")); void budget.reload(); }
                        }}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Add / Edit Expense */}
      <form onSubmit={submitExpense} className="card space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-semibold">{editingExpId ? tx("खर्च अभिलेख सम्पादन", "Edit expense") : tx("नयाँ खर्च अभिलेख", "Record expense")}</h3>
          {editingExpId && <button type="button" onClick={resetExp} className="btn-ghost text-xs"><X className="h-3.5 w-3.5" aria-hidden="true" /> {tx("रद्द", "Cancel")}</button>}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <select className="field" value={expDeptId} onChange={(e) => setExpDeptId(e.target.value)} required>
            <option value="">{tx("विभाग छान्नुहोस्…", "Select department…")}</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{pick(d.name, d.nameEn)}</option>)}
          </select>
          <select className="field" value={expLineId} onChange={(e) => setExpLineId(e.target.value)}>
            <option value="">{tx("बजेट शीर्षक (वैकल्पिक)", "Budget line (optional)")}</option>
            {budget.lines.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
          </select>
          <input className="field" type="date" required value={expDate} onChange={(e) => setExpDate(e.target.value)} />
          <input className="field" type="number" min={1} required placeholder={tx("रकम", "Amount")} value={expAmount || ""} onChange={(e) => setExpAmount(Number(e.target.value))} />
          <input className="field sm:col-span-2" required placeholder={tx("खर्च विवरण / शीर्षक", "Expense title")} value={expTitle} onChange={(e) => setExpTitle(e.target.value)} />
          <input className="field" placeholder={tx("विक्रेता / फर्म", "Vendor")} value={expVendor} onChange={(e) => setExpVendor(e.target.value)} />
          <input className="field" placeholder={tx("बिल नं", "Bill no.")} value={expBillNo} onChange={(e) => setExpBillNo(e.target.value)} />
        </div>
        <button type="submit" disabled={busy} className="btn-primary">
          {editingExpId ? <Save className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          {editingExpId ? tx("अद्यावधिक गर्नुहोस्", "Save changes") : tx("खर्च सुरक्षित गर्नुहोस्", "Save expense")}
        </button>
      </form>

      {/* Expenses List */}
      <div className="card overflow-x-auto">
        <h3 className="mb-3 text-base font-semibold">{tx("खर्च अभिलेख सूची", "Recorded expenses")}</h3>
        {!budget.expenses.length ? (
          <p className="text-sm text-slate-500">{tx("कुनै खर्च अभिलेख छैन।", "No expenses recorded yet.")}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 dark:border-slate-700">
                <th className="py-2 pr-3">{tx("मिति", "Date")}</th>
                <th className="py-2 pr-3">{tx("विभाग", "Department")}</th>
                <th className="py-2 pr-3">{tx("विवरण", "Title")}</th>
                <th className="py-2 pr-3">{tx("विक्रेता", "Vendor")}</th>
                <th className="py-2 pr-3">{tx("रकम", "Amount")}</th>
                <th className="py-2 pr-3">{tx("कार्य", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {budget.expenses.map((x) => (
                <tr key={x.id} className={`border-b border-slate-100 dark:border-slate-800 ${!x.isActive ? "opacity-60" : ""}`}>
                  <td className="py-2 pr-3 whitespace-nowrap">{displayDate(x.expenseDate, datePref)}</td>
                  <td className="py-2 pr-3">{deptLabel(x.departmentId)}</td>
                  <td className="py-2 pr-3">{x.title}</td>
                  <td className="py-2 pr-3">{x.vendor || "—"}</td>
                  <td className="py-2 pr-3 whitespace-nowrap font-medium">{fmtMoney(x.amount, cur)}</td>
                  <td className="py-2 pr-3">
                    <RecordActionsBar
                      compact
                      onView={() => setViewingExp(x)}
                      onEdit={() => startEditExp(x)}
                      onToggleActive={async () => {
                        const err = await toggleRecordActive("department_expenses", x.id, !x.isActive);
                        if (err) toast.error(err);
                        else { toast.success(!x.isActive ? tx("सक्रिय गरियो", "Activated") : tx("निष्क्रिय गरियो", "Deactivated")); void budget.reload(); }
                      }}
                      isActive={x.isActive}
                      onDelete={async () => {
                        if (!window.confirm(tx("यो खर्च अभिलेख मेटाउने?", "Delete this expense?"))) return;
                        const err = await deleteRecordById("department_expenses", x.id);
                        if (err) toast.error(err);
                        else { toast.success(tx("मेटियो", "Deleted")); void budget.reload(); }
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {viewingLine && (
        <RecordDetailModal
          title={viewingLine.title}
          subtitle={`${deptLabel(viewingLine.departmentId)} · ${viewingLine.fiscalYear || "—"}`}
          isActive={viewingLine.isActive}
          fields={[
            { label: tx("विभाग", "Department"), value: deptLabel(viewingLine.departmentId) },
            { label: tx("आर्थिक वर्ष", "Fiscal year"), value: viewingLine.fiscalYear },
            { label: tx("श्रेणी", "Category"), value: viewingLine.category },
            { label: tx("माग रकम", "Requested"), value: fmtMoney(viewingLine.requestedAmount, cur) },
            { label: tx("स्वीकृत रकम", "Approved"), value: fmtMoney(viewingLine.approvedAmount, cur) },
            { label: tx("स्थिति", "Status"), value: statusLabel(viewingLine.status) },
            { label: tx("कैफियत", "Remarks"), value: viewingLine.remarks },
          ]}
          onClose={() => setViewingLine(null)}
        />
      )}

      {viewingExp && (
        <RecordDetailModal
          title={viewingExp.title}
          subtitle={`${deptLabel(viewingExp.departmentId)} · ${displayDate(viewingExp.expenseDate, datePref)}`}
          isActive={viewingExp.isActive}
          fields={[
            { label: tx("विभाग", "Department"), value: deptLabel(viewingExp.departmentId) },
            { label: tx("मिति", "Date"), value: displayDate(viewingExp.expenseDate, datePref) },
            { label: tx("रकम", "Amount"), value: fmtMoney(viewingExp.amount, cur) },
            { label: tx("विक्रेता", "Vendor"), value: viewingExp.vendor },
            { label: tx("बिल नं", "Bill no."), value: viewingExp.billNo },
            { label: tx("टिप्पणी", "Notes"), value: viewingExp.notes },
          ]}
          onClose={() => setViewingExp(null)}
        />
      )}
    </div>
  );
}
