-- =====================================================================
-- v9 Department Administrative / Quality Work (QAA) & Leave Management
-- Safe to re-run.
-- =====================================================================

-- ---------- 1. Department Administrative & Quality (QAA) Records ----------
create table if not exists public.department_quality_records (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  record_type text not null default 'admin_task'
    check (record_type in ('admin_task', 'meeting', 'qaa_evidence', 'audit', 'improvement')),
  record_date date not null default current_date,
  due_date date,
  title text not null check (char_length(trim(title)) >= 3 and char_length(title) <= 200),
  description text not null default '',
  outcome text not null default '',
  priority text not null default 'medium' check (priority in ('low', 'medium', 'high')),
  status text not null default 'pending' check (status in ('pending', 'in_progress', 'completed', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dept_qaa_org_dept_idx on public.department_quality_records (org_id, department_id, record_date desc);
create index if not exists dept_qaa_status_idx on public.department_quality_records (org_id, status);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_dept_qaa_touch on public.department_quality_records;
create trigger trg_dept_qaa_touch before update on public.department_quality_records
  for each row execute function public.touch_updated_at();

alter table public.department_quality_records enable row level security;
grant select, insert, update, delete on public.department_quality_records to authenticated;

drop policy if exists dept_qaa_select on public.department_quality_records;
create policy dept_qaa_select on public.department_quality_records for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
    or exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.org_id = department_quality_records.org_id
        and m.department_id = department_quality_records.department_id
        and m.is_active
    )
  );

drop policy if exists dept_qaa_insert on public.department_quality_records;
create policy dept_qaa_insert on public.department_quality_records for insert to authenticated
  with check (
    created_by = auth.uid()
    and (
      public.is_super_admin()
      or org_id in (select public.user_admin_org_ids())
      or department_id in (select public.user_dept_ids())
    )
  );

drop policy if exists dept_qaa_update on public.department_quality_records;
create policy dept_qaa_update on public.department_quality_records for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

drop policy if exists dept_qaa_delete on public.department_quality_records;
create policy dept_qaa_delete on public.department_quality_records for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (created_by = auth.uid() and department_id in (select public.user_dept_ids()))
  );

-- ---------- 2. Leave Requests ----------
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid references public.departments (id) on delete set null,
  user_id uuid not null references auth.users (id) on delete cascade,
  leave_type text not null default 'casual'
    check (leave_type in ('casual', 'sick', 'official', 'academic', 'other')),
  start_date date not null,
  end_date date not null,
  reason text not null check (char_length(trim(reason)) >= 3),
  substitute_note text not null default '',
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decision_note text not null default '',
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leave_dates_valid check (end_date >= start_date)
);

create index if not exists leave_requests_org_status_idx on public.leave_requests (org_id, status, start_date desc);
create index if not exists leave_requests_user_idx on public.leave_requests (user_id, start_date desc);

drop trigger if exists trg_leave_requests_touch on public.leave_requests;
create trigger trg_leave_requests_touch before update on public.leave_requests
  for each row execute function public.touch_updated_at();

alter table public.leave_requests enable row level security;
grant select, insert, update, delete on public.leave_requests to authenticated;

drop policy if exists leave_select on public.leave_requests;
create policy leave_select on public.leave_requests for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or user_id = auth.uid()
    or (department_id is not null and department_id in (select public.user_dept_ids()))
  );

drop policy if exists leave_insert on public.leave_requests;
create policy leave_insert on public.leave_requests for insert to authenticated
  with check (
    user_id = auth.uid()
    and org_id in (select public.user_active_org_ids())
  );

drop policy if exists leave_update on public.leave_requests;
create policy leave_update on public.leave_requests for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id is not null and department_id in (select public.user_dept_ids()))
    or (user_id = auth.uid() and status = 'pending')
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (department_id is not null and department_id in (select public.user_dept_ids()))
    or (user_id = auth.uid() and status in ('pending', 'cancelled'))
  );

drop policy if exists leave_delete on public.leave_requests;
create policy leave_delete on public.leave_requests for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (user_id = auth.uid() and status = 'pending')
  );

-- ---------- 3. Extend audit_logs allowed entity types ----------
alter table public.audit_logs drop constraint if exists audit_logs_entity_type_check;
alter table public.audit_logs
  add constraint audit_logs_entity_type_check
  check (entity_type in (
    'diary', 'course_unit', 'lesson_plan', 'student',
    'member', 'auth_user', 'sqc_log', 'sqc_issue',
    'department_quality', 'leave_request'
  ));
