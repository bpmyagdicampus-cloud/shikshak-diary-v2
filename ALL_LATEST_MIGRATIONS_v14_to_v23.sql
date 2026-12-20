-- ============================================================================
-- Shikshak Diary v2 — Combined Idempotent Migrations (v14 through v23)
-- Safe to run multiple times in Supabase SQL Editor
-- ============================================================================


-- >>> BEGIN 20261220000001_v12_popup_notices_upgrade.sql <<<

-- =====================================================================
-- v12 Popup Notice Upgrade (type colors, audience targeting, frequency)
-- Safe to re-run.
-- =====================================================================

alter table public.campus_notices
  add column if not exists notice_type text not null default 'general';

alter table public.campus_notices
  add column if not exists audience text not null default 'all';

alter table public.campus_notices
  add column if not exists target_department_id uuid references public.departments (id) on delete set null;

alter table public.campus_notices
  add column if not exists frequency text not null default 'once';

alter table public.campus_notices drop constraint if exists campus_notices_type_check;
alter table public.campus_notices
  add constraint campus_notices_type_check
  check (notice_type in ('general', 'urgent', 'holiday', 'exam', 'warning'));

alter table public.campus_notices drop constraint if exists campus_notices_audience_check;
alter table public.campus_notices
  add constraint campus_notices_audience_check
  check (audience in ('all', 'department', 'students'));

alter table public.campus_notices drop constraint if exists campus_notices_frequency_check;
alter table public.campus_notices
  add constraint campus_notices_frequency_check
  check (frequency in ('once', 'daily', 'always'));

-- <<< END 20261220000001_v12_popup_notices_upgrade.sql >>>


-- >>> BEGIN 20261220000002_v13_record_active_flags.sql <<<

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

-- <<< END 20261220000002_v13_record_active_flags.sql >>>


-- >>> BEGIN 20261220000003_v14_calendar_bilingual.sql <<<

-- =====================================================================
-- v14 Bilingual fields for campus annual calendar events (Nepali + English)
-- Safe to re-run.
-- =====================================================================

alter table public.calendar_events
  add column if not exists title_en text;

alter table public.calendar_events
  add column if not exists notes_en text;

-- <<< END 20261220000003_v14_calendar_bilingual.sql >>>


-- >>> BEGIN 20261220000004_v15_academic_calendar_unified.sql <<<

-- v15: Unified Academic Calendar (Department/Class single-source-of-truth + TBA + Bilingual + Home sync)
-- Safe & idempotent: can be run multiple times without error.

alter table if exists public.academic_calendar_items
  add column if not exists title_en text,
  add column if not exists class_id uuid references public.classes(id) on delete set null,
  add column if not exists is_tba boolean not null default false,
  add column if not exists tba_text text,
  add column if not exists show_on_home boolean not null default true;

-- Allow nullable dates for unscheduled (TBA) items
alter table if exists public.academic_calendar_items
  alter column start_date drop not null,
  alter column end_date drop not null;

-- Store optional per-month Net Teaching Days overrides + class_label on academic_calendars
alter table if exists public.academic_calendars
  add column if not exists net_teaching_overrides jsonb not null default '{}'::jsonb;

create index if not exists idx_acad_cal_items_class on public.academic_calendar_items(class_id);
create index if not exists idx_acad_cal_items_tba on public.academic_calendar_items(is_tba);

-- <<< END 20261220000004_v15_academic_calendar_unified.sql >>>


-- >>> BEGIN 20261220000005_v16_item_types_and_dept_sync.sql <<<

-- v16: Editable Department Academic Calendar Item Types + relax item_type check constraint
-- Safe & idempotent: can be run multiple times without error.

-- 1. Remove restrictive item_type check constraint so custom/department types always save cleanly
alter table if exists public.academic_calendar_items
  drop constraint if exists academic_calendar_items_item_type_check;

-- 2. Create editable item types table scoped per campus (org_id)
create table if not exists public.academic_calendar_item_types (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  code text not null,
  label_ne text not null,
  label_en text not null,
  sort_order int not null default 100,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (org_id, code)
);

create index if not exists idx_acad_cal_item_types_org on public.academic_calendar_item_types(org_id);

alter table public.academic_calendar_item_types enable row level security;
grant select, insert, update, delete on public.academic_calendar_item_types to authenticated;

drop policy if exists "acad_cal_item_types_select" on public.academic_calendar_item_types;
create policy "acad_cal_item_types_select" on public.academic_calendar_item_types for select
to authenticated
using (public.is_super_admin() or org_id in (select public.user_active_org_ids()));

