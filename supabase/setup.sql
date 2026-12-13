-- NIVORA one-shot Supabase setup. Paste the whole file into Supabase SQL Editor and run it.
-- Idempotent: safe to run again if a statement fails partway.


-- ============================================================
-- 0001_initial_schema.sql
-- ============================================================
-- NIVORA Initial Database Schema (Phase 1-4 MVP)
-- Enforces user_id ownership + Row-Level Security on all domain tables.
--
-- This migration is idempotent: it is safe to run again if a previous attempt
-- stopped partway through (Supabase's SQL editor does not roll back the whole
-- script when one statement fails).

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUMS
-- ============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'task_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.task_status AS ENUM ('inbox', 'upcoming', 'in_progress', 'completed', 'cancelled');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'task_priority' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.task_priority AS ENUM ('low', 'medium', 'high', 'urgent');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'event_category' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.event_category AS ENUM ('academic', 'personal', 'professional', 'meetings', 'projects', 'health_fitness', 'spiritual');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'event_source_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.event_source_type AS ENUM ('manual', 'time_block', 'gcal_external');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'reminder_target_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.reminder_target_type AS ENUM ('task', 'event', 'assignment', 'exam');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'reminder_channel' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.reminder_channel AS ENUM ('in_app', 'web_push', 'email');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'reminder_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.reminder_status AS ENUM ('pending', 'queued', 'sent', 'dismissed', 'failed');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'project_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.project_status AS ENUM ('active', 'on_hold', 'completed', 'archived');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'note_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.note_type AS ENUM ('quick', 'lecture', 'meeting', 'idea', 'project');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'class_session_type' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.class_session_type AS ENUM ('lecture', 'lab', 'tutorial');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'ai_permission_level' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.ai_permission_level AS ENUM ('read', 'recommend', 'execute');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'ai_proposal_status' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.ai_proposal_status AS ENUM ('pending', 'approved', 'rejected', 'partially_applied', 'expired');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'nova_mode' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.nova_mode AS ENUM ('assistant', 'manual');
  END IF;
END;
$$;

-- ============================================================================
-- SHARED TRIGGER: updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. IDENTITY, PREFERENCES & LIFE SPACES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  avatar_url TEXT,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  onboarding_completed BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'dark',
  week_starts_on SMALLINT NOT NULL DEFAULT 1 CHECK (week_starts_on BETWEEN 0 AND 6),
  work_day_start TIME NOT NULL DEFAULT '08:00:00',
  work_day_end TIME NOT NULL DEFAULT '21:00:00',
  default_reminder_minutes INTEGER NOT NULL DEFAULT 15,
  nova_mode nova_mode NOT NULL DEFAULT 'assistant',
  nova_auto_create_simple_tasks BOOLEAN NOT NULL DEFAULT true,
  nova_auto_reschedule BOOLEAN NOT NULL DEFAULT false,
  quiet_hours_start TIME,
  quiet_hours_end TIME,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.life_spaces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#6366F1',
  icon TEXT NOT NULL DEFAULT 'layers',
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, slug)
);

-- ============================================================================
-- 2. PROJECTS & MILESTONES
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  space_id UUID REFERENCES public.life_spaces(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status project_status NOT NULL DEFAULT 'active',
  due_date DATE,
  color_hex TEXT NOT NULL DEFAULT '#8B5CF6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  due_date DATE,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. TASKS, SUBTASKS & LABELS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  space_id UUID REFERENCES public.life_spaces(id) ON DELETE SET NULL,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  milestone_id UUID REFERENCES public.milestones(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  status task_status NOT NULL DEFAULT 'inbox',
  priority task_priority NOT NULL DEFAULT 'medium',
  start_date DATE,
  due_at TIMESTAMPTZ,
  estimated_minutes INTEGER CHECK (estimated_minutes IS NULL OR estimated_minutes > 0),
  recurrence_rule TEXT,
  recurrence_parent_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  completed_at TIMESTAMPTZ,
  archived_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.subtasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  is_completed BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.labels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#3B82F6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

CREATE TABLE IF NOT EXISTS public.task_labels (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  label_id UUID NOT NULL REFERENCES public.labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

-- ============================================================================
-- 4. CALENDAR, EVENTS & REMINDERS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  space_id UUID REFERENCES public.life_spaces(id) ON DELETE SET NULL,
  task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  category event_category NOT NULL DEFAULT 'personal',
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  is_all_day BOOLEAN NOT NULL DEFAULT false,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  location TEXT,
  recurrence_rule TEXT,
  source_type event_source_type NOT NULL DEFAULT 'manual',
  is_busy BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_at > start_at)
);

