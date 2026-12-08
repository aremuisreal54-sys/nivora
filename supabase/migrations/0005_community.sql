-- NIVORA Community Migration
-- Adds student/teacher roles plus the social layer: friendships, study groups,
-- live class rooms, shared materials, and messages. Safe to run repeatedly
-- after 0001–0004.

-- ============================================================================
-- PROFILE ROLE
-- ============================================================================
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_role_check'
      AND conrelid = 'public.profiles'::regclass
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_role_check
      CHECK (role IN ('student', 'teacher'));
  END IF;
END;
$$;

-- Let signed-in members discover one another in the Community directory.
-- The existing "Users manage own profile" policy continues to govern writes.
DROP POLICY IF EXISTS "Authenticated users view community profiles" ON public.profiles;
CREATE POLICY "Authenticated users view community profiles"
  ON public.profiles FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- New accounts inherit the role chosen at sign-up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'NIVORA User'),
    CASE
      WHEN NEW.raw_user_meta_data->>'role' = 'teacher' THEN 'teacher'
      ELSE 'student'
    END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  INSERT INTO public.life_spaces (user_id, name, slug, color_hex, icon, is_default, sort_order)
  VALUES
    (NEW.id, 'Academic', 'academic', '#10B981', 'graduation-cap', true, 1),
    (NEW.id, 'Personal', 'personal', '#6366F1', 'user', true, 2),
    (NEW.id, 'Career', 'career', '#F59E0B', 'briefcase', true, 3),
    (NEW.id, 'Health & Spiritual', 'health-spiritual', '#EC4899', 'heart', true, 4)
  ON CONFLICT (user_id, slug) DO NOTHING;

  RETURN NEW;
END;
$$;

-- ============================================================================
-- FRIENDSHIPS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id),
  UNIQUE (requester_id, addressee_id)
);

CREATE INDEX IF NOT EXISTS idx_community_friendships_requester
  ON public.community_friendships (requester_id, status);
CREATE INDEX IF NOT EXISTS idx_community_friendships_addressee
  ON public.community_friendships (addressee_id, status);

