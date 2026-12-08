-- NIVORA Daily Activity Migration
-- Adds body metrics used by movement estimates and stores one activity summary
-- per user per local calendar day. Safe to run repeatedly after 0001–0003.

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