drop policy if exists "acad_cal_item_types_write" on public.academic_calendar_item_types;
create policy "acad_cal_item_types_write" on public.academic_calendar_item_types for all
to authenticated
using (public.is_super_admin() or org_id in (select public.user_admin_org_ids()))
with check (public.is_super_admin() or org_id in (select public.user_admin_org_ids()));

-- <<< END 20261220000005_v16_item_types_and_dept_sync.sql >>>


-- >>> BEGIN 20261220000006_v17_fix_student_rls_recursion.sql <<<

-- v17: Fix infinite recursion in RLS policies for students / section_students / diary_entries
-- Uses SECURITY DEFINER helper function to break circular policy lookups.

drop policy if exists "students_self_select" on public.students;
drop policy if exists "section_students_self_select" on public.section_students;
drop policy if exists "diary_entries_org_student_select" on public.diary_entries;

create or replace function public.my_student_ids()
returns setof uuid
language sql
security definer
set search_path = public
stable
as $$
  select id from public.students where user_id = auth.uid();
$$;

grant execute on function public.my_student_ids() to authenticated;

create policy "students_self_select" on public.students
  for select to authenticated
  using (user_id = auth.uid());

create policy "section_students_self_select" on public.section_students
  for select to authenticated
  using (student_id in (select public.my_student_ids()));

create policy "diary_entries_org_student_select" on public.diary_entries
  for select to authenticated
  using (
    class_subject_id in (
      select cs.id
      from public.class_subjects cs
      join public.sections s on s.class_id = cs.class_id
      join public.section_students ss on ss.section_id = s.id
      where ss.student_id in (select public.my_student_ids())
    )
  );

-- <<< END 20261220000006_v17_fix_student_rls_recursion.sql >>>


-- >>> BEGIN 20261220000007_v18_sqc_period_times_and_response.sql <<<

-- v18: SQC Period Time Setup (All Programs default OR per Program/Class override)
--      + optional attendance, scheduled_end, and admin response columns on sqc_logs.
-- Safe and idempotent: can be run multiple times without error.

