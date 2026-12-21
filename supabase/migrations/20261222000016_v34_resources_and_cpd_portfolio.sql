-- =====================================================================
-- Shikshak Diary v34:
-- 1) Teaching Resources & Inter-Campus Sharing Hub (teaching_resources)
-- 2) Teacher Academic Development (CPD) & QAA Evaluation (teacher_cpd_records)
-- =====================================================================

-- 1. Teaching Resources & Question Bank (with opt-in Inter-Campus Sharing)
CREATE TABLE IF NOT EXISTS public.teaching_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '',
  campus_name text NOT NULL DEFAULT '',
  title text NOT NULL,
  resource_type text NOT NULL DEFAULT 'pdf'
    CHECK (resource_type IN ('pdf', 'slides', 'video', 'question_bank', 'lesson_plan', 'other')),
  subject_name text NOT NULL DEFAULT '',
  unit_label text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  resource_url text NOT NULL DEFAULT '',
  is_shared boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_teaching_resources_org ON public.teaching_resources (org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_teaching_resources_shared ON public.teaching_resources (is_shared, created_at DESC) WHERE is_shared = true;

ALTER TABLE public.teaching_resources ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tr_select" ON public.teaching_resources;
CREATE POLICY "tr_select" ON public.teaching_resources
  FOR SELECT TO authenticated
  USING (
    public.is_super_admin()
    OR is_shared = true
    OR org_id IN (SELECT public.user_active_org_ids())
  );

DROP POLICY IF EXISTS "tr_insert" ON public.teaching_resources;
CREATE POLICY "tr_insert" ON public.teaching_resources
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = author_user_id
    AND (
      public.is_super_admin()
      OR org_id IN (SELECT public.user_active_org_ids())
    )
  );

DROP POLICY IF EXISTS "tr_update" ON public.teaching_resources;
CREATE POLICY "tr_update" ON public.teaching_resources
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = author_user_id
    OR public.is_super_admin()
    OR org_id IN (SELECT public.user_admin_org_ids())
  )
  WITH CHECK (
    auth.uid() = author_user_id
    OR public.is_super_admin()
    OR org_id IN (SELECT public.user_admin_org_ids())
  );

DROP POLICY IF EXISTS "tr_delete" ON public.teaching_resources;
CREATE POLICY "tr_delete" ON public.teaching_resources
  FOR DELETE TO authenticated
  USING (
    auth.uid() = author_user_id
    OR public.is_super_admin()
    OR org_id IN (SELECT public.user_admin_org_ids())
  );

-- 2. Teacher CPD Portfolio & QAA Self-Evaluation
CREATE TABLE IF NOT EXISTS public.teacher_cpd_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  teacher_name text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'training'
    CHECK (category IN ('training', 'workshop', 'publication', 'research', 'supervision', 'award', 'self_eval')),
  title text NOT NULL,
  organizer_or_journal text NOT NULL DEFAULT '',
  record_date date NOT NULL DEFAULT current_date,
  hours_or_credits numeric NOT NULL DEFAULT 0,
  score integer NULL CHECK (score IS NULL OR (score >= 0 AND score <= 100)),
  certificate_url text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_teacher_cpd_org_user ON public.teacher_cpd_records (org_id, user_id, record_date DESC);

ALTER TABLE public.teacher_cpd_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cpd_select" ON public.teacher_cpd_records;
CREATE POLICY "cpd_select" ON public.teacher_cpd_records
  FOR SELECT TO authenticated
  USING (
    auth.uid() = user_id
    OR public.is_super_admin()
    OR org_id IN (SELECT public.user_admin_org_ids())
  );

DROP POLICY IF EXISTS "cpd_insert" ON public.teacher_cpd_records;
CREATE POLICY "cpd_insert" ON public.teacher_cpd_records
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (
      public.is_super_admin()
      OR org_id IN (SELECT public.user_active_org_ids())
    )
  );

DROP POLICY IF EXISTS "cpd_update" ON public.teacher_cpd_records;
CREATE POLICY "cpd_update" ON public.teacher_cpd_records
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id OR public.is_super_admin())
  WITH CHECK (auth.uid() = user_id OR public.is_super_admin());

DROP POLICY IF EXISTS "cpd_delete" ON public.teacher_cpd_records;
CREATE POLICY "cpd_delete" ON public.teacher_cpd_records
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id OR public.is_super_admin() OR org_id IN (SELECT public.user_admin_org_ids()));

NOTIFY pgrst, 'reload schema';
