-- NIVORA API Role Grants
-- The Supabase API roles need table privileges before Row-Level Security can
-- filter rows. RLS still enforces per-user access; these grants only let the
-- PostgREST/Storage roles reach the tables at all.
--
-- Safe to run repeatedly, and safe to run after 0001–0005.

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

GRANT SELECT, INSERT, UPDATE, DELETE
  ON ALL TABLES IN SCHEMA public
  TO anon, authenticated, service_role;

GRANT USAGE, SELECT
  ON ALL SEQUENCES IN SCHEMA public
  TO anon, authenticated, service_role;

GRANT EXECUTE
  ON ALL FUNCTIONS IN SCHEMA public
  TO anon, authenticated, service_role;

-- Future tables created by the same owner inherit the same access.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES
  TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES
  TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS
  TO anon, authenticated, service_role;

-- The API reads auth.uid()/auth.role() inside RLS policies.
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

-- Storage API roles need to resolve the bucket/object tables. Row access is
-- still governed by the storage policies created in 0002.
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
