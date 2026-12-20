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
