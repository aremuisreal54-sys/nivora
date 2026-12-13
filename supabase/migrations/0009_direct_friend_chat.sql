-- 0009_direct_friend_chat.sql
-- Direct one-to-one chat between accepted coursemate friends. Direct messages
-- live in community_messages so the existing Community chat surface can reuse
-- its history, read state, and sender metadata.

ALTER TABLE public.community_messages
  ADD COLUMN IF NOT EXISTS direct_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

-- Replace the old group-or-room target check with a three-way check.
DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.community_messages'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%group_id%'
      AND pg_get_constraintdef(oid) ILIKE '%room_id%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.community_messages DROP CONSTRAINT %I',
      constraint_name
    );
  END LOOP;
END $$;

ALTER TABLE public.community_messages
  DROP CONSTRAINT IF EXISTS community_messages_target_check;
ALTER TABLE public.community_messages
  ADD CONSTRAINT community_messages_target_check
  CHECK (num_nonnulls(group_id, room_id, direct_user_id) = 1);

CREATE INDEX IF NOT EXISTS idx_community_messages_direct_recipient
  ON public.community_messages (direct_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_messages_direct_sender
  ON public.community_messages (sender_id, direct_user_id, created_at);

ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;

-- A row belongs to exactly two people. Either person may read it, but only
-- while their friendship is still accepted.
DROP POLICY IF EXISTS "Friends read direct messages" ON public.community_messages;
CREATE POLICY "Friends read direct messages"
  ON public.community_messages FOR SELECT
  USING (
    direct_user_id IS NOT NULL
    AND auth.uid() IN (sender_id, direct_user_id)
    AND EXISTS (
      SELECT 1
      FROM public.community_friendships f
      WHERE f.status = 'accepted'
        AND (
          (
            f.requester_id = auth.uid()
            AND f.addressee_id IN (sender_id, direct_user_id)
          )
          OR (
            f.addressee_id = auth.uid()
            AND f.requester_id IN (sender_id, direct_user_id)
          )
        )
    )
  );

DROP POLICY IF EXISTS "Friends send direct messages" ON public.community_messages;
CREATE POLICY "Friends send direct messages"
  ON public.community_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND direct_user_id IS NOT NULL
    AND direct_user_id <> auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.community_friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id = auth.uid() AND f.addressee_id = direct_user_id)
          OR (f.addressee_id = auth.uid() AND f.requester_id = direct_user_id)
        )
    )
  );
