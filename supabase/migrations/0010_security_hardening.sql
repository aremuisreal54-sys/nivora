-- 0010_security_hardening.sql
-- Closes Community write paths that the app already checks in its service
-- layer, so a client talking directly to PostgREST cannot bypass them.
-- Safe to run repeatedly after 0001-0009.

-- ============================================================================
-- FRIENDSHIPS
-- ============================================================================
-- The two participants are fixed when the request is created, and the only
-- allowed status transition is pending -> accepted. Declining still deletes
-- the row, matching the app.
CREATE OR REPLACE FUNCTION public.enforce_community_friendship_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
     OR NEW.addressee_id IS DISTINCT FROM OLD.addressee_id THEN
    RAISE EXCEPTION 'A friendship''s participants cannot be changed.';
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'pending' AND NEW.status = 'accepted') THEN
    RAISE EXCEPTION 'A friendship can only move from pending to accepted.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_community_friendships_guard
  ON public.community_friendships;
CREATE TRIGGER trg_community_friendships_guard
  BEFORE UPDATE ON public.community_friendships
  FOR EACH ROW EXECUTE FUNCTION public.enforce_community_friendship_update();

-- Re-assert the responder policy so a later migration cannot silently widen it.
ALTER TABLE public.community_friendships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Addressees respond to friend requests"
  ON public.community_friendships;
CREATE POLICY "Addressees respond to friend requests"
  ON public.community_friendships FOR UPDATE
  USING (addressee_id = auth.uid())
  WITH CHECK (addressee_id = auth.uid());

-- ============================================================================
-- GROUP MEMBERSHIP
-- ============================================================================
-- Repair legacy rows first: only the group's owner may hold the owner role,
-- and the owner must always have a membership row.
UPDATE public.community_group_members m
SET role = 'member'
FROM public.community_groups g
WHERE m.group_id = g.id
  AND m.role = 'owner'
  AND m.user_id <> g.owner_id;

INSERT INTO public.community_group_members (group_id, user_id, role)
SELECT g.id, g.owner_id, 'owner'
FROM public.community_groups g
WHERE NOT EXISTS (
  SELECT 1
  FROM public.community_group_members m
  WHERE m.group_id = g.id AND m.user_id = g.owner_id
)
ON CONFLICT (group_id, user_id) DO UPDATE SET role = 'owner';

ALTER TABLE public.community_group_members ENABLE ROW LEVEL SECURITY;

-- A self-join is always a member. Only the group owner can add people, and the
-- owner role is reserved for the owner's own row.
DROP POLICY IF EXISTS "Users join groups or owners add members"
  ON public.community_group_members;
CREATE POLICY "Users join groups or owners add members"
  ON public.community_group_members FOR INSERT
  WITH CHECK (
    (user_id = auth.uid() AND role = 'member')
    OR EXISTS (
      SELECT 1
      FROM public.community_groups g
      WHERE g.id = community_group_members.group_id
        AND g.owner_id = auth.uid()
        AND (
          (
            community_group_members.user_id = auth.uid()
            AND community_group_members.role = 'owner'
          )
          OR (
            community_group_members.user_id <> auth.uid()
            AND community_group_members.role = 'member'
          )
        )
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_community_group_members_one_owner
  ON public.community_group_members (group_id)
  WHERE role = 'owner';

-- ============================================================================
-- CLASS ROOMS
-- ============================================================================
-- Only profiles with the teacher role may host a class room.
ALTER TABLE public.community_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in teachers create class rooms"
  ON public.community_rooms;
CREATE POLICY "Signed-in teachers create class rooms"
  ON public.community_rooms FOR INSERT
  WITH CHECK (
    host_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'teacher'
    )
  );

-- Participants may only add themselves, and only while the room is open.
-- They cannot insert arbitrary classmates or join an ended room.
ALTER TABLE public.community_room_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users join class rooms"
  ON public.community_room_participants;
CREATE POLICY "Users join class rooms"
  ON public.community_room_participants FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.community_rooms r
      WHERE r.id = community_room_participants.room_id
        AND r.status <> 'ended'
    )
  );

-- People can leave; the host can also remove a participant.
DROP POLICY IF EXISTS "Users leave class rooms"
  ON public.community_room_participants;
DROP POLICY IF EXISTS "Users leave or hosts remove class room participants"
  ON public.community_room_participants;
CREATE POLICY "Users leave or hosts remove class room participants"
  ON public.community_room_participants FOR DELETE
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.community_rooms r
      WHERE r.id = community_room_participants.room_id
        AND r.host_id = auth.uid()
    )
  );

-- ============================================================================
-- MATERIALS
-- ============================================================================
-- Shared links must be http(s); this blocks javascript:/data: URLs added by a
-- direct API call. NOT VALID keeps older rows from blocking the migration.
ALTER TABLE public.community_materials
  DROP CONSTRAINT IF EXISTS community_materials_url_scheme;
ALTER TABLE public.community_materials
  ADD CONSTRAINT community_materials_url_scheme
  CHECK (url IS NULL OR url ~* '^https?://') NOT VALID;

-- Owners can delete their own material; group owners and room hosts can also
-- moderate material shared in their space.
DROP POLICY IF EXISTS "Owners delete materials" ON public.community_materials;
DROP POLICY IF EXISTS "Owners and moderators delete materials"
  ON public.community_materials;
CREATE POLICY "Owners and moderators delete materials"
  ON public.community_materials FOR DELETE
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.community_groups g
      WHERE g.id = community_materials.group_id
        AND g.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.community_rooms r
      WHERE r.id = community_materials.room_id
        AND r.host_id = auth.uid()
    )
  );

-- ============================================================================
-- ROOM MESSAGES
-- ============================================================================
-- Keep group chat unchanged, but refuse room chat once a room has ended even
-- if a participant row is still present.
DROP POLICY IF EXISTS "Members send group and room messages"
  ON public.community_messages;
CREATE POLICY "Members send group and room messages"
  ON public.community_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      (
        group_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.community_group_members m
          WHERE m.group_id = community_messages.group_id
            AND m.user_id = auth.uid()
        )
      )
      OR (
        room_id IS NOT NULL
        AND EXISTS (
          SELECT 1
          FROM public.community_room_participants p
          WHERE p.room_id = community_messages.room_id
            AND p.user_id = auth.uid()
        )
        AND EXISTS (
          SELECT 1
          FROM public.community_rooms r
          WHERE r.id = community_messages.room_id
            AND r.status <> 'ended'
        )
      )
    )
  );

COMMENT ON FUNCTION public.enforce_community_friendship_update() IS
  'Freezes friendship participants and only allows pending -> accepted.';
