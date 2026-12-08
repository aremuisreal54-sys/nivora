-- NIVORA Runtime Support Migration
-- Aligns schema with the deterministic scheduling, reminder and attachment
-- workflows added to the application services.

-- Projected weekly class sessions appear in the unified calendar as first-class
-- items, so they need their own source type.
ALTER TYPE public.event_source_type ADD VALUE IF NOT EXISTS 'class_session';

-- Cross-module links described in the Technical PRD.
ALTER TABLE public.examinations
  ADD COLUMN IF NOT EXISTS event_id UUID REFERENCES public.events(id) ON DELETE SET NULL;

-- milestones.goal_id is intentionally nullable until Goals (Release 2) lands.
ALTER TABLE public.milestones
  ADD COLUMN IF NOT EXISTS goal_id UUID;

-- Reminder retry bookkeeping for the dispatch worker.
ALTER TABLE public.reminders
  ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error TEXT;

-- Indexes used by projection and dispatch queries.
CREATE INDEX IF NOT EXISTS idx_event_exceptions_source
  ON public.event_exceptions (user_id, source_type, source_id, original_start_at);
CREATE INDEX IF NOT EXISTS idx_class_sessions_course
  ON public.class_sessions (user_id, course_id);
CREATE INDEX IF NOT EXISTS idx_examinations_course
  ON public.examinations (user_id, course_id, exam_date);
CREATE INDEX IF NOT EXISTS idx_notes_links_note
  ON public.note_links (user_id, note_id);

-- Private attachment storage. Objects are addressed by user-scoped paths:
--   {user_id}/{target_type}/{target_id}/{file_name}
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nivora-attachments',
  'nivora-attachments',
  false,
  10485760,
  ARRAY['image/*', 'application/pdf', 'text/*', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
)
ON CONFLICT (id) DO NOTHING;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users manage own attachments'
  ) THEN
    CREATE POLICY "Users manage own attachments"
      ON storage.objects FOR ALL
      USING (
        bucket_id = 'nivora-attachments'
        AND (storage.foldername(name))[1] = auth.uid()::text
      )
      WITH CHECK (
        bucket_id = 'nivora-attachments'
        AND (storage.foldername(name))[1] = auth.uid()::text
      );
  END IF;
END;
$$;
