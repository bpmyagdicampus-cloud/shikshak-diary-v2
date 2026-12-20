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
