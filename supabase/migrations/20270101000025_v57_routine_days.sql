-- v57: Support both Fixed (all days) and Day-wise subjects in daily_routine_entries
-- days_of_week = NULL means Fixed (every day); e.g. '{0,1,2}' means Sun, Mon, Tue (0=Sun..6=Sat).

ALTER TABLE public.daily_routine_entries
  ADD COLUMN IF NOT EXISTS days_of_week smallint[] DEFAULT NULL;

-- Drop old UNIQUE (row_id, slot_id) constraint so a single period cell can hold multiple day-wise entries
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON c.conrelid = t.oid
    JOIN pg_namespace n ON t.relnamespace = n.oid
    WHERE n.nspname = 'public'
      AND t.relname = 'daily_routine_entries'
      AND c.contype = 'u'
  LOOP
    EXECUTE format('ALTER TABLE public.daily_routine_entries DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_daily_routine_entries_row_slot
  ON public.daily_routine_entries (row_id, slot_id);

NOTIFY pgrst, 'reload schema';
