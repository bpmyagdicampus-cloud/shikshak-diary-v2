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