CREATE TABLE IF NOT EXISTS public.event_exceptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('event', 'class_session')),
  source_id UUID NOT NULL,
  original_start_at TIMESTAMPTZ NOT NULL,
  exception_type TEXT NOT NULL CHECK (exception_type IN ('cancelled', 'modified')),
  override_start_at TIMESTAMPTZ,
  override_end_at TIMESTAMPTZ,
  override_location TEXT,
  override_title TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type reminder_target_type NOT NULL,
  target_id UUID NOT NULL,
  remind_at TIMESTAMPTZ NOT NULL,
  channel reminder_channel NOT NULL DEFAULT 'in_app',
  status reminder_status NOT NULL DEFAULT 'pending',
  idempotency_key TEXT NOT NULL UNIQUE,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 5. ACADEMIC MANAGEMENT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.academic_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_id UUID NOT NULL REFERENCES public.academic_sessions(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  semester_id UUID NOT NULL REFERENCES public.semesters(id) ON DELETE CASCADE,
  space_id UUID REFERENCES public.life_spaces(id) ON DELETE SET NULL,
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  lecturer_name TEXT,
  lecturer_contact TEXT,
  credit_units INTEGER,
  color_hex TEXT NOT NULL DEFAULT '#10B981',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, semester_id, code)
);

CREATE TABLE IF NOT EXISTS public.class_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  venue TEXT,
  session_type class_session_type NOT NULL DEFAULT 'lecture',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_time > start_time)
);

CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  task_id UUID NOT NULL UNIQUE REFERENCES public.tasks(id) ON DELETE CASCADE,
  weight_percent NUMERIC(5,2),
  grade TEXT,
  max_score NUMERIC,
  achieved_score NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.examinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  exam_date TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 120,
  venue TEXT,
  seat_info TEXT,
  syllabus_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id UUID NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('link', 'file', 'video', 'textbook')),
  url TEXT,
  storage_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 6. NOTES & ATTACHMENTS
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.notebooks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  space_id UUID REFERENCES public.life_spaces(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notebook_id UUID REFERENCES public.notebooks(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  content_markdown TEXT NOT NULL DEFAULT '',
  note_type note_type NOT NULL DEFAULT 'quick',
  is_archived BOOLEAN NOT NULL DEFAULT false,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content_markdown, ''))
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.note_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  note_id UUID NOT NULL REFERENCES public.notes(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('task', 'course', 'project', 'event')),
  target_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (note_id, target_type, target_id)
);

CREATE TABLE IF NOT EXISTS public.attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('note', 'project', 'task', 'course')),
  target_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes BIGINT,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 7. NOVA AI ASSISTANT
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New NOVA Session',
  context_scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES public.ai_conversations(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'tool')),
  content TEXT NOT NULL,
  tool_calls JSONB,
  token_usage JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ('daily_plan', 'reschedule', 'project_breakdown', 'bulk_mutation')),
  summary TEXT NOT NULL,
  operations JSONB NOT NULL DEFAULT '[]'::jsonb,
  conflict_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  status ai_proposal_status NOT NULL DEFAULT 'pending',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.ai_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES public.ai_conversations(id) ON DELETE SET NULL,
  proposal_id UUID REFERENCES public.ai_proposals(id) ON DELETE SET NULL,
  action_type TEXT NOT NULL,
  target_table TEXT NOT NULL,
  target_id UUID NOT NULL,
  before_state JSONB,
  after_state JSONB,
  permission_level ai_permission_level NOT NULL,
  is_reverted BOOLEAN NOT NULL DEFAULT false,
  reverted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- 8. EXTERNAL CALENDAR SYNC (RELEASE 3 READY)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.calendar_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  account_email TEXT NOT NULL,
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT NOT NULL,
  token_expires_at TIMESTAMPTZ,
  sync_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider, account_email)
);

