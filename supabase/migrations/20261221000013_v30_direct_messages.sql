-- =====================================================================
-- Shikshak Diary v30: Direct Messages (युजर-टु-युजर म्यासेज र अनलाइन स्थिति)
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.direct_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) > 0 AND length(body) <= 2000),
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_direct_messages_org_pair
  ON public.direct_messages (org_id, sender_id, recipient_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_direct_messages_unread
  ON public.direct_messages (org_id, recipient_id, read_at)
  WHERE read_at IS NULL;

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "dm_select_own" ON public.direct_messages;
CREATE POLICY "dm_select_own" ON public.direct_messages
  FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

DROP POLICY IF EXISTS "dm_insert_own" ON public.direct_messages;
CREATE POLICY "dm_insert_own" ON public.direct_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND sender_id <> recipient_id
    AND (
      EXISTS (
        SELECT 1 FROM public.memberships m
        WHERE m.org_id = direct_messages.org_id
          AND m.user_id = auth.uid()
          AND m.is_active = true
      )
      OR EXISTS (
        SELECT 1 FROM public.super_admins sa
        WHERE sa.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "dm_update_recipient_read" ON public.direct_messages;
CREATE POLICY "dm_update_recipient_read" ON public.direct_messages
  FOR UPDATE TO authenticated
  USING (auth.uid() = recipient_id)
  WITH CHECK (auth.uid() = recipient_id);

DROP POLICY IF EXISTS "dm_delete_sender" ON public.direct_messages;
CREATE POLICY "dm_delete_sender" ON public.direct_messages
  FOR DELETE TO authenticated
  USING (auth.uid() = sender_id);

-- Realtime प्रकाशनमा थप्ने (पहिले नै भएमा त्रुटि नआओस्)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'direct_messages'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages;
  END IF;
END $$;
