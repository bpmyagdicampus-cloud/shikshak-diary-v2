-- =====================================================================
-- v14 Bilingual fields for campus annual calendar events (Nepali + English)
-- Safe to re-run.
-- =====================================================================

alter table public.calendar_events
  add column if not exists title_en text;

alter table public.calendar_events
  add column if not exists notes_en text;
