-- ============================================================================
-- PadiCV AI Career Copilot (Sarvam AI) — Backward-Compatible Additive Migration
-- Does NOT modify, rename, or drop any existing tables or user data.
-- All tables link to public.users(id) with proper FKs, indexes, and RLS.
-- No raw voice audio recordings are stored by default.
-- ============================================================================

-- 1. User Language & Voice Preferences
CREATE TABLE IF NOT EXISTS public.language_preferences (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  "preferredLanguage" TEXT NOT NULL DEFAULT 'en-IN',
  "nativeLanguage" TEXT NOT NULL DEFAULT 'te-IN',
  speaker TEXT NOT NULL DEFAULT 'shubh',
  "speechPace" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "autoPlayAudio" BOOLEAN NOT NULL DEFAULT false,
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Career Analyses (JD Intelligence + Resume/JD Compatibility Reports)
CREATE TABLE IF NOT EXISTS public.career_analyses (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  "resumeId" TEXT REFERENCES public.resume_versions(id) ON DELETE SET NULL,
  "analysisType" TEXT NOT NULL DEFAULT 'jd_intelligence', -- 'jd_intelligence' | 'match_report'
  language TEXT NOT NULL DEFAULT 'en-IN',
  title TEXT,
  company TEXT,
  "rawJdText" TEXT,
  "estimatedScore" INTEGER,
  "scoreBreakdown" JSONB,
  "extractedData" JSONB,
  "simpleExplanation" TEXT,
  "skillBreakdowns" JSONB,
  "recommendations" JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_career_analyses_user_created
  ON public.career_analyses("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_career_analyses_jd
  ON public.career_analyses("jdId") WHERE "jdId" IS NOT NULL;

-- 3. Skill Gap Reports
CREATE TABLE IF NOT EXISTS public.skill_gap_reports (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  "resumeId" TEXT REFERENCES public.resume_versions(id) ON DELETE SET NULL,
  "targetRole" TEXT,
  "estimatedMatch" INTEGER NOT NULL DEFAULT 0,
  "strongSkills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "intermediateSkills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "needsImprovement" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "missingSkills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "recommendedSkills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "userOverrides" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_skill_gap_reports_user_created
  ON public.skill_gap_reports("userId", "createdAt" DESC);

-- 4. Learning Roadmaps & Tasks
CREATE TABLE IF NOT EXISTS public.learning_roadmaps (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  "targetRole" TEXT,
  "durationDays" INTEGER NOT NULL DEFAULT 7,
  "dailyMinutes" INTEGER NOT NULL DEFAULT 60,
  language TEXT NOT NULL DEFAULT 'en-IN',
  "focusSkills" JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  "completionPct" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_learning_roadmaps_user_created
  ON public.learning_roadmaps("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS public.learning_tasks (
  id TEXT PRIMARY KEY,
  "roadmapId" TEXT NOT NULL REFERENCES public.learning_roadmaps(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "dayNumber" INTEGER NOT NULL,
  title TEXT NOT NULL,
  objectives JSONB NOT NULL DEFAULT '[]'::jsonb,
  topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  explanation TEXT,
  examples JSONB NOT NULL DEFAULT '[]'::jsonb,
  "practiceQuestions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "codingExercises" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "miniAssignment" TEXT,
  "dailyQuiz" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 60,
  "isCompleted" BOOLEAN NOT NULL DEFAULT false,
  "completedAt" TIMESTAMPTZ,
  "quizScore" INTEGER,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_learning_tasks_roadmap_day
  ON public.learning_tasks("roadmapId", "dayNumber");
CREATE INDEX IF NOT EXISTS idx_learning_tasks_user_completed
  ON public.learning_tasks("userId", "isCompleted", "completedAt");

-- 5. Skill Assessments & Attempts
CREATE TABLE IF NOT EXISTS public.skill_assessments (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  "targetSkill" TEXT NOT NULL,
  "assessmentType" TEXT NOT NULL DEFAULT 'mixed', -- 'mcq' | 'short_answer' | 'scenario' | 'sql' | 'coding_concept' | 'mixed'
  difficulty TEXT NOT NULL DEFAULT 'intermediate',
  language TEXT NOT NULL DEFAULT 'en-IN',
  questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_skill_assessments_user_created
  ON public.skill_assessments("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS public.assessment_attempts (
  id TEXT PRIMARY KEY,
  "assessmentId" TEXT NOT NULL REFERENCES public.skill_assessments(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  answers JSONB NOT NULL DEFAULT '{}'::jsonb,
  score INTEGER NOT NULL DEFAULT 0,
  "maxScore" INTEGER NOT NULL DEFAULT 100,
  "percentage" INTEGER NOT NULL DEFAULT 0,
  evaluations JSONB NOT NULL DEFAULT '[]'::jsonb,
  "weakTopics" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "nextSteps" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "durationSeconds" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_user_created
  ON public.assessment_attempts("userId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS idx_assessment_attempts_assessment
  ON public.assessment_attempts("assessmentId");

-- 6. Mock Interviews, Questions, Answers, Reports
CREATE TABLE IF NOT EXISTS public.mock_interviews (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  "resumeId" TEXT REFERENCES public.resume_versions(id) ON DELETE SET NULL,
  "interviewType" TEXT NOT NULL DEFAULT 'mixed',
  "targetRole" TEXT NOT NULL,
  company TEXT,
  language TEXT NOT NULL DEFAULT 'en-IN',
  difficulty TEXT NOT NULL DEFAULT 'intermediate',
  mode TEXT NOT NULL DEFAULT 'voice', -- 'voice' | 'text'
  "totalQuestions" INTEGER NOT NULL DEFAULT 5,
  "durationMinutes" INTEGER NOT NULL DEFAULT 20,
  status TEXT NOT NULL DEFAULT 'in_progress', -- 'in_progress' | 'paused' | 'completed' | 'abandoned'
  "elapsedSeconds" INTEGER NOT NULL DEFAULT 0,
  "overallScore" INTEGER,
  "startedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "completedAt" TIMESTAMPTZ,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_mock_interviews_user_created
  ON public.mock_interviews("userId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS public.interview_questions (
  id TEXT PRIMARY KEY,
  "interviewId" TEXT NOT NULL REFERENCES public.mock_interviews(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "orderIndex" INTEGER NOT NULL,
  question TEXT NOT NULL,
  "translatedQuestion" TEXT,
  category TEXT,
  difficulty TEXT,
  "isFollowUp" BOOLEAN NOT NULL DEFAULT false,
  skipped BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_questions_interview_order
  ON public.interview_questions("interviewId", "orderIndex");

CREATE TABLE IF NOT EXISTS public.interview_answers (
  id TEXT PRIMARY KEY,
  "interviewId" TEXT NOT NULL REFERENCES public.mock_interviews(id) ON DELETE CASCADE,
  "questionId" TEXT NOT NULL REFERENCES public.interview_questions(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "originalText" TEXT NOT NULL,
  "editedTranscript" TEXT,
  language TEXT NOT NULL DEFAULT 'en-IN',
  "inputMode" TEXT NOT NULL DEFAULT 'text', -- 'voice' | 'text'
  "technicalScore" INTEGER,
  "communicationScore" INTEGER,
  "relevanceScore" INTEGER,
  "completenessScore" INTEGER,
  "problemSolvingScore" INTEGER,
  "overallScore" INTEGER,
  "evaluation" JSONB,
  "improvedAnswer" TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_answers_interview
  ON public.interview_answers("interviewId");
CREATE INDEX IF NOT EXISTS idx_interview_answers_question
  ON public.interview_answers("questionId");

CREATE TABLE IF NOT EXISTS public.interview_reports (
  id TEXT PRIMARY KEY,
  "interviewId" TEXT NOT NULL UNIQUE REFERENCES public.mock_interviews(id) ON DELETE CASCADE,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "overallScore" INTEGER NOT NULL DEFAULT 0,
  "technicalScore" INTEGER NOT NULL DEFAULT 0,
  "relevanceScore" INTEGER NOT NULL DEFAULT 0,
  "communicationScore" INTEGER NOT NULL DEFAULT 0,
  "completenessScore" INTEGER NOT NULL DEFAULT 0,
  "problemSolvingScore" INTEGER NOT NULL DEFAULT 0,
  strengths JSONB NOT NULL DEFAULT '[]'::jsonb,
  weaknesses JSONB NOT NULL DEFAULT '[]'::jsonb,
  "missingConcepts" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "recommendedImprovements" JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_interview_reports_user_created
  ON public.interview_reports("userId", "createdAt" DESC);

-- 7. Native Language -> Professional English Coach Attempts
CREATE TABLE IF NOT EXISTS public.coach_attempts (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "sessionGroupId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL DEFAULT 1,
  question TEXT NOT NULL,
  "nativeLanguage" TEXT NOT NULL DEFAULT 'te-IN',
  "originalTranscript" TEXT NOT NULL,
  "englishTranslation" TEXT,
  "correctedEnglish" TEXT,
  "professionalAnswer" TEXT,
  "technicalVocabulary" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "missingDetails" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "followUpQuestion" TEXT,
  "technicalScore" INTEGER,
  "communicationScore" INTEGER,
  feedback TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_coach_attempts_user_group
  ON public.coach_attempts("userId", "sessionGroupId", "attemptNumber");

-- 8. Daily Learning Progress & Streaks
CREATE TABLE IF NOT EXISTS public.learning_progress (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "activityDate" DATE NOT NULL,
  "tasksCompleted" INTEGER NOT NULL DEFAULT 0,
  "interviewsCount" INTEGER NOT NULL DEFAULT 0,
  "assessmentsCount" INTEGER NOT NULL DEFAULT 0,
  "coachSessionsCount" INTEGER NOT NULL DEFAULT 0,
  "practiceMinutes" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("userId", "activityDate")
);
CREATE INDEX IF NOT EXISTS idx_learning_progress_user_date
  ON public.learning_progress("userId", "activityDate" DESC);

-- 9. AI Project & Career Recommendations
CREATE TABLE IF NOT EXISTS public.career_recommendations (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  "jdId" TEXT REFERENCES public.job_descriptions(id) ON DELETE SET NULL,
  "recommendationType" TEXT NOT NULL DEFAULT 'project', -- 'project' | 'action'
  title TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'suggested', -- 'suggested' | 'in_progress' | 'added_to_profile' | 'dismissed'
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_career_recommendations_user_status
  ON public.career_recommendations("userId", status, "createdAt" DESC);

-- 10. Sarvam API Usage & Observability Logs (no secrets or raw audio stored)
CREATE TABLE IF NOT EXISTS public.sarvam_usage_logs (
  id TEXT PRIMARY KEY,
  "userId" TEXT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  product TEXT NOT NULL, -- 'chat' | 'stt' | 'tts' | 'translate' | 'prism' | 'dictate' | 'doc_ai'
  model TEXT,
  status TEXT NOT NULL DEFAULT 'ok', -- 'ok' | 'fallback' | 'error'
  "latencyMs" INTEGER,
  "inputChars" INTEGER,
  metadata JSONB,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sarvam_usage_logs_user_created
  ON public.sarvam_usage_logs("userId", "createdAt" DESC);

-- ============================================================================
-- Row Level Security (RLS)
-- Server routes use supabaseAdmin (service_role) with explicit auth() checks.
-- Direct anon/authenticated client access is strictly restricted to own rows.
-- ============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'language_preferences',
    'career_analyses',
    'skill_gap_reports',
    'learning_roadmaps',
    'learning_tasks',
    'skill_assessments',
    'assessment_attempts',
    'mock_interviews',
    'interview_questions',
    'interview_answers',
    'interview_reports',
    'coach_attempts',
    'learning_progress',
    'career_recommendations',
    'sarvam_usage_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Users manage own rows" ON public.%I;', tbl);
    EXECUTE format(
      'CREATE POLICY "Users manage own rows" ON public.%I FOR ALL TO authenticated USING ("userId" = (SELECT auth.uid())::text) WITH CHECK ("userId" = (SELECT auth.uid())::text);',
      tbl
    );
  END LOOP;
END $$;
