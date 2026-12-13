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