-- ============================================================================
-- STUDY GROUPS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.community_group_members (
  group_id UUID NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_group_members_user
  ON public.community_group_members (user_id);

-- ============================================================================
-- LIVE CLASS ROOMS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  course_code TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_rooms_status_start
  ON public.community_rooms (status, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_rooms_host
  ON public.community_rooms (host_id);

CREATE TABLE IF NOT EXISTS public.community_room_participants (
  room_id UUID NOT NULL REFERENCES public.community_rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_community_room_participants_user
  ON public.community_room_participants (user_id);

-- ============================================================================
-- SHARED MATERIALS & MESSAGES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.community_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.community_groups(id) ON DELETE CASCADE,
  room_id UUID REFERENCES public.community_rooms(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((group_id IS NOT NULL) <> (room_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_community_materials_group
  ON public.community_materials (group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_community_materials_room
  ON public.community_materials (room_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.community_groups(id) ON DELETE CASCADE,
  room_id UUID REFERENCES public.community_rooms(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((group_id IS NOT NULL) <> (room_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_community_messages_group
  ON public.community_messages (group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_messages_room
  ON public.community_messages (room_id, created_at);

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DROP TRIGGER IF EXISTS trg_community_friendships_updated_at ON public.community_friendships;
CREATE TRIGGER trg_community_friendships_updated_at
  BEFORE UPDATE ON public.community_friendships
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_community_groups_updated_at ON public.community_groups;
CREATE TRIGGER trg_community_groups_updated_at
  BEFORE UPDATE ON public.community_groups
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_community_rooms_updated_at ON public.community_rooms;
CREATE TRIGGER trg_community_rooms_updated_at
  BEFORE UPDATE ON public.community_rooms
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- ROW-LEVEL SECURITY
-- ============================================================================
ALTER TABLE public.community_friendships ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users see own community friendships" ON public.community_friendships;
CREATE POLICY "Users see own community friendships"
  ON public.community_friendships FOR ALL
  USING (auth.uid() IN (requester_id, addressee_id))
  WITH CHECK (auth.uid() IN (requester_id, addressee_id));

ALTER TABLE public.community_groups ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users view community groups" ON public.community_groups;
CREATE POLICY "Signed-in users view community groups"
  ON public.community_groups FOR SELECT
  USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Signed-in users create community groups" ON public.community_groups;
CREATE POLICY "Signed-in users create community groups"
  ON public.community_groups FOR INSERT
  WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "Owners manage community groups" ON public.community_groups;
CREATE POLICY "Owners manage community groups"
  ON public.community_groups FOR UPDATE
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "Owners delete community groups" ON public.community_groups;
CREATE POLICY "Owners delete community groups"
  ON public.community_groups FOR DELETE
  USING (owner_id = auth.uid());

ALTER TABLE public.community_group_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users view group members" ON public.community_group_members;
CREATE POLICY "Signed-in users view group members"
  ON public.community_group_members FOR SELECT
  USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Users join groups or owners add members" ON public.community_group_members;
CREATE POLICY "Users join groups or owners add members"
  ON public.community_group_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = group_id AND g.owner_id = auth.uid()
    )
  );
DROP POLICY IF EXISTS "Users leave groups or owners manage members" ON public.community_group_members;
CREATE POLICY "Users leave groups or owners manage members"
  ON public.community_group_members FOR DELETE
  USING (
    user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.community_groups g
      WHERE g.id = group_id AND g.owner_id = auth.uid()
    )
  );

ALTER TABLE public.community_rooms ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users view class rooms" ON public.community_rooms;
CREATE POLICY "Signed-in users view class rooms"
  ON public.community_rooms FOR SELECT
  USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Signed-in teachers create class rooms" ON public.community_rooms;
CREATE POLICY "Signed-in teachers create class rooms"
  ON public.community_rooms FOR INSERT
  WITH CHECK (host_id = auth.uid());
DROP POLICY IF EXISTS "Hosts manage class rooms" ON public.community_rooms;
CREATE POLICY "Hosts manage class rooms"
  ON public.community_rooms FOR UPDATE
  USING (host_id = auth.uid())
  WITH CHECK (host_id = auth.uid());
DROP POLICY IF EXISTS "Hosts delete class rooms" ON public.community_rooms;
CREATE POLICY "Hosts delete class rooms"
  ON public.community_rooms FOR DELETE
  USING (host_id = auth.uid());

ALTER TABLE public.community_room_participants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users view room participants" ON public.community_room_participants;
CREATE POLICY "Signed-in users view room participants"
  ON public.community_room_participants FOR SELECT
  USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Users join class rooms" ON public.community_room_participants;
CREATE POLICY "Users join class rooms"
  ON public.community_room_participants FOR INSERT
  WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "Users leave class rooms" ON public.community_room_participants;
CREATE POLICY "Users leave class rooms"
  ON public.community_room_participants FOR DELETE
  USING (user_id = auth.uid());

ALTER TABLE public.community_materials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in users view materials" ON public.community_materials;
CREATE POLICY "Signed-in users view materials"
  ON public.community_materials FOR SELECT
  USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "Users share materials" ON public.community_materials;
CREATE POLICY "Users share materials"
  ON public.community_materials FOR INSERT
  WITH CHECK (owner_id = auth.uid());
DROP POLICY IF EXISTS "Owners delete materials" ON public.community_materials;
CREATE POLICY "Owners delete materials"
  ON public.community_materials FOR DELETE
  USING (owner_id = auth.uid());

ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members read group and room messages" ON public.community_messages;
CREATE POLICY "Members read group and room messages"
  ON public.community_messages FOR SELECT
  USING (
    auth.uid() IS NOT NULL
    AND (
      (
        group_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_group_members m
          WHERE m.group_id = community_messages.group_id
            AND m.user_id = auth.uid()
        )
      )
      OR (
        room_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_room_participants p
          WHERE p.room_id = community_messages.room_id
            AND p.user_id = auth.uid()
        )
      )
    )
  );
DROP POLICY IF EXISTS "Members send group and room messages" ON public.community_messages;
CREATE POLICY "Members send group and room messages"
  ON public.community_messages FOR INSERT
  WITH CHECK (
    sender_id = auth.uid()
    AND (
      (
        group_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_group_members m
          WHERE m.group_id = community_messages.group_id
            AND m.user_id = auth.uid()
        )
      )
      OR (
        room_id IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM public.community_room_participants p
          WHERE p.room_id = community_messages.room_id
            AND p.user_id = auth.uid()
        )
      )
    )
  );
DROP POLICY IF EXISTS "Senders delete own messages" ON public.community_messages;
CREATE POLICY "Senders delete own messages"
  ON public.community_messages FOR DELETE
  USING (sender_id = auth.uid());

COMMENT ON TABLE public.community_friendships IS
  'Student-to-student friend requests and accepted coursemate links.';
COMMENT ON TABLE public.community_rooms IS
  'Teacher-hosted live class rooms.';
COMMENT ON TABLE public.community_materials IS
  'Links and resources shared inside groups or live class rooms.';
COMMENT ON TABLE public.community_messages IS
  'Group chat and live room chat messages.';
