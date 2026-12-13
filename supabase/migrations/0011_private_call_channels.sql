-- 0011_private_call_channels.sql
-- Community call signalling used public Realtime broadcast topics, so any
-- signed-in user who guessed a topic could listen in or inject signals.
-- This migration authorises private topics against the same membership rules
-- the app enforces in authorizeCommunityCall().
-- Safe to run repeatedly after 0001-0010.

CREATE OR REPLACE FUNCTION public.can_access_call_channel(channel_name TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  rest TEXT;
  first_id TEXT;
  second_id TEXT;
  group_id_text TEXT;
  room_id_text TEXT;
BEGIN
  IF uid IS NULL OR channel_name IS NULL THEN
    RETURN FALSE;
  END IF;

  -- Direct call topics look like nivora-call-direct:<user-a>:<user-b>.
  IF channel_name LIKE 'nivora-call-direct:%' THEN
    rest := substr(channel_name, length('nivora-call-direct:') + 1);
    first_id := split_part(rest, ':', 1);
    second_id := split_part(rest, ':', 2);
    IF first_id = ''
       OR second_id = ''
       OR split_part(rest, ':', 3) <> '' THEN
      RETURN FALSE;
    END IF;
    IF uid::text NOT IN (first_id, second_id) THEN
      RETURN FALSE;
    END IF;
    RETURN EXISTS (
      SELECT 1
      FROM public.community_friendships f
      WHERE f.status = 'accepted'
        AND (
          (f.requester_id::text = first_id AND f.addressee_id::text = second_id)
          OR (f.requester_id::text = second_id AND f.addressee_id::text = first_id)
        )
    );
  END IF;

  -- Group call topics look like nivora-call-group:<group-id>.
  IF channel_name LIKE 'nivora-call-group:%' THEN
    group_id_text := substr(channel_name, length('nivora-call-group:') + 1);
    IF group_id_text = '' OR group_id_text LIKE '%:%' THEN
      RETURN FALSE;
    END IF;
    RETURN EXISTS (
      SELECT 1
      FROM public.community_group_members m
      WHERE m.group_id::text = group_id_text AND m.user_id = uid
    ) OR EXISTS (
      SELECT 1
      FROM public.community_groups g
      WHERE g.id::text = group_id_text AND g.owner_id = uid
    );
  END IF;

  -- Room call topics look like nivora-call-room:<room-id>.
  IF channel_name LIKE 'nivora-call-room:%' THEN
    room_id_text := substr(channel_name, length('nivora-call-room:') + 1);
    IF room_id_text = '' OR room_id_text LIKE '%:%' THEN
      RETURN FALSE;
    END IF;
    RETURN EXISTS (
      SELECT 1
      FROM public.community_rooms r
      WHERE r.id::text = room_id_text
        AND r.status <> 'ended'
        AND (
          r.host_id = uid
          OR EXISTS (
            SELECT 1
            FROM public.community_room_participants p
            WHERE p.room_id = r.id AND p.user_id = uid
          )
        )
    );
  END IF;

  RETURN FALSE;
END;
$$;

REVOKE ALL ON FUNCTION public.can_access_call_channel(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_call_channel(TEXT)
  TO authenticated, service_role;

-- Realtime evaluates these policies when a client subscribes to a private
-- topic. If the project's Realtime version has no messages table, skip rather
-- than break the rest of the setup.
DO $$
BEGIN
  IF to_regclass('realtime.messages') IS NULL THEN
    RAISE NOTICE 'realtime.messages is unavailable; private call policies were skipped';
    RETURN;
  END IF;

  EXECUTE 'DROP POLICY IF EXISTS "Call participants read call broadcasts" ON realtime.messages';
  EXECUTE $policy$
    CREATE POLICY "Call participants read call broadcasts"
      ON realtime.messages FOR SELECT
      TO authenticated
      USING (public.can_access_call_channel(realtime.topic()))
  $policy$;

  EXECUTE 'DROP POLICY IF EXISTS "Call participants send call broadcasts" ON realtime.messages';
  EXECUTE $policy$
    CREATE POLICY "Call participants send call broadcasts"
      ON realtime.messages FOR INSERT
      TO authenticated
      WITH CHECK (public.can_access_call_channel(realtime.topic()))
  $policy$;
END $$;

COMMENT ON FUNCTION public.can_access_call_channel(TEXT) IS
  'Returns true when the signed-in user may use the given private call topic.';
