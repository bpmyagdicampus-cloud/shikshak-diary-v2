-- v45: Transparent 6-Dimension 360° Teacher Evaluation (includes Exam Outcomes)
-- Safe, idempotent migration with org_id RLS using public.is_super_admin().

create table if not exists public.teacher_360_evaluations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  teacher_user_id uuid not null references public.profiles(id) on delete cascade,
  teacher_name text not null default '',
  academic_year_label text not null default '2083/84',
  -- Dimension scores (each 0..100)
  self_score numeric(5,2) not null default 0,
  student_score numeric(5,2) not null default 0,
  student_response_count integer not null default 0,
  peer_score numeric(5,2) not null default 0,
  hod_score numeric(5,2) not null default 0,
  diary_cpd_score numeric(5,2) not null default 0,
  exam_score numeric(5,2) not null default 0,
  -- Configurable weights (sum = 100)
  w_self numeric(5,2) not null default 10,
  w_student numeric(5,2) not null default 20,
  w_peer numeric(5,2) not null default 15,
  w_hod numeric(5,2) not null default 20,
  w_diary_cpd numeric(5,2) not null default 20,
  w_exam numeric(5,2) not null default 15,
  -- Contextualized exam outcome metrics (fairness)
  exam_pass_pct numeric(5,2) not null default 0,
  exam_avg_score numeric(5,2) not null default 0,
  high_attendance_pass_pct numeric(5,2) not null default 0,
  subject_summary text not null default '',
  -- Feedback & action plan
  action_plan text not null default '',
  hod_remarks text not null default '',
  status text not null default 'draft', -- draft | submitted | verified
  updated_at timestamptz not null default now(),
  unique (org_id, teacher_user_id, academic_year_label)
);

create index if not exists idx_t360_org on public.teacher_360_evaluations(org_id);
create index if not exists idx_t360_teacher on public.teacher_360_evaluations(teacher_user_id);

alter table public.teacher_360_evaluations enable row level security;

drop policy if exists "t360_select" on public.teacher_360_evaluations;
create policy "t360_select" on public.teacher_360_evaluations
  for select using (
    public.is_super_admin()
    or teacher_user_id = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.org_id = teacher_360_evaluations.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and m.role in ('campus_admin', 'department_head')
    )
  );

drop policy if exists "t360_write" on public.teacher_360_evaluations;
create policy "t360_write" on public.teacher_360_evaluations
  for all using (
    public.is_super_admin()
    or teacher_user_id = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.org_id = teacher_360_evaluations.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and m.role in ('campus_admin', 'department_head')
    )
  )
  with check (
    public.is_super_admin()
    or teacher_user_id = auth.uid()
    or exists (
      select 1 from public.memberships m
      where m.org_id = teacher_360_evaluations.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and m.role in ('campus_admin', 'department_head')
    )
  );

notify pgrst, 'reload schema';