CREATE TABLE IF NOT EXISTS public.calendar_sync_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connection_id UUID NOT NULL REFERENCES public.calendar_connections(id) ON DELETE CASCADE,
  local_entity_type TEXT NOT NULL CHECK (local_entity_type IN ('event', 'class_session')),
  local_entity_id UUID NOT NULL,
  external_calendar_id TEXT NOT NULL,
  external_event_id TEXT NOT NULL,
  sync_token TEXT,
  etag TEXT,
  sync_status TEXT NOT NULL DEFAULT 'synced',
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_tasks_user_status_due ON public.tasks (user_id, status, due_at);
CREATE INDEX IF NOT EXISTS idx_tasks_user_project ON public.tasks (user_id, project_id);
CREATE INDEX IF NOT EXISTS idx_events_user_range ON public.events (user_id, start_at, end_at);
CREATE INDEX IF NOT EXISTS idx_reminders_pending ON public.reminders (status, remind_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_notes_search ON public.notes USING GIN (search_vector);
CREATE INDEX IF NOT EXISTS idx_ai_messages_conv ON public.ai_messages (conversation_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ai_actions_user ON public.ai_actions (user_id, created_at DESC);

-- ============================================================================
-- UPDATED_AT TRIGGERS
-- ============================================================================
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'user_preferences', 'life_spaces', 'projects', 'milestones',
    'tasks', 'subtasks', 'labels', 'events', 'event_exceptions', 'reminders',
    'push_subscriptions', 'academic_sessions', 'semesters', 'courses',
    'class_sessions', 'assignments', 'examinations', 'learning_resources',
    'notebooks', 'notes', 'attachments', 'ai_conversations', 'ai_messages',
    'ai_proposals', 'ai_actions', 'calendar_connections', 'calendar_sync_records'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END;
$$;

-- ============================================================================
-- NEW USER BOOTSTRAP TRIGGER
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', 'NIVORA User'))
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill accounts created before the bootstrap trigger existed (for example
-- while the first migration attempt was incomplete). Safe to run repeatedly.
INSERT INTO public.profiles (id, full_name)
SELECT u.id, COALESCE(u.raw_user_meta_data->>'full_name', 'NIVORA User')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_preferences (user_id)
SELECT u.id FROM auth.users u
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO public.life_spaces (user_id, name, slug, color_hex, icon, is_default, sort_order)
SELECT u.id, defaults.name, defaults.slug, defaults.color_hex, defaults.icon, true, defaults.sort_order
FROM auth.users u
CROSS JOIN (
  VALUES
    ('Academic', 'academic', '#10B981', 'graduation-cap', 1),
    ('Personal', 'personal', '#6366F1', 'user', 2),
    ('Career', 'career', '#F59E0B', 'briefcase', 3),
    ('Health & Spiritual', 'health-spiritual', '#EC4899', 'heart', 4)
) AS defaults(name, slug, color_hex, icon, sort_order)
ON CONFLICT (user_id, slug) DO NOTHING;

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users manage own profile" ON public.profiles;
CREATE POLICY "Users manage own profile" ON public.profiles
  FOR ALL USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'user_preferences', 'life_spaces', 'projects', 'milestones', 'tasks',
    'subtasks', 'labels', 'task_labels', 'events', 'event_exceptions',
    'reminders', 'push_subscriptions', 'academic_sessions', 'semesters',
    'courses', 'class_sessions', 'assignments', 'examinations',
    'learning_resources', 'notebooks', 'notes', 'note_links', 'attachments',
    'ai_conversations', 'ai_messages', 'ai_proposals', 'ai_actions',
    'calendar_connections', 'calendar_sync_records'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
    EXECUTE format('DROP POLICY IF EXISTS "Users manage own %I" ON public.%I;', t, t);
    EXECUTE format(
      'CREATE POLICY "Users manage own %I" ON public.%I FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);',
      t, t
    );
  END LOOP;
END;
$$;


-- ============================================================
-- 0002_runtime_support.sql
-- ============================================================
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


-- ============================================================
-- 0003_study_library.sql
-- ============================================================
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


-- ============================================================
-- 0004_activity_tracking.sql
-- ============================================================
-- NIVORA Daily Activity Migration
-- Adds body metrics used by movement estimates and stores one activity summary
-- per user per local calendar day. Safe to run repeatedly after 0001â€“0003.

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS height_cm NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS weight_kg NUMERIC(5,1),
  ADD COLUMN IF NOT EXISTS daily_step_goal INTEGER NOT NULL DEFAULT 8000;

CREATE TABLE IF NOT EXISTS public.daily_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date DATE NOT NULL,
  steps INTEGER NOT NULL DEFAULT 0 CHECK (steps >= 0),
  distance_meters INTEGER NOT NULL DEFAULT 0 CHECK (distance_meters >= 0),
  active_energy_kcal INTEGER NOT NULL DEFAULT 0 CHECK (active_energy_kcal >= 0),
  resting_energy_kcal INTEGER NOT NULL DEFAULT 0 CHECK (resting_energy_kcal >= 0),
  calories_burned_kcal INTEGER NOT NULL DEFAULT 0 CHECK (calories_burned_kcal >= 0),
  active_minutes INTEGER NOT NULL DEFAULT 0 CHECK (active_minutes >= 0),
  goal_steps INTEGER NOT NULL DEFAULT 8000 CHECK (goal_steps > 0),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('sensor', 'manual', 'mixed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, activity_date)
);

-- Keep the conflict target available even if an early table version was created
-- without the table-level unique constraint.
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_activities_user_date
  ON public.daily_activities (user_id, activity_date);

CREATE INDEX IF NOT EXISTS idx_daily_activities_user_recent
  ON public.daily_activities (user_id, activity_date DESC);

ALTER TABLE public.daily_activities ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own daily_activities" ON public.daily_activities;
CREATE POLICY "Users manage own daily_activities"
  ON public.daily_activities FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_daily_activities_updated_at ON public.daily_activities;
CREATE TRIGGER trg_daily_activities_updated_at
  BEFORE UPDATE ON public.daily_activities
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

COMMENT ON TABLE public.daily_activities IS
  'Per-day movement totals; estimates are computed from the user body metrics in user_preferences.';


-- ============================================================
-- 0005_community.sql
-- ============================================================
-- NIVORA Community Migration
-- Adds student/teacher roles plus the social layer: friendships, study groups,
-- live class rooms, shared materials, and messages. Safe to run repeatedly
-- after 0001â€“0004.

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
  direct_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  body TEXT NOT NULL CHECK (char_length(body) BETWEEN 1 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT community_messages_target_check
    CHECK (num_nonnulls(group_id, room_id, direct_user_id) = 1)
);

CREATE INDEX IF NOT EXISTS idx_community_messages_group
  ON public.community_messages (group_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_messages_room
  ON public.community_messages (room_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_messages_direct_recipient
  ON public.community_messages (direct_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_community_messages_direct_sender
  ON public.community_messages (sender_id, direct_user_id, created_at);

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


-- ============================================================
-- 0006_grants.sql
-- ============================================================
-- NIVORA API Role Grants
-- The Supabase API roles need table privileges before Row-Level Security can
-- filter rows. RLS still enforces per-user access; these grants only let the
-- PostgREST/Storage roles reach the tables at all.
--
-- Safe to run repeatedly, and safe to run after 0001â€“0005.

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

-- ============================================================
-- 0007_gcal_sync.sql
-- ============================================================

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

-- ============================================================
-- 0008_community_hardening.sql
-- ============================================================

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


-- ============================================================
-- 0009_direct_friend_chat.sql
-- ============================================================

ALTER TABLE public.community_messages
  ADD COLUMN IF NOT EXISTS direct_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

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


-- 0012_ai_usage.sql
-- Server-side AI budgets. Per-minute limits stay in the app; these tables back
-- a per-user daily cap and a deployment-wide monthly request cap so one account
-- (or a runaway client) cannot spend the whole Gemini budget.
-- Safe to run repeatedly after 0001-0011.

CREATE TABLE IF NOT EXISTS public.ai_usage_by_day (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_day DATE NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, usage_day)
);

CREATE TABLE IF NOT EXISTS public.ai_usage_by_month (
  period DATE PRIMARY KEY,
  request_count INTEGER NOT NULL DEFAULT 0
);

-- These tables are only reached through the security-definer function below.
ALTER TABLE public.ai_usage_by_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_by_month ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage_by_day FROM anon, authenticated;
REVOKE ALL ON public.ai_usage_by_month FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_usage_by_day TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ai_usage_by_month TO service_role;

-- Atomically checks both budgets and consumes one request when both allow it.
-- Returns: ok | daily | monthly | unauthenticated | misconfigured.
CREATE OR REPLACE FUNCTION public.consume_ai_request(
  p_daily_limit INTEGER,
  p_monthly_limit INTEGER
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  today DATE := (now() AT TIME ZONE 'utc')::date;
  month_start DATE := date_trunc('month', now() AT TIME ZONE 'utc')::date;
  used_today INTEGER;
  used_month INTEGER;
BEGIN
  IF uid IS NULL THEN
    RETURN 'unauthenticated';
  END IF;
  IF p_daily_limit IS NULL OR p_daily_limit < 1
     OR p_monthly_limit IS NULL OR p_monthly_limit < 1 THEN
    RETURN 'misconfigured';
  END IF;

  -- Serialise monthly accounting so concurrent requests cannot exceed the cap.
  INSERT INTO public.ai_usage_by_month (period, request_count)
  VALUES (month_start, 0)
  ON CONFLICT (period) DO NOTHING;

  SELECT request_count INTO used_month
  FROM public.ai_usage_by_month
  WHERE period = month_start
  FOR UPDATE;

  IF used_month >= p_monthly_limit THEN
    RETURN 'monthly';
  END IF;

  INSERT INTO public.ai_usage_by_day (user_id, usage_day, request_count)
  VALUES (uid, today, 0)
  ON CONFLICT (user_id, usage_day) DO NOTHING;

  SELECT request_count INTO used_today
  FROM public.ai_usage_by_day
  WHERE user_id = uid AND usage_day = today
  FOR UPDATE;

  IF used_today >= p_daily_limit THEN
    RETURN 'daily';
  END IF;

  UPDATE public.ai_usage_by_day
  SET request_count = request_count + 1
  WHERE user_id = uid AND usage_day = today;

  UPDATE public.ai_usage_by_month
  SET request_count = request_count + 1
  WHERE period = month_start;

  RETURN 'ok';
END;
$$;

REVOKE ALL ON FUNCTION public.consume_ai_request(INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.consume_ai_request(INTEGER, INTEGER)
  TO authenticated, service_role;

COMMENT ON TABLE public.ai_usage_by_day IS
  'Per-user AI request counts for the daily budget.';
COMMENT ON TABLE public.ai_usage_by_month IS
  'Deployment-wide AI request counts for the monthly budget.';
COMMENT ON FUNCTION public.consume_ai_request(INTEGER, INTEGER) IS
  'Atomically consumes one AI request against the daily and monthly budgets.';

