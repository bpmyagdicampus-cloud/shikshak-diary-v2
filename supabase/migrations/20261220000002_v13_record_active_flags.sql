-- =====================================================================
-- v13 Standardized Active/Inactive flags across all entry tables
-- Enables View / Edit / Delete / Active-Inactive governance uniformly.
-- Safe to re-run (skips tables not yet created).
-- =====================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'sqc_logs',
    'sqc_issues',
    'department_quality_records',
    'department_budget_lines',
    'department_expenses',
    'department_supervisions',
    'leave_requests',
    'report_submissions'
  ]
  loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) then
      execute format('alter table public.%I add column if not exists is_active boolean not null default true;', tbl);
    end if;
  end loop;
end $$;
