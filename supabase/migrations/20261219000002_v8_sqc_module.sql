-- =====================================================================
-- v8 Student Quality Control (SQC) Module
-- 1. sqc_logs: Daily class monitoring by SQC representatives
--    (teacher taught/not taught, scheduled/arrival/departure times,
--     topic covered, creative activities, quality rating, remarks)
-- 2. sqc_issues: Teaching/learning problems & solution requests
--    (category, priority, requested solution, resolution workflow)
-- Safe to re-run.
-- =====================================================================

create table if not exists public.sqc_logs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects (id) on delete cascade,
  section_id uuid not null references public.sections (id) on delete cascade,
  reporter_user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null default current_date,
  period_no integer not null default 1 check (period_no between 1 and 12),
  teacher_status text not null default 'taught'
    check (teacher_status in ('taught', 'not_taught', 'substitute', 'holiday', 'cancelled')),
  scheduled_start time,
  actual_arrival time,
  actual_departure time,
  topic_covered text not null default '',
  creative_activities text not null default '',
  quality_rating integer check (quality_rating between 1 and 5),
  remarks text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sqc_logs_org_date_idx on public.sqc_logs (org_id, log_date desc);
create index if not exists sqc_logs_cs_date_idx on public.sqc_logs (class_subject_id, log_date desc);
create index if not exists sqc_logs_section_idx on public.sqc_logs (section_id, log_date desc);

create table if not exists public.sqc_issues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  class_subject_id uuid references public.class_subjects (id) on delete set null,
  section_id uuid references public.sections (id) on delete set null,
  reporter_user_id uuid not null references auth.users (id) on delete cascade,
  category text not null default 'teaching'
    check (category in ('teaching', 'punctuality', 'syllabus', 'resources', 'environment', 'other')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  title text not null check (char_length(trim(title)) >= 3 and char_length(title) <= 200),
  description text not null default '',
  requested_solution text not null default '',
  status text not null default 'open'
    check (status in ('open', 'in_review', 'resolved', 'rejected')),
  resolution_note text not null default '',
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sqc_issues_org_status_idx on public.sqc_issues (org_id, status, created_at desc);
create index if not exists sqc_issues_section_idx on public.sqc_issues (section_id, created_at desc);

-- Auto-fill org_id from class_subject / section
create or replace function public.fill_sqc_org()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.org_id is null and new.section_id is not null then
    select s.org_id into new.org_id from public.sections s where s.id = new.section_id;
  end if;
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_sqc_logs_org on public.sqc_logs;
create trigger trg_sqc_logs_org before insert or update on public.sqc_logs
  for each row execute function public.fill_sqc_org();

drop trigger if exists trg_sqc_issues_org on public.sqc_issues;
create trigger trg_sqc_issues_org before insert or update on public.sqc_issues
  for each row execute function public.fill_sqc_org();

-- Helper: Is the authenticated user an active SQC rep for this section?
create or replace function public.is_sqc_rep_for_section(p_section_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.section_students ss
    join public.students st on st.id = ss.student_id
    where ss.section_id = p_section_id
      and ss.is_sqc_rep = true
      and st.user_id = auth.uid()
  );
$$;

-- Helper: Is the authenticated user a student in this section?
create or replace function public.is_student_in_section(p_section_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.section_students ss
    join public.students st on st.id = ss.student_id
    where ss.section_id = p_section_id
      and st.user_id = auth.uid()
  );
$$;

-- Helper: Is this section inside the HOD's department(s)?
create or replace function public.section_in_my_departments(p_section_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.sections s
    join public.classes c on c.id = s.class_id
    join public.programs p on p.id = c.program_id
    where s.id = p_section_id
      and p.department_id in (select public.user_dept_ids())
  );
$$;

revoke execute on function public.is_sqc_rep_for_section(uuid) from public, anon;
revoke execute on function public.is_student_in_section(uuid) from public, anon;
revoke execute on function public.section_in_my_departments(uuid) from public, anon;
grant execute on function public.is_sqc_rep_for_section(uuid) to authenticated;
grant execute on function public.is_student_in_section(uuid) to authenticated;
grant execute on function public.section_in_my_departments(uuid) to authenticated;

-- ---------- RLS: sqc_logs ----------
alter table public.sqc_logs enable row level security;
grant select, insert, update, delete on public.sqc_logs to authenticated;

drop policy if exists sqc_logs_select on public.sqc_logs;
create policy sqc_logs_select on public.sqc_logs for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or public.section_in_my_departments(section_id)
    or public.teaches_class_subject(class_subject_id)
    or public.is_student_in_section(section_id)
  );

drop policy if exists sqc_logs_insert on public.sqc_logs;
create policy sqc_logs_insert on public.sqc_logs for insert to authenticated
  with check (
    reporter_user_id = auth.uid()
    and (
      public.is_super_admin()
      or org_id in (select public.user_admin_org_ids())
      or public.is_sqc_rep_for_section(section_id)
    )
  );

drop policy if exists sqc_logs_update on public.sqc_logs;
create policy sqc_logs_update on public.sqc_logs for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (reporter_user_id = auth.uid() and log_date >= current_date - 3)
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (reporter_user_id = auth.uid() and log_date >= current_date - 3)
  );

drop policy if exists sqc_logs_delete on public.sqc_logs;
create policy sqc_logs_delete on public.sqc_logs for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (reporter_user_id = auth.uid() and log_date >= current_date - 1)
  );

-- ---------- RLS: sqc_issues ----------
alter table public.sqc_issues enable row level security;
grant select, insert, update, delete on public.sqc_issues to authenticated;

drop policy if exists sqc_issues_select on public.sqc_issues;
create policy sqc_issues_select on public.sqc_issues for select to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (section_id is not null and public.section_in_my_departments(section_id))
    or (class_subject_id is not null and public.teaches_class_subject(class_subject_id))
    or reporter_user_id = auth.uid()
    or (section_id is not null and public.is_student_in_section(section_id))
  );

drop policy if exists sqc_issues_insert on public.sqc_issues;
create policy sqc_issues_insert on public.sqc_issues for insert to authenticated
  with check (
    reporter_user_id = auth.uid()
    and org_id in (select public.user_active_org_ids())
  );

drop policy if exists sqc_issues_update on public.sqc_issues;
create policy sqc_issues_update on public.sqc_issues for update to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (section_id is not null and public.section_in_my_departments(section_id))
    or (reporter_user_id = auth.uid() and status = 'open')
  )
  with check (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
    or (section_id is not null and public.section_in_my_departments(section_id))
    or (reporter_user_id = auth.uid() and status = 'open')
  );

drop policy if exists sqc_issues_delete on public.sqc_issues;
create policy sqc_issues_delete on public.sqc_issues for delete to authenticated
  using (
    public.is_super_admin()
    or org_id in (select public.user_admin_org_ids())
  );
