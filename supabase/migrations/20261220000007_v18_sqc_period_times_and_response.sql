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
