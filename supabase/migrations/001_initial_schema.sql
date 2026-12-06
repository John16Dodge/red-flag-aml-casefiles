-- Red Flag: AML Casefiles — Initial Supabase PostgreSQL Schema & RLS
-- Covers FR-1..FR-37, SP-1..SP-32, NFR-4..NFR-16

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. PROFILES (extends auth.users; NFR-9 minimal data: email in auth.users, display_name, gameplay data)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT 'Analyst' CHECK (char_length(display_name) BETWEEN 2 AND 40),
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'moderator', 'administrator')),
  quiz_score INTEGER,
  quiz_band TEXT CHECK (quiz_band IN ('low', 'mid', 'high')),
  psych_profile JSONB NOT NULL DEFAULT '{}'::jsonb,
  adaptive_state JSONB NOT NULL DEFAULT '{
    "caution_bias": 0,
    "authority_deference": 0,
    "speed_bias": 0,
    "recent_accuracy": [],
    "missed_red_flags_total": 0,
    "wrongful_escalations_total": 0
  }'::jsonb,
  current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level >= 1),
  total_points INTEGER NOT NULL DEFAULT 0 CHECK (total_points >= 0),
  free_hints_remaining INTEGER NOT NULL DEFAULT 5 CHECK (free_hints_remaining >= 0),
  share_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Automatically provision profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(TRIM(NEW.raw_user_meta_data ->> 'display_name'), ''), 'Analyst')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 2. LEVELS (5-6 levels from onboarding to STR filing & network showdown)
CREATE TABLE IF NOT EXISTS public.levels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level_number INTEGER NOT NULL UNIQUE CHECK (level_number >= 1),
  title TEXT NOT NULL,
  stage_focus TEXT NOT NULL,
  description TEXT NOT NULL,
  pass_threshold_pct INTEGER NOT NULL DEFAULT 70 CHECK (pass_threshold_pct BETWEEN 50 AND 100),
  story_intro JSONB NOT NULL DEFAULT '{}'::jsonb,
  story_outro JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. CASES (Official storyline cases + community-submitted scenarios + seasonal twists)
-- Stored as data (NFR-16, SP-31). Players access sanitized views via Express API so answers stay hidden (FR-30).
CREATE TABLE IF NOT EXISTS public.cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  level_id UUID REFERENCES public.levels(id) ON DELETE SET NULL,
  source TEXT NOT NULL DEFAULT 'official' CHECK (source IN ('official', 'community', 'seasonal')),
  author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  credit_display_name TEXT,
  show_credit BOOLEAN NOT NULL DEFAULT FALSE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  difficulty TEXT NOT NULL DEFAULT 'standard' CHECK (difficulty IN ('beginner', 'standard', 'advanced', 'expert')),
  complexity_score INTEGER NOT NULL DEFAULT 1 CHECK (complexity_score BETWEEN 1 AND 5),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  case_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cases_level_active ON public.cases(level_id, is_active, is_hidden);
CREATE INDEX IF NOT EXISTS idx_cases_source_active ON public.cases(source, is_active, is_hidden);

-- 4. CASE ATTEMPTS (Tracks timer anchor, adaptive decisions, retries up to 3 total runs per FR-29)
CREATE TABLE IF NOT EXISTS public.case_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (attempt_number BETWEEN 1 AND 3),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
  seed INTEGER NOT NULL,
  timer_limit_sec INTEGER NOT NULL CHECK (timer_limit_sec > 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  current_stage_idx INTEGER NOT NULL DEFAULT 0,
  decisions JSONB NOT NULL DEFAULT '[]'::jsonb,
  story_flags JSONB NOT NULL DEFAULT '{}'::jsonb,
  clues_found JSONB NOT NULL DEFAULT '[]'::jsonb,
  clues_missed JSONB NOT NULL DEFAULT '[]'::jsonb,
  traps_triggered JSONB NOT NULL DEFAULT '[]'::jsonb,
  hints_used INTEGER NOT NULL DEFAULT 0,
  str_draft JSONB,
  score_pct INTEGER CHECK (score_pct BETWEEN 0 AND 100),
  points_earned INTEGER NOT NULL DEFAULT 0,
  debrief_summary JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_attempts_user_case ON public.case_attempts(user_id, case_id, attempt_number);

-- 5. BADGES & USER BADGES
CREATE TABLE IF NOT EXISTS public.badges (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('milestone', 'behavior', 'community', 'mastery')),
  icon TEXT NOT NULL DEFAULT 'shield',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_id TEXT NOT NULL REFERENCES public.badges(id) ON DELETE CASCADE,
  case_id UUID REFERENCES public.cases(id) ON DELETE SET NULL,
  awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, badge_id)
);

-- 6. SCENARIO REPORTS (FR-19: unique per user+case, auto-hides at threshold)
CREATE TABLE IF NOT EXISTS public.scenario_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  case_id UUID NOT NULL REFERENCES public.cases(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (char_length(reason) BETWEEN 5 AND 500),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'dismissed', 'actioned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (case_id, reporter_id)
);

-- 7. PLACEMENT QUIZ QUESTIONS (FR-12a)
CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id TEXT PRIMARY KEY,
  prompt TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_index INTEGER NOT NULL,
  explanation TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 8. USAGE EVENTS (FR-23 basic statistics)
CREATE TABLE IF NOT EXISTS public.usage_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_usage_events_type_created ON public.usage_events(event_type, created_at);

-- =====================================================================
-- ROW LEVEL SECURITY (NFR-6)
-- =====================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenario_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.usage_events ENABLE ROW LEVEL SECURITY;

-- Helper to check current user's role safely
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Profiles: users read their own profile; only admins read/manage all profiles
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id OR public.current_user_role() = 'administrator');

CREATE POLICY "Users can update own safe profile fields"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Prevent direct client tampering of role/points/level via column trigger
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_setting('role', true) = 'authenticated' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.current_level IS DISTINCT FROM OLD.current_level
       OR NEW.total_points IS DISTINCT FROM OLD.total_points
       OR NEW.free_hints_remaining IS DISTINCT FROM OLD.free_hints_remaining THEN
      RAISE EXCEPTION 'Privileged profile columns can only be updated by server';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_privileged_columns();

-- Levels & Badges: public read for published levels and badges
CREATE POLICY "Published levels are readable"
  ON public.levels FOR SELECT
  USING (is_published = TRUE OR public.current_user_role() = 'administrator');

CREATE POLICY "Badges are readable"
  ON public.badges FOR SELECT
  USING (TRUE);

-- Cases: NEVER directly readable by players (prevents leaking answer keys during active play; Express serves sanitized views)
CREATE POLICY "Admins and moderators can read cases"
  ON public.cases FOR SELECT
  USING (public.current_user_role() IN ('administrator', 'moderator'));

-- Case attempts: players read only their own attempts
CREATE POLICY "Users can read own case attempts"
  ON public.case_attempts FOR SELECT
  USING (auth.uid() = user_id OR public.current_user_role() = 'administrator');

-- User badges: players read only their own badges
CREATE POLICY "Users can read own badges"
  ON public.user_badges FOR SELECT
  USING (auth.uid() = user_id OR public.current_user_role() = 'administrator');

-- Scenario reports: moderators/admins read all; reporters read own
CREATE POLICY "Reporters and staff can read reports"
  ON public.scenario_reports FOR SELECT
  USING (auth.uid() = reporter_id OR public.current_user_role() IN ('administrator', 'moderator'));

-- Quiz questions & Usage events: server-managed
CREATE POLICY "Admins can read usage events"
  ON public.usage_events FOR SELECT
  USING (public.current_user_role() = 'administrator');
