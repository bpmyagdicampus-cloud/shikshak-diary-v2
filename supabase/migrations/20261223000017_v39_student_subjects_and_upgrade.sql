-- v39: Student Subject / Major Subject Assignment & Teacher Comments
-- Safe, idempotent migration (no destructive changes, RLS scoped by org_id).

-- 1. Student Subject Enrollment (allows assigning Major / Elective subjects per academic year
--    without editing student personal details).
create table if not exists public.student_subjects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_subject_id uuid not null references public.class_subjects(id) on delete cascade,
  academic_year_id uuid references public.academic_years(id) on delete set null,
  is_major boolean not null default false,
  created_at timestamptz not null default now(),
  unique (student_id, class_subject_id)
);

create index if not exists idx_student_subjects_org on public.student_subjects(org_id);
create index if not exists idx_student_subjects_student on public.student_subjects(student_id);
create index if not exists idx_student_subjects_cs on public.student_subjects(class_subject_id);

alter table public.student_subjects enable row level security;

drop policy if exists "student_subjects_select" on public.student_subjects;
create policy "student_subjects_select" on public.student_subjects
  for select using (
    public.is_super_admin()
    or exists (
      select 1 from public.memberships m
      where m.org_id = student_subjects.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

drop policy if exists "student_subjects_write" on public.student_subjects;
create policy "student_subjects_write" on public.student_subjects
  for all using (
    public.is_super_admin()
    or exists (
      select 1 from public.memberships m
      where m.org_id = student_subjects.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and m.role in ('campus_admin', 'department_head', 'teacher')
    )
  )
  with check (
    public.is_super_admin()
    or exists (
      select 1 from public.memberships m
      where m.org_id = student_subjects.org_id
        and m.user_id = auth.uid()
        and m.is_active = true
        and m.role in ('campus_admin', 'department_head', 'teacher')
    )
  );

-- 2. Optional Teacher Comment on individual assessment marks
alter table public.assessment_marks
  add column if not exists teacher_comment text default '';

-- 3. Optional Overall Teacher Comment on internal evaluation snapshots
alter table public.internal_evaluations
  add column if not exists overall_comment text default '';
