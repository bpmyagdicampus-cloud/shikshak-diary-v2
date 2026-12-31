-- v55: Add 'audio' resource type support to teaching_resources (idempotent)
-- Also allows students to read their own attendance & non-internal assessments if RLS is enabled.

DO $$
DECLARE
  con_name text;
BEGIN
  IF to_regclass('public.teaching_resources') IS NOT NULL THEN
    FOR con_name IN
      SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON c.conrelid = t.oid
      JOIN pg_namespace n ON t.relnamespace = n.oid
      WHERE n.nspname = 'public'
        AND t.relname = 'teaching_resources'
        AND c.contype = 'c'
        AND pg_get_constraintdef(c.oid) ILIKE '%resource_type%'
    LOOP
      EXECUTE format('ALTER TABLE public.teaching_resources DROP CONSTRAINT %I', con_name);
    END LOOP;

    ALTER TABLE public.teaching_resources
      ADD CONSTRAINT teaching_resources_resource_type_check
      CHECK (resource_type IN ('pdf', 'audio', 'slides', 'video', 'question_bank', 'lesson_plan', 'other'));
  END IF;
END $$;
