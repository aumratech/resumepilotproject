-- ============================================================================
-- PadiCV Proctored Assessment & Mock Interview Platform — Additive Migration
-- Backward-compatible: does NOT drop, rename, or alter any existing tables.
-- Raw camera/screen recordings are NOT stored by default (event metadata only).
-- Hidden test cases & correct answers stay strictly server-side.
-- ============================================================================

-- 1. Proctored Assessments Catalog / Custom Definitions
CREATE TABLE IF NOT EXISTS public.assessments (
  id TEXT PRIMARY KEY,
  "userId" TEXT REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Technical MCQs',
  difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "totalQuestions" INTEGER NOT NULL DEFAULT 10,
  "passingPercentage" INTEGER NOT NULL DEFAULT 60,
  "negativeMarking" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "sectionalTiming" BOOLEAN NOT NULL DEFAULT false,
  "randomizeQuestions" BOOLEAN NOT NULL DEFAULT true,
  "randomizeOptions" BOOLEAN NOT NULL DEFAULT true,
  "maxViolations" INTEGER NOT NULL DEFAULT 3,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  "resumeId" TEXT REFERENCES public.resume_versions(id) ON DELETE SET NULL,
  language TEXT NOT NULL DEFAULT 'en-IN',
  status TEXT NOT NULL DEFAULT 'available', -- 'available' | 'upcoming' | 'archived'
  "scheduledAt" TIMESTAMPTZ,
  "isSystemTemplate" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessments_user_created
  ON public.assessments("userId", "createdAt" DESC);

-- 2. Assessment Sections
CREATE TABLE IF NOT EXISTS public.assessment_sections (
  id TEXT PRIMARY KEY,
  "assessmentId" TEXT NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  "orderIndex" INTEGER NOT NULL DEFAULT 1,
  "durationMinutes" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessment_sections_assessment
  ON public.assessment_sections("assessmentId", "orderIndex");

-- 3. Assessment Questions (correctAnswer & hiddenTestCases NEVER returned to client!)
CREATE TABLE IF NOT EXISTS public.assessment_questions (
  id TEXT PRIMARY KEY,
  "assessmentId" TEXT NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  "sectionId" TEXT REFERENCES public.assessment_sections(id) ON DELETE SET NULL,
  "orderIndex" INTEGER NOT NULL DEFAULT 1,
  format TEXT NOT NULL DEFAULT 'single_choice',
  -- 'single_choice' | 'multiple_choice' | 'numerical' | 'fill_blank' | 'descriptive' | 'coding' | 'sql' | 'case_study'
  prompt TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'Intermediate',
  marks DOUBLE PRECISION NOT NULL DEFAULT 1,
  options JSONB NOT NULL DEFAULT '[]'::jsonb,
  "starterCode" JSONB,
  "sampleTestCases" JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Server-only grading fields:
  "correctAnswer" JSONB,
  "hiddenTestCases" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "rubricPoints" JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT,
  topic TEXT NOT NULL DEFAULT 'General',
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessment_questions_assessment_order
  ON public.assessment_questions("assessmentId", "orderIndex");

-- 4. Proctored Assessment Attempts (authoritative server timer & single active attempt)
CREATE TABLE IF NOT EXISTS public.proctored_attempts (
  id TEXT PRIMARY KEY,
  "assessmentId" TEXT NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'preflight',
  -- 'preflight' | 'in_progress' | 'locked' | 'submitted' | 'auto_submitted' | 'expired'
  "sessionToken" TEXT NOT NULL,
  "activeTabId" TEXT,
  "startedAt" TIMESTAMPTZ,
  "endsAt" TIMESTAMPTZ,
  "submittedAt" TIMESTAMPTZ,
  "lastHeartbeatAt" TIMESTAMPTZ,
  "violationCount" INTEGER NOT NULL DEFAULT 0,
  "maxViolations" INTEGER NOT NULL DEFAULT 3,
  "questionOrder" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "consentAccepted" BOOLEAN NOT NULL DEFAULT false,
  "consentAt" TIMESTAMPTZ,
  "submissionReason" TEXT, -- 'user_submit' | 'time_expired' | 'violation_limit'
  "totalScore" DOUBLE PRECISION,
  "maxScore" DOUBLE PRECISION,
  "percentage" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_proctored_attempts_user_status
  ON public.proctored_attempts("userId", status, "createdAt" DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_proctored_attempts_single_active
  ON public.proctored_attempts("userId", "assessmentId")
  WHERE status IN ('preflight', 'in_progress', 'locked');

-- 5. Saved Answers (auto-saved & recovered across refresh/crash)
CREATE TABLE IF NOT EXISTS public.assessment_answers (
  id TEXT PRIMARY KEY,
  "attemptId" TEXT NOT NULL REFERENCES public.proctored_attempts(id) ON DELETE CASCADE,
  "questionId" TEXT NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  response JSONB,
  code TEXT,
  "codeLanguage" TEXT,
  "markedForReview" BOOLEAN NOT NULL DEFAULT false,
  visited BOOLEAN NOT NULL DEFAULT false,
  "timeSpentSeconds" INTEGER NOT NULL DEFAULT 0,
  "isCorrect" BOOLEAN,
  "awardedMarks" DOUBLE PRECISION,
  feedback TEXT,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("attemptId", "questionId")
);
CREATE INDEX IF NOT EXISTS idx_assessment_answers_attempt
  ON public.assessment_answers("attemptId");

-- 6. Coding Submissions (isolated sandbox execution metadata)
CREATE TABLE IF NOT EXISTS public.coding_submissions (
  id TEXT PRIMARY KEY,
  "attemptId" TEXT NOT NULL REFERENCES public.proctored_attempts(id) ON DELETE CASCADE,
  "questionId" TEXT NOT NULL REFERENCES public.assessment_questions(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  code TEXT NOT NULL,
  "isFinal" BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pending', -- 'passed' | 'partial' | 'failed' | 'compile_error' | 'runtime_error' | 'sandbox_unavailable'
  "passedCount" INTEGER NOT NULL DEFAULT 0,
  "totalCount" INTEGER NOT NULL DEFAULT 0,
  "executionTimeMs" DOUBLE PRECISION,
  "memoryKb" INTEGER,
  output TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coding_submissions_attempt_q
  ON public.coding_submissions("attemptId", "questionId", "createdAt" DESC);

-- 7. Proctoring Sessions & Events (metadata only — no raw video/screen saved)
CREATE TABLE IF NOT EXISTS public.proctoring_sessions (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "entityType" TEXT NOT NULL, -- 'assessment' | 'interview'
  "entityId" TEXT NOT NULL,
  "consentAccepted" BOOLEAN NOT NULL DEFAULT false,
  "consentVersion" TEXT NOT NULL DEFAULT '1.0',
  "retentionDays" INTEGER NOT NULL DEFAULT 30,
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "endedAt" TIMESTAMPTZ,
  "violationCount" INTEGER NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'active', -- 'active' | 'completed' | 'terminated'
  UNIQUE ("entityType", "entityId")
);
CREATE INDEX IF NOT EXISTS idx_proctoring_sessions_user
  ON public.proctoring_sessions("userId", "startedAt" DESC);

CREATE TABLE IF NOT EXISTS public.proctoring_events (
  id TEXT PRIMARY KEY,
  "proctoringSessionId" TEXT NOT NULL REFERENCES public.proctoring_sessions(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "eventType" TEXT NOT NULL,
  -- 'fullscreen_exit' | 'tab_switch' | 'visibility_hidden' | 'focus_loss' | 'camera_disconnect' | 'mic_disconnect' | 'screen_share_end' | 'duplicate_session' | 'network_offline' | 'page_refresh' | 'clipboard_event' | 'no_face' | 'multiple_faces' | 'window_close'
  severity TEXT NOT NULL DEFAULT 'info', -- 'info' | 'warning' | 'violation'
  counted BOOLEAN NOT NULL DEFAULT false,
  "dedupeKey" TEXT,
  details JSONB,
  "reviewStatus" TEXT NOT NULL DEFAULT 'unreviewed', -- 'unreviewed' | 'cleared' | 'flagged'
  "occurredAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_proctoring_events_session_time
  ON public.proctoring_events("proctoringSessionId", "occurredAt" DESC);

-- 8. Pre-Assessment System Check Results
CREATE TABLE IF NOT EXISTS public.system_check_results (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  checks JSONB NOT NULL DEFAULT '{}'::jsonb,
  "allMandatoryPassed" BOOLEAN NOT NULL DEFAULT false,
  "userAgent" TEXT,
  "checkedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_system_check_results_entity
  ON public.system_check_results("entityType", "entityId", "checkedAt" DESC);

-- 9. Assessment Reports (separate from proctoring events!)
CREATE TABLE IF NOT EXISTS public.assessment_reports (
  id TEXT PRIMARY KEY,
  "attemptId" TEXT NOT NULL UNIQUE REFERENCES public.proctored_attempts(id) ON DELETE CASCADE,
  "assessmentId" TEXT NOT NULL REFERENCES public.assessments(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "overallScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "maxScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "percentage" INTEGER NOT NULL DEFAULT 0,
  "accuracyPct" INTEGER NOT NULL DEFAULT 0,
  "attemptedCount" INTEGER NOT NULL DEFAULT 0,
  "correctCount" INTEGER NOT NULL DEFAULT 0,
  "incorrectCount" INTEGER NOT NULL DEFAULT 0,
  "totalQuestions" INTEGER NOT NULL DEFAULT 0,
  passed BOOLEAN NOT NULL DEFAULT false,
  "sectionBreakdown" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "topicStrengths" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "weakAreas" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "questionDetails" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "recommendedPlan" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessment_reports_user_created
  ON public.assessment_reports("userId", "createdAt" DESC);

-- 10. Proctored Interview Session Extensions (nullable additive columns on mock_interviews)
ALTER TABLE public.mock_interviews
  ADD COLUMN IF NOT EXISTS "sessionToken" TEXT,
  ADD COLUMN IF NOT EXISTS "activeTabId" TEXT,
  ADD COLUMN IF NOT EXISTS "endsAt" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "currentStage" TEXT DEFAULT 'Introduction',
  ADD COLUMN IF NOT EXISTS "consentAccepted" BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS "violationCount" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "lastHeartbeatAt" TIMESTAMPTZ;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'assessments',
    'assessment_sections',
    'assessment_questions',
    'proctored_attempts',
    'assessment_answers',
    'coding_submissions',
    'proctoring_sessions',
    'proctoring_events',
    'system_check_results',
    'assessment_reports'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users manage own rows" ON public.%I;', tbl);
  END LOOP;

  -- User-scoped tables
  FOREACH tbl IN ARRAY ARRAY[
    'proctored_attempts',
    'assessment_answers',
    'coding_submissions',
    'proctoring_sessions',
    'proctoring_events',
    'system_check_results',
    'assessment_reports'
  ] LOOP
    EXECUTE format(
      'CREATE POLICY "Users manage own rows" ON public.%I FOR ALL TO authenticated USING ("userId" = (SELECT auth.uid())::text) WITH CHECK ("userId" = (SELECT auth.uid())::text);',
      tbl
    );
  END LOOP;

  -- Assessments visible if owned or system template
  EXECUTE 'CREATE POLICY "Users read templates and manage own" ON public.assessments FOR SELECT TO authenticated USING ("isSystemTemplate" = true OR "userId" = (SELECT auth.uid())::text);';
  EXECUTE 'CREATE POLICY "Users write own assessments" ON public.assessments FOR ALL TO authenticated USING ("userId" = (SELECT auth.uid())::text) WITH CHECK ("userId" = (SELECT auth.uid())::text);';
  -- Questions & sections strictly accessed via server routes so hidden answers/tests stay secret
END $$;
