import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../lib/store";
import { asRows } from "../lib/crud";

export type BudgetLineStatus = "draft" | "submitted" | "approved" | "rejected";

export interface BudgetLineRow {
  id: string;
  departmentId: string;
  fiscalYear: string;
  title: string;
  category: string;
  requestedAmount: number;
  approvedAmount: number;
  status: BudgetLineStatus;
  remarks: string;
  isActive: boolean;
}

export interface ExpenseRow {
  id: string;
  departmentId: string;
  budgetLineId: string | null;
  expenseDate: string;
  title: string;
  vendor: string;
  billNo: string;
  amount: number;
  notes: string;
  isActive: boolean;
}

export function useDepartmentBudget() {
  const orgId = useAuthStore((s) => s.currentCampusId);
  const userId = useAuthStore((s) => s.session?.user.id ?? null);

  const [lines, setLines] = useState<BudgetLineRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!orgId) {
      setLines([]);
      setExpenses([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [lRes, eRes] = await Promise.all([
        supabase.from("department_budget_lines").select("*").eq("org_id", orgId).order("created_at", { ascending: false }),
        supabase.from("department_expenses").select("*").eq("org_id", orgId).order("expense_date", { ascending: false }),
      ]);
      if (lRes.error) throw lRes.error;
      if (eRes.error) throw eRes.error;

      setLines(
        asRows<{
          id: string; department_id: string; fiscal_year: string; title: string; category: string;
          requested_amount: number; approved_amount: number; status: BudgetLineStatus; remarks: string;
        }>(lRes.data).map((r) => ({
          id: r.id,
          departmentId: r.department_id,
          fiscalYear: r.fiscal_year,
          title: r.title,
          category: r.category,
          requestedAmount: Number(r.requested_amount),
          approvedAmount: Number(r.approved_amount),
          status: r.status,
          remarks: r.remarks,
          isActive: (r as { is_active?: boolean }).is_active !== false,
        })),
      );
      setExpenses(
        asRows<{
          id: string; department_id: string; budget_line_id: string | null; expense_date: string;
          title: string; vendor: string; bill_no: string; amount: number; notes: string;
        }>(eRes.data).map((r) => ({
          id: r.id,
          departmentId: r.department_id,
          budgetLineId: r.budget_line_id,
          expenseDate: r.expense_date,
          title: r.title,
          vendor: r.vendor,
          billNo: r.bill_no,
          amount: Number(r.amount),
          notes: r.notes,
          isActive: (r as { is_active?: boolean }).is_active !== false,
        })),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const addLine = async (d: {
    departmentId: string;
    fiscalYear: string;
    title: string;
    category: string;
    requestedAmount: number;
    remarks: string;
  }): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("department_budget_lines").insert({
      org_id: orgId,
      department_id: d.departmentId,
      fiscal_year: d.fiscalYear.trim(),
      title: d.title.trim(),
      category: d.category.trim() || "academic",
      requested_amount: d.requestedAmount,
      remarks: d.remarks.trim(),
      created_by: userId,
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  const approveLine = async (id: string, status: BudgetLineStatus, approvedAmount?: number): Promise<string | null> => {
    if (!userId) return "Not signed in";
    const patch: Record<string, unknown> = { status };
    if (status === "approved") {
      patch.approved_amount = approvedAmount ?? 0;
      patch.approved_by = userId;
    }
    const { error: err } = await supabase.from("department_budget_lines").update(patch).eq("id", id);
    if (err) return err.message;
    await reload();
    return null;
  };

  const addExpense = async (d: {
    departmentId: string;
    budgetLineId: string;
    expenseDate: string;
    title: string;
    vendor: string;
    billNo: string;
    amount: number;
    notes: string;
  }): Promise<string | null> => {
    if (!orgId || !userId) return "Not signed in";
    const { error: err } = await supabase.from("department_expenses").insert({
      org_id: orgId,
      department_id: d.departmentId,
      budget_line_id: d.budgetLineId || null,
      expense_date: d.expenseDate,
      title: d.title.trim(),
      vendor: d.vendor.trim(),
      bill_no: d.billNo.trim(),
      amount: d.amount,
      notes: d.notes.trim(),
      created_by: userId,
    });
    if (err) return err.message;
    await reload();
    return null;
  };

  return { lines, expenses, loading, error, reload, addLine, approveLine, addExpense };
}
