-- NIVORA Study Library Migration
-- Stores uploaded PDF notes/textbooks, extracted text, and study metadata.
-- Safe to run repeatedly after 0001 and 0002.

CREATE TABLE IF NOT EXISTS public.study_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'application/pdf',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  page_count INTEGER NOT NULL DEFAULT 0,
  text_length INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT,
  extracted_text TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_documents_user_created
  ON public.study_documents (user_id, created_at DESC);

ALTER TABLE public.study_documents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own study_documents" ON public.study_documents;
CREATE POLICY "Users manage own study_documents"
  ON public.study_documents FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_study_documents_updated_at ON public.study_documents;
CREATE TRIGGER trg_study_documents_updated_at
  BEFORE UPDATE ON public.study_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Larger textbooks need more than the original 10 MB attachment limit.
UPDATE storage.buckets
SET file_size_limit = 26214400
WHERE id = 'nivora-attachments';
