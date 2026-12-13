-- 0008_community_hardening.sql
-- Tightens Community access so only group members and room participants can
-- read or share materials tied to that group/room. Friendships stay scoped to
-- the two people involved.

ALTER TABLE public.community_materials ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Signed-in users view materials" ON public.community_materials;
DROP POLICY IF EXISTS "Members view group and room materials" ON public.community_materials;
CREATE POLICY "Members view group and room materials"
  ON public.community_materials FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      (
        group_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_group_members m
          WHERE m.group_id = community_materials.group_id
            AND m.user_id = auth.uid()
        )
      )
      OR (
        room_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_room_participants p
          WHERE p.room_id = community_materials.room_id
            AND p.user_id = auth.uid()
        )
      )
    )
  );

DROP POLICY IF EXISTS "Users share materials" ON public.community_materials;
DROP POLICY IF EXISTS "Members share materials" ON public.community_materials;
CREATE POLICY "Members share materials"
  ON public.community_materials FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      (
        group_id IS NOT NULL
        AND room_id IS NULL
        AND EXISTS (
          SELECT 1 FROM public.community_group_members m
          WHERE m.group_id = community_materials.group_id
            AND m.user_id = auth.uid()
        )
      )
      OR (
        room_id IS NOT NULL
        AND group_id IS NULL
        AND (
          EXISTS (
            SELECT 1 FROM public.community_room_participants p
            WHERE p.room_id = community_materials.room_id
              AND p.user_id = auth.uid()
          )
          OR EXISTS (
            SELECT 1 FROM public.community_rooms r
            WHERE r.id = community_materials.room_id
              AND r.host_id = auth.uid()
          )
        )
      )
    )
  );

-- Both people on a friendship row can see it, including while a request is
-- pending so it can be answered. No other user can read the row.
ALTER TABLE public.community_friendships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users see own community friendships" ON public.community_friendships;
DROP POLICY IF EXISTS "Users view their friendships" ON public.community_friendships;
CREATE POLICY "Users view their friendships"
  ON public.community_friendships FOR SELECT
  USING (auth.uid() IN (requester_id, addressee_id));

DROP POLICY IF EXISTS "Users create friend requests" ON public.community_friendships;
CREATE POLICY "Users create friend requests"
  ON public.community_friendships FOR INSERT
  WITH CHECK (requester_id = auth.uid() AND status = 'pending');

DROP POLICY IF EXISTS "Addressees respond to friend requests" ON public.community_friendships;
CREATE POLICY "Addressees respond to friend requests"
  ON public.community_friendships FOR UPDATE
  USING (addressee_id = auth.uid())
  WITH CHECK (addressee_id = auth.uid());

DROP POLICY IF EXISTS "Either side removes a friendship" ON public.community_friendships;
CREATE POLICY "Either side removes a friendship"
  ON public.community_friendships FOR DELETE
  USING (auth.uid() IN (requester_id, addressee_id));

-- Group membership rows may only be created by the group owner (adding a
-- member) or by the user joining themselves.
ALTER TABLE public.community_group_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users join groups or owners add members" ON public.community_group_members;
CREATE POLICY "Users join groups or owners add members"
  ON public.community_group_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = community_group_members.group_id
        AND g.owner_id = auth.uid()
    )
  );
