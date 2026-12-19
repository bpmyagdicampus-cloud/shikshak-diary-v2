import { supabase } from "./supabase";

/** Allowlisted tables supporting uniform View / Edit / Active-Inactive / Delete actions */
export type ManageableTable =
  | "campus_notices"
  | "sqc_logs"
  | "sqc_issues"
  | "department_quality_records"
  | "department_budget_lines"
  | "department_expenses"
  | "department_supervisions"
  | "leave_requests"
  | "report_submissions";

export async function toggleRecordActive(
  table: ManageableTable,
  id: string,
  nextActive: boolean,
): Promise<string | null> {
  const { error } = await supabase.from(table).update({ is_active: nextActive }).eq("id", id);
  return error ? error.message : null;
}

export async function deleteRecordById(
  table: ManageableTable,
  id: string,
): Promise<string | null> {
  const { error } = await supabase.from(table).delete().eq("id", id);
  return error ? error.message : null;
}
