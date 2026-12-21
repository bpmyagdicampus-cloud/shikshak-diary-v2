-- =====================================================================
-- Shikshak Diary v33: Online Class Links (Zoom / Google Meet / Teams)
-- =====================================================================

ALTER TABLE public.daily_routine_entries
  ADD COLUMN IF NOT EXISTS online_link text NOT NULL DEFAULT '';

ALTER TABLE public.class_subjects
  ADD COLUMN IF NOT EXISTS online_link text NOT NULL DEFAULT '';

NOTIFY pgrst, 'reload schema';
