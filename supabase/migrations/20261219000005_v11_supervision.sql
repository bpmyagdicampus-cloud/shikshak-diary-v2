-- =====================================================================
-- v11 Department Supervision (Classroom Observation Rubric & Monthly Review)
-- Safe to re-run.
-- =====================================================================

create table if not exists public.department_supervisions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  observer_user_id uuid not null references auth.users (id) on delete cascade,
  observed_date date not null default current_date,
  teacher_name text not null check (char_length(trim(teacher_name)) >= 2 and char_length(teacher_name) <= 150),
  class_name text not null default '',
  subject_name text not null default '',
  topic text not null default '',
  duration text not null default '45 min',
  methods text[] not null default '{}',
  materials text[] not null default '{}',
  assessments text[] not null default '{}',
  punctuality text not null default 'punctual',
  time_pacing text not null default 'balanced',
  discipline text not null default 'conducive',
  board_work text not null default 'clear',
  strengths text not null default '',
  suggestions text not null default '',
  overall_rating integer check (overall_rating between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists dept_supervisions_org_dept_idx on public.department_supervisions (org_id, department_id, observed_date desc);

drop trigger if exists trg_dept_supervisions_touch on public.department_supervisions;
create trigger trg_dept_supervisions_touch before update on public.department_supervisions
  for each row execute function public.touch_updated_at();

create table if not exists public.department_monthly_reviews (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  department_id uuid not null references public.departments (id) on delete cascade,
  period_key text not null check (char_length(trim(period_key)) >= 1 and char_length(period_key) <= 40),
  summary text not null default '',
  challenges text not null default '',
  action_plan text not null default '',
  updated_by uuid not null references auth.users (id) on delete cascade,
  updated_at timestamptz not null default now(),
  unique (org_id, department_id, period_key)
);

create index if not exists dept_monthly_reviews_idx on public.department_monthly_reviews (org_id, department_id, period_key);

alter table public.department_supervisions enable row level security;
alter table public.department_monthly_reviews enable row level security;
grant select, insert, update, delete on public.department_supervisions to authenticated;
grant select, insert, update, delete on public.department_monthly_reviews to authenticated;

drop policy if exists supervisions_select on public.department_supervisions;
create policy supervisions_select on public.department_supervisions for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
    or observer_user_id = auth.uid()
  );

drop policy if exists supervisions_write on public.department_supervisions;
create policy supervisions_write on public.department_supervisions for all to authenticated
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

drop policy if exists monthly_reviews_select on public.department_monthly_reviews;
create policy monthly_reviews_select on public.department_monthly_reviews for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or department_id in (select public.user_dept_ids())
  );

drop policy if exists monthly_reviews_write on public.department_monthly_reviews;
create policy monthly_reviews_write on public.department_monthly_reviews for all to authenticated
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

alter table public.audit_logs drop constraint if exists audit_logs_entity_type_check;
alter table public.audit_logs
  add constraint audit_logs_entity_type_check
  check (entity_type in (
    'diary', 'course_unit', 'lesson_plan', 'student',
    'member', 'auth_user', 'sqc_log', 'sqc_issue',
    'department_quality', 'leave_request',
    'report_submission', 'budget_line', 'campus_notice',
    'department_supervision'
  ));
