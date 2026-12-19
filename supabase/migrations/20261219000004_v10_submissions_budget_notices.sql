-- =====================================================================
-- v10 Ported Features from Shikshakdiary v1 (in v2 multi-tenant RLS standard):
-- 1. report_submissions: Teacher monthly / daily / annual report submission & approval inbox
-- 2. department_budget_lines & department_expenses: Dept budget approval & expenditure tracking
-- 3. campus_notices: Role-targeted time-bounded campus announcements
-- Safe to re-run.
-- =====================================================================

-- ---------- 1. Report Submissions (Monthly / Daily / Annual Plan) ----------
create table if not exists public.report_submissions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid references public.departments (id) on delete set null,
  teacher_user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('monthly', 'daily', 'annual')),
  period_key text not null check (char_length(trim(period_key)) >= 1 and char_length(period_key) <= 100),
  snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'submitted' check (status in ('submitted', 'returned', 'approved')),
  submitted_at timestamptz not null default now(),
  responded_by uuid references auth.users (id) on delete set null,
  responded_at timestamptz,
  response_note text not null default '',
  unique (org_id, teacher_user_id, kind, period_key)
);

create index if not exists report_submissions_org_status_idx on public.report_submissions (org_id, status, submitted_at desc);
create index if not exists report_submissions_teacher_idx on public.report_submissions (teacher_user_id, submitted_at desc);

alter table public.report_submissions enable row level security;
grant select, insert, update, delete on public.report_submissions to authenticated;

drop policy if exists submissions_select on public.report_submissions;
create policy submissions_select on public.report_submissions for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or teacher_user_id = auth.uid()
    or (department_id is not null and department_id in (select public.user_dept_ids()))
  );

drop policy if exists submissions_insert on public.report_submissions;
create policy submissions_insert on public.report_submissions for insert to authenticated
  with check (
    teacher_user_id = auth.uid()
    and org_id in (select public.user_active_org_ids())
  );

drop policy if exists submissions_update on public.report_submissions;
create policy submissions_update on public.report_submissions for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id is not null and department_id in (select public.user_dept_ids()) and teacher_user_id <> auth.uid())
    or (teacher_user_id = auth.uid() and status = 'returned')
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id is not null and department_id in (select public.user_dept_ids()) and teacher_user_id <> auth.uid())
    or (teacher_user_id = auth.uid() and status = 'submitted')
  );

drop policy if exists submissions_delete on public.report_submissions;
create policy submissions_delete on public.report_submissions for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
  );

-- ---------- 2. Department Budget Lines & Expenses ----------
create table if not exists public.department_budget_lines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  fiscal_year text not null default '',
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 200),
  category text not null default 'academic',
  requested_amount numeric(14,2) not null default 0 check (requested_amount >= 0),
  approved_amount numeric(14,2) not null default 0 check (approved_amount >= 0),
  status text not null default 'draft' check (status in ('draft', 'submitted', 'approved', 'rejected')),
  remarks text not null default '',
  created_by uuid not null references auth.users (id) on delete cascade,
  approved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dept_budget_lines_org_dept_idx on public.department_budget_lines (org_id, department_id);

drop trigger if exists trg_dept_budget_lines_touch on public.department_budget_lines;
create trigger trg_dept_budget_lines_touch before update on public.department_budget_lines
  for each row execute function public.touch_updated_at();

create table if not exists public.department_expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  budget_line_id uuid references public.department_budget_lines (id) on delete set null,
  expense_date date not null default current_date,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 200),
  vendor text not null default '',
  bill_no text not null default '',
  amount numeric(14,2) not null check (amount > 0),
  notes text not null default '',
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists dept_expenses_org_dept_idx on public.department_expenses (org_id, department_id, expense_date desc);

alter table public.department_budget_lines enable row level security;
alter table public.department_expenses enable row level security;
grant select, insert, update, delete on public.department_budget_lines to authenticated;
grant select, insert, update, delete on public.department_expenses to authenticated;

drop policy if exists budget_lines_select on public.department_budget_lines;
create policy budget_lines_select on public.department_budget_lines for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

drop policy if exists budget_lines_insert on public.department_budget_lines;
create policy budget_lines_insert on public.department_budget_lines for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_super_admin()
      or org_id in (select public.user_admin_org_ids())
      or department_id in (select public.user_dept_ids())
    )
  );

drop policy if exists budget_lines_update on public.department_budget_lines;
create policy budget_lines_update on public.department_budget_lines for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id in (select public.user_dept_ids()) and status in ('draft', 'rejected'))
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id in (select public.user_dept_ids()) and status in ('draft', 'submitted'))
  );

drop policy if exists budget_lines_delete on public.department_budget_lines;
create policy budget_lines_delete on public.department_budget_lines for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id in (select public.user_dept_ids()) and status = 'draft')
  );

drop policy if exists expenses_select on public.department_expenses;
create policy expenses_select on public.department_expenses for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

drop policy if exists expenses_insert on public.department_expenses;
create policy expenses_insert on public.department_expenses for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_super_admin()
      or org_id in (select public.user_admin_org_ids())
      or department_id in (select public.user_dept_ids())
    )
  );

drop policy if exists expenses_update on public.department_expenses;
create policy expenses_update on public.department_expenses for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

drop policy if exists expenses_delete on public.department_expenses;
create policy expenses_delete on public.department_expenses for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

-- ---------- 3. Campus Notices (Role-targeted Announcements) ----------
create table if not exists public.campus_notices (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 2 and char_length(title) <= 200),
  body text not null default '',
  severity text not null default 'info' check (severity in ('info', 'warning', 'urgent')),
  target_roles text[] not null default array['admin','department_head','teacher','student'],
  starts_on date not null default current_date,
  ends_on date,
  is_active boolean not null default true,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists campus_notices_org_active_idx on public.campus_notices (org_id, is_active, starts_on desc);

alter table public.campus_notices enable row level security;
grant select, insert, update, delete on public.campus_notices to authenticated;

drop policy if exists notices_select on public.campus_notices;
create policy notices_select on public.campus_notices for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_active_org_ids())
  );

drop policy if exists notices_write on public.campus_notices;
create policy notices_write on public.campus_notices for all to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
  );

-- ---------- 4. Extend audit_logs entity types ----------
alter table public.audit_logs drop constraint if exists audit_logs_entity_type_check;
alter table public.audit_logs
  add constraint audit_logs_entity_type_check
  check (entity_type in (
    'diary', 'course_unit', 'lesson_plan', 'student',
    'member', 'auth_user', 'sqc_log', 'sqc_issue',
    'department_quality', 'leave_request',
    'report_submission', 'budget_line', 'campus_notice'
  ));
