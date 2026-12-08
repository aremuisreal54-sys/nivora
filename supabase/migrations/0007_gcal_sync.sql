-- Google Calendar Two-Way & Phone Sync Support

ALTER TABLE public.calendar_connections
  ADD COLUMN IF NOT EXISTS target_calendar_id TEXT NOT NULL DEFAULT 'primary',
  ADD COLUMN IF NOT EXISTS sync_token TEXT,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_sync_error TEXT;

ALTER TABLE public.calendar_sync_records
  DROP CONSTRAINT IF EXISTS calendar_sync_records_local_entity_type_check;

ALTER TABLE public.calendar_sync_records
  ADD CONSTRAINT calendar_sync_records_local_entity_type_check
  CHECK (local_entity_type IN ('event', 'class_session', 'task', 'exam'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_calendar_sync_unique_entity
  ON public.calendar_sync_records (connection_id, local_entity_type, local_entity_id);
