-- =====================================================================
-- Shikshak Diary v31:
-- 1) Cross-campus Direct Messaging (Super Admin ले सिधै सबै क्याम्पसमा)
-- 2) Granular Member Permissions (View / Edit / Delete / Active)
-- =====================================================================

ALTER TABLE public.memberships
  ADD COLUMN IF NOT EXISTS can_view boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_edit boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_delete boolean NOT NULL DEFAULT false;

-- Admin / Super Admin ले membership मा अनुमति अद्यावधिक गर्न पाउने
UPDATE public.memberships
SET
  can_view = true,
  can_edit = CASE WHEN role IN ('admin', 'department_head', 'teacher') THEN true ELSE false END,
  can_delete = CASE WHEN role IN ('admin') THEN true ELSE false END
WHERE can_view IS NULL OR can_edit IS NULL OR can_delete IS NULL;

-- Super Admin लाई सबै क्याम्पसका युजरसँग सिधै म्यासेज पठाउन र पढ्न अनुमति
DROP POLICY IF EXISTS "dm_insert_own" ON public.direct_messages;
CREATE POLICY "dm_insert_own" ON public.direct_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND sender_id <> recipient_id
    AND (
      EXISTS (
        SELECT 1 FROM public.super_admins sa
        WHERE sa.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.memberships m
        WHERE m.org_id = direct_messages.org_id
          AND m.user_id = auth.uid()
          AND m.is_active = true
      )
    )
  );