create table if not exists public.sqc_period_times (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade, -- NULL = All Programs / Default
  period_no integer not null check (period_no >= 1 and period_no <= 12),
  start_time text not null,
  end_time text not null,
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_sqc_period_times_unique
  on public.sqc_period_times (
    org_id,
    coalesce(class_id, '00000000-0000-0000-0000-000000000000'::uuid),
    period_no
  );

create index if not exists idx_sqc_period_times_org
  on public.sqc_period_times (org_id);

alter table public.sqc_period_times enable row level security;

drop policy if exists "sqc_period_times_select" on public.sqc_period_times;
create policy "sqc_period_times_select"
  on public.sqc_period_times for select
  to authenticated
  using (true);

drop policy if exists "sqc_period_times_insert" on public.sqc_period_times;
create policy "sqc_period_times_insert"
  on public.sqc_period_times for insert
  to authenticated
  with check (true);

drop policy if exists "sqc_period_times_update" on public.sqc_period_times;
create policy "sqc_period_times_update"
  on public.sqc_period_times for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists "sqc_period_times_delete" on public.sqc_period_times;
create policy "sqc_period_times_delete"
  on public.sqc_period_times for delete
  to authenticated
  using (true);

-- Optional extended columns on sqc_logs for richer reporting & admin response workflow
alter table public.sqc_logs add column if not exists scheduled_end text;
alter table public.sqc_logs add column if not exists present_students integer;
alter table public.sqc_logs add column if not exists total_students integer;
alter table public.sqc_logs add column if not exists admin_response text;
alter table public.sqc_logs add column if not exists responsible_person text;
alter table public.sqc_logs add column if not exists action_taken text;
alter table public.sqc_logs add column if not exists admin_status text default 'pending';

-- Refresh PostgREST schema cache so new table/columns appear immediately
notify pgrst, 'reload schema';

-- <<< END 20261220000007_v18_sqc_period_times_and_response.sql >>>


-- >>> BEGIN 20261220000008_v19_daily_class_routines.sql <<<

-- v19: Daily Class Routine (Department - Program - Year/Sem wise)
-- Supports periods, break columns (vertically merged across classes),
-- Year + optional Group/Section sub-rows, Subject, Code No, Room No, Teacher,
-- per-class Effective From date, footer note, and 3 official signatory blocks.
-- Safe and idempotent: can be run multiple times without error.

create table if not exists public.daily_routines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  faculty_label text not null default '',
  program_name text not null,
  academic_year_label text not null default '',
  title text not null,
  effective_from text not null default '',
  note text not null default 'Time schedule and subjects allotment to teachers may be changed as per need of campus. All the teachers are requested to submit their annual work plan within a week after the classes start. Taking attendance of the students of each class.',
  sig_left_name text not null default '',
  sig_left_title text not null default 'Head of Department',
  sig_mid_name text not null default '',
  sig_mid_title text not null default 'Assistant Campus Chief',
  sig_right_name text not null default '',
  sig_right_title text not null default 'Campus Chief',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_daily_routines_org on public.daily_routines (org_id);
create index if not exists idx_daily_routines_dept on public.daily_routines (department_id);

create table if not exists public.daily_routine_slots (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  slot_order integer not null default 1,
  label text not null default '',
  time_range text not null,
  is_break boolean not null default false
);

create index if not exists idx_daily_routine_slots_routine on public.daily_routine_slots (routine_id, slot_order);

create table if not exists public.daily_routine_rows (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  row_order integer not null default 1,
  year_label text not null,
  group_label text not null default '',
  effective_from text not null default ''
);

create index if not exists idx_daily_routine_rows_routine on public.daily_routine_rows (routine_id, row_order);

create table if not exists public.daily_routine_entries (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  row_id uuid not null references public.daily_routine_rows(id) on delete cascade,
  slot_id uuid not null references public.daily_routine_slots(id) on delete cascade,
  subject_name text not null default '',
  code_no text not null default '',
  room_no text not null default '',
  teacher_name text not null default '',
  unique (row_id, slot_id)
);

create index if not exists idx_daily_routine_entries_routine on public.daily_routine_entries (routine_id);

-- RLS Policies
alter table public.daily_routines enable row level security;
alter table public.daily_routine_slots enable row level security;
alter table public.daily_routine_rows enable row level security;
alter table public.daily_routine_entries enable row level security;

drop policy if exists "daily_routines_all" on public.daily_routines;
create policy "daily_routines_all" on public.daily_routines for all to authenticated using (true) with check (true);

drop policy if exists "daily_routine_slots_all" on public.daily_routine_slots;
create policy "daily_routine_slots_all" on public.daily_routine_slots for all to authenticated using (true) with check (true);

drop policy if exists "daily_routine_rows_all" on public.daily_routine_rows;
create policy "daily_routine_rows_all" on public.daily_routine_rows for all to authenticated using (true) with check (true);

drop policy if exists "daily_routine_entries_all" on public.daily_routine_entries;
create policy "daily_routine_entries_all" on public.daily_routine_entries for all to authenticated using (true) with check (true);

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';

-- <<< END 20261220000008_v19_daily_class_routines.sql >>>


-- >>> BEGIN 20261220000009_v20_unified_routine_sqc_links.sql <<<

-- v20: Unified Routine <-> Master Data <-> SQC Links + Force-Override Clash Audit
-- Safe and idempotent: can be run multiple times without error.

-- Ensure v19 base tables exist if v20 is run standalone
create table if not exists public.daily_routines (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  department_id uuid references public.departments(id) on delete set null,
  faculty_label text not null default '',
  program_name text not null,
  academic_year_label text not null default '',
  title text not null,
  effective_from text not null default '',
  note text not null default '',
  sig_left_name text not null default '',
  sig_left_title text not null default 'Head of Department',
  sig_mid_name text not null default '',
  sig_mid_title text not null default 'Assistant Campus Chief',
  sig_right_name text not null default '',
  sig_right_title text not null default 'Campus Chief',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.daily_routine_slots (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  slot_order integer not null default 1,
  label text not null default '',
  time_range text not null,
  is_break boolean not null default false
);

create table if not exists public.daily_routine_rows (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  row_order integer not null default 1,
  year_label text not null,
  group_label text not null default '',
  effective_from text not null default ''
);

create table if not exists public.daily_routine_entries (
  id uuid primary key default gen_random_uuid(),
  routine_id uuid not null references public.daily_routines(id) on delete cascade,
  row_id uuid not null references public.daily_routine_rows(id) on delete cascade,
  slot_id uuid not null references public.daily_routine_slots(id) on delete cascade,
  subject_name text not null default '',
  code_no text not null default '',
  room_no text not null default '',
  teacher_name text not null default '',
  unique (row_id, slot_id)
);

-- v20 Structured Master-Data & Clash-Override columns
alter table public.daily_routine_slots add column if not exists start_time text not null default '';
alter table public.daily_routine_slots add column if not exists end_time text not null default '';

alter table public.daily_routine_rows add column if not exists class_id uuid references public.classes(id) on delete set null;
alter table public.daily_routine_rows add column if not exists section_id uuid references public.sections(id) on delete set null;
alter table public.daily_routine_rows add column if not exists default_room text not null default '';

alter table public.daily_routine_entries add column if not exists class_subject_id uuid references public.class_subjects(id) on delete set null;
alter table public.daily_routine_entries add column if not exists teacher_user_id uuid;
alter table public.daily_routine_entries add column if not exists is_force_override boolean not null default false;
alter table public.daily_routine_entries add column if not exists override_reason text not null default '';

create index if not exists idx_daily_routine_entries_teacher on public.daily_routine_entries (teacher_user_id);
create index if not exists idx_daily_routine_rows_class on public.daily_routine_rows (class_id);

-- Inline issue note on sqc_logs for one-tap SQC monitoring
alter table public.sqc_logs add column if not exists issue_note text not null default '';

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';

-- <<< END 20261220000009_v20_unified_routine_sqc_links.sql >>>


-- >>> BEGIN 20261220000010_v21_routine_master_season_shift.sql <<<

-- v21: Routine Master Links (Program, Academic Year, Effective Date ISO, Season & Shift)
--      + Season/Shift support on sqc_period_times
--      + Department Head class management support
-- Safe and idempotent: can be run multiple times without error.

alter table public.daily_routines add column if not exists program_id uuid references public.programs(id) on delete set null;
alter table public.daily_routines add column if not exists academic_year_id uuid references public.academic_years(id) on delete set null;
alter table public.daily_routines add column if not exists effective_from_date date;
alter table public.daily_routines add column if not exists season text not null default 'all'; -- 'summer' | 'winter' | 'all'
alter table public.daily_routines add column if not exists shift text not null default 'morning'; -- 'morning' | 'day' | 'evening'

alter table public.daily_routine_rows add column if not exists effective_from_date date;

create index if not exists idx_daily_routines_program on public.daily_routines (program_id);
create index if not exists idx_daily_routines_year on public.daily_routines (academic_year_id);

-- Season & Shift columns on sqc_period_times (optional override)
alter table public.sqc_period_times add column if not exists season text not null default 'all';
alter table public.sqc_period_times add column if not exists shift text not null default 'morning';

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';

-- <<< END 20261220000010_v21_routine_master_season_shift.sql >>>


-- >>> BEGIN 20261220000011_v22_routine_time_templates.sql <<<

-- v22: UI-Editable Campus Season & Shift Period Time Templates
-- Supports custom Start Time, Period Duration (min), Total Periods,
-- Break After Period (0 = none, 2 = after P2, 3 = after P3, etc.), and Break Duration (min).
-- Safe and idempotent: can be run multiple times without error.

create table if not exists public.routine_time_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  season text not null default 'all', -- 'winter' | 'summer' | 'all'
  shift text not null default 'morning', -- 'morning' | 'day' | 'evening'
  start_time text not null, -- 24h HH:MM e.g. '05:45'
  period_minutes integer not null default 45 check (period_minutes >= 15 and period_minutes <= 180),
  total_periods integer not null default 5 check (total_periods >= 1 and total_periods <= 10),
  break_after_period integer not null default 2 check (break_after_period >= 0 and break_after_period <= 9),
  break_minutes integer not null default 20 check (break_minutes >= 0 and break_minutes <= 120),
  sort_order integer not null default 1,
  updated_at timestamptz not null default now()
);

create index if not exists idx_routine_time_templates_org
  on public.routine_time_templates (org_id, sort_order);

alter table public.routine_time_templates enable row level security;

drop policy if exists "routine_time_templates_all" on public.routine_time_templates;
create policy "routine_time_templates_all"
  on public.routine_time_templates for all
  to authenticated
  using (true)
  with check (true);

notify pgrst, 'reload schema';

-- <<< END 20261220000011_v22_routine_time_templates.sql >>>


-- >>> BEGIN 20261220000012_v23_setup_marks_and_program_fullname.sql <<<

-- v23: Subject Full Marks (Theory/Practical), Class/Program linkage for Subjects, and Program Full Name
-- Safe and idempotent: can be run multiple times without error.

alter table public.programs
  add column if not exists full_name text;

alter table public.subjects
  add column if not exists program_id uuid references public.programs(id) on delete set null,
  add column if not exists class_id uuid references public.classes(id) on delete set null,
  add column if not exists theory_full_marks numeric,
  add column if not exists practical_full_marks numeric;

alter table public.class_subjects
  add column if not exists theory_full_marks numeric,
  add column if not exists practical_full_marks numeric;

create index if not exists idx_subjects_class_id on public.subjects (class_id);
create index if not exists idx_subjects_program_id on public.subjects (program_id);

notify pgrst, 'reload schema';

-- <<< END 20261220000012_v23_setup_marks_and_program_fullname.sql >>>
