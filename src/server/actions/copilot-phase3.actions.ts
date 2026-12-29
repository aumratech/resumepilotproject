'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { sarvamChatJson, wrapUntrustedContent } from '@/lib/sarvam/client'
import {
  SARVAM_MODELS,
  getLanguageLabel,
  isValidLanguageCode,
} from '@/lib/sarvam/config'
import { formatProfileForPrompt, loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { computeStreak, recordDailyProgress } from '@/lib/sarvam/progress'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

// ================= CAREER READINESS DASHBOARD (100% REAL DB DATA) =================

export async function getCareerDashboardDataAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const userId = session.user.id

  const [
    skillGapRes,
    roadmapsRes,
    tasksRes,
    interviewsRes,
    attemptsRes,
    progressRes,
    coachRes,
    resumesRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('skill_gap_reports')
      .select('*')
      .eq('userId', userId)
      .order('createdAt', { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from('learning_roadmaps')
      .select('id, title, completionPct, durationDays')
      .eq('userId', userId)
      .order('createdAt', { ascending: false }),
    supabaseAdmin
      .from('learning_tasks')
      .select('id, title, isCompleted, roadmapId')
      .eq('userId', userId),
    supabaseAdmin
      .from('mock_interviews')
      .select('id, targetRole, overallScore, completedAt, interview_reports(technicalScore, communicationScore, relevanceScore, completenessScore, problemSolvingScore, overallScore)')
      .eq('userId', userId)
      .eq('status', 'completed')
      .order('completedAt', { ascending: true }),
    supabaseAdmin
      .from('assessment_attempts')
      .select('id, percentage, weakTopics, createdAt')
      .eq('userId', userId)
      .order('createdAt', { ascending: false }),
    supabaseAdmin
      .from('learning_progress')
      .select('*')
      .eq('userId', userId)
      .order('activityDate', { ascending: false })
      .limit(60),
    supabaseAdmin
      .from('coach_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('userId', userId),
    supabaseAdmin
      .from('resume_versions')
      .select('id, atsScore')
      .eq('userId', userId),
  ])

  const latestGap = skillGapRes.data
  const roadmaps = roadmapsRes.data ?? []
  const tasks = tasksRes.data ?? []
  const interviews = interviewsRes.data ?? []
  const attempts = attemptsRes.data ?? []
  const progressRows = progressRes.data ?? []
  const resumes = resumesRes.data ?? []

  const strongCount = Array.isArray(latestGap?.strongSkills) ? latestGap.strongSkills.length : 0
  const missingCount = Array.isArray(latestGap?.missingSkills) ? latestGap.missingSkills.length : 0
  const resumeMatchScore =
    latestGap?.estimatedMatch ??
    (resumes.length > 0
      ? Math.round(
          resumes.reduce((s, r) => s + (r.atsScore ?? 0), 0) /
            Math.max(1, resumes.filter((r) => r.atsScore !== null).length || 1)
        )
      : 0)

  const totalTasks = tasks.length
  const completedTasks = tasks.filter((t) => t.isCompleted).length
  const learningProgress = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0

  const interviewsCompleted = interviews.length
  const avgInterviewScore =
    interviewsCompleted > 0
      ? Math.round(
          interviews.reduce((s, inv) => s + (inv.overallScore ?? 0), 0) / interviewsCompleted
        )
      : 0

  const assessmentsCompleted = attempts.length
  const avgAssessmentScore =
    assessmentsCompleted > 0
      ? Math.round(
          attempts.reduce((s, a) => s + (a.percentage ?? 0), 0) / assessmentsCompleted
        )
      : 0

  const streak = computeStreak(progressRows.map((p) => String(p.activityDate)))
  const totalPracticeMinutes = progressRows.reduce((s, p) => s + (p.practiceMinutes ?? 0), 0)

  // Real composite Job Readiness Score (0 if user has no activity/analysis yet)
  const parts: Array<{ val: number; weight: number }> = []
  if (resumeMatchScore > 0) parts.push({ val: resumeMatchScore, weight: 0.35 })
  if (totalTasks > 0) parts.push({ val: learningProgress, weight: 0.2 })
  if (interviewsCompleted > 0) parts.push({ val: avgInterviewScore, weight: 0.25 })
  if (assessmentsCompleted > 0) parts.push({ val: avgAssessmentScore, weight: 0.2 })
  const wSum = parts.reduce((s, p) => s + p.weight, 0)
  const jobReadinessScore =
    wSum > 0 ? Math.round(parts.reduce((s, p) => s + p.val * (p.weight / wSum), 0)) : 0

  // Radar data from latest interview report or skill gap counts
  const latestInv = interviews[interviews.length - 1]
  const latestReport = latestInv
    ? Array.isArray(latestInv.interview_reports)
      ? latestInv.interview_reports[0]
      : latestInv.interview_reports
    : null

  const radarData = latestReport
    ? [
        { metric: 'Technical', score: latestReport.technicalScore ?? 0 },
        { metric: 'Relevance', score: latestReport.relevanceScore ?? 0 },
        { metric: 'Comm.', score: latestReport.communicationScore ?? 0 },
        { metric: 'Complete', score: latestReport.completenessScore ?? 0 },
        { metric: 'Problem Solv.', score: latestReport.problemSolvingScore ?? 0 },
      ]
    : [
        { metric: 'Match', score: resumeMatchScore },
        { metric: 'Roadmap', score: learningProgress },
        { metric: 'Assessments', score: avgAssessmentScore },
        { metric: 'Interviews', score: avgInterviewScore },
        { metric: 'Readiness', score: jobReadinessScore },
      ]

  const interviewTrend = interviews.map((inv, idx) => ({
    label: `#${idx + 1}`,
    score: inv.overallScore ?? 0,
  }))

  // Weekly activity (last 28 days)
  const activityMap = new Map<string, number>()
  for (const row of progressRows) {
    const score =
      (row.tasksCompleted ?? 0) +
      (row.interviewsCount ?? 0) * 2 +
      (row.assessmentsCount ?? 0) * 2 +
      (row.coachSessionsCount ?? 0)
    activityMap.set(String(row.activityDate).slice(0, 10), score)
  }
  const heatmapDays = Array.from({ length: 28 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (27 - i))
    const key = d.toISOString().slice(0, 10)
    return { date: key, count: activityMap.get(key) ?? 0 }
  })

  // Dynamic "Recommended for You Today" grounded strictly in real gaps & pending work
  const recommendations: Array<{ title: string; subtitle: string; href: string }> = []
  if (!latestGap) {
    recommendations.push({
      title: 'Run your first Skill Gap Analysis',
      subtitle: 'Compare your PadiCV profile against a target JD.',
      href: '/copilot/skill-gap',
    })
  } else if (missingCount > 0) {
    const firstMissing = (latestGap.missingSkills as Array<{ skill?: string }>)[0]?.skill
    if (firstMissing) {
      recommendations.push({
        title: `Take a quick assessment on ${firstMissing}`,
        subtitle: 'Verify your current baseline and identify weak spots.',
        href: `/copilot/assessments?skill=${encodeURIComponent(firstMissing)}`,
      })
    }
  }
  const pendingTask = tasks.find((t) => !t.isCompleted)
  if (pendingTask) {
    recommendations.push({
      title: `Continue: ${pendingTask.title}`,
      subtitle: 'Keep your learning streak moving today.',
      href: '/copilot/roadmap',
    })
  } else if (roadmaps.length === 0) {
    recommendations.push({
      title: 'Generate a personalised Learning Roadmap',
      subtitle: 'Turn your skill gaps into a daily plan in your preferred language.',
      href: '/copilot/roadmap',
    })
  }
  if (interviewsCompleted === 0) {
    recommendations.push({
      title: 'Complete your first AI Mock Interview',
      subtitle: 'Practice voice answers in Telugu, Hindi, or English.',
      href: '/copilot/mock-interview',
    })
  }
  if ((coachRes.count ?? 0) === 0) {
    recommendations.push({
      title: 'Try the Native-to-English Coach',
      subtitle: 'Speak in your native language and get a polished interview answer.',
      href: '/copilot/coach',
    })
  }

  return {
    metrics: {
      resumeMatchScore,
      jobReadinessScore,
      skillsMatched: strongCount,
      skillsToLearn: missingCount,
      learningProgress,
      interviewsCompleted,
      avgInterviewScore,
      assessmentsCompleted,
      learningStreak: streak,
      totalPracticeMinutes,
    },
    charts: {
      radarData,
      interviewTrend,
      roadmapDonut: [
        { name: 'Completed', value: completedTasks },
        { name: 'Pending', value: Math.max(0, totalTasks - completedTasks) },
      ],
      heatmapDays,
      readinessBreakdown: [
        { name: 'Match Score', value: resumeMatchScore },
        { name: 'Learning', value: learningProgress },
        { name: 'Interviews', value: avgInterviewScore },
        { name: 'Assessments', value: avgAssessmentScore },
      ],
    },
    recommendations: recommendations.slice(0, 5),
    hasAnyData:
      Boolean(latestGap) ||
      roadmaps.length > 0 ||
      interviewsCompleted > 0 ||
      assessmentsCompleted > 0 ||
      (coachRes.count ?? 0) > 0,
  }
}

// ================= AI SKILL ASSESSMENT ENGINE =================

const assessmentSchema = z.object({
  title: z.string(),
  questions: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum(['mcq', 'short_answer', 'scenario', 'sql', 'coding_concept']),
        prompt: z.string(),
        options: z.array(z.string()).default([]),
        correctIndex: z.number().int().min(0).nullable().default(null),
        rubricKeyPoints: z.array(z.string()).default([]),
        explanation: z.string().default(''),
        topic: z.string().default('Core'),
      })
    )
    .min(1),
})

export async function generateSkillAssessmentAction(params: {
  targetSkill: string
  assessmentType: string
  difficulty: string
  questionCount: number
  language?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`assess:${session.user.id}`, 12, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const skill = params.targetSkill.trim()
  if (!skill) throw new Error('Please specify a skill to test.')

  const count = Math.max(3, Math.min(10, Math.round(params.questionCount)))
  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)

  const generated = await sarvamChatJson({
    schema: assessmentSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.35,
    maxTokens: 3200,
    messages: [
      {
        role: 'system',
        content: `You are a technical skill assessment designer powered by Sarvam AI.
Generate ${count} practical "${params.difficulty}" questions for "${skill}" (focus type: "${params.assessmentType}").
Write prompts and explanations in ${langLabel} (${language}), keeping code/SQL/technical identifiers in English.
For "mcq" questions, provide exactly 4 options and correctIndex (0-3).
For open-ended types ("short_answer", "scenario", "sql", "coding_concept"), set options to [] and correctIndex to null, and list concise rubricKeyPoints.
Do not require executing user code.
Return strictly JSON:
{
  "title": string,
  "questions": [
    {
      "id": "q1",
      "type": "mcq" | "short_answer" | "scenario" | "sql" | "coding_concept",
      "prompt": string,
      "options": string[],
      "correctIndex": number | null,
      "rubricKeyPoints": string[],
      "explanation": string,
      "topic": string
    }
  ]
}`,
      },
      { role: 'user', content: `Create the ${skill} assessment now.` },
    ],
  })

  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  await supabaseAdmin.from('skill_assessments').insert({
    id,
    userId: session.user.id,
    title: generated.title,
    targetSkill: skill,
    assessmentType: params.assessmentType,
    difficulty: params.difficulty,
    language,
    questions: generated.questions,
    createdAt: now,
  })

  return {
    id,
    title: generated.title,
    targetSkill: skill,
    difficulty: params.difficulty,
    questions: generated.questions,
  }
}

const openEvalSchema = z.object({
  results: z.array(
    z.object({
      id: z.string(),
      score: z.number().min(0).max(100),
      feedback: z.string(),
      isCorrect: z.boolean(),
    })
  ),
})

export async function submitSkillAssessmentAction(params: {
  assessmentId: string
  answers: Record<string, string | number>
  durationSeconds: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: assessment } = await supabaseAdmin
    .from('skill_assessments')
    .select('*')
    .eq('id', params.assessmentId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!assessment) throw new Error('Assessment not found.')

  const questions = (assessment.questions as Array<{
    id: string
    type: string
    prompt: string
    options: string[]
    correctIndex: number | null
    rubricKeyPoints: string[]
    explanation: string
    topic: string
  }>) ?? []

  // Deterministic checking for MCQs; Sarvam rubric grading for open-ended (NO code execution!)
  const evaluations: Array<{
    id: string
    prompt: string
    type: string
    topic: string
    userAnswer: string
    isCorrect: boolean
    score: number
    feedback: string
    correctAnswer?: string
    explanation: string
  }> = []

  const openQuestions: Array<{ id: string; prompt: string; rubric: string[]; answer: string }> = []

  for (const q of questions) {
    const rawAns = params.answers[q.id]
    if (q.type === 'mcq' && q.correctIndex !== null) {
      const picked = Number(rawAns)
      const isCorrect = picked === q.correctIndex
      evaluations.push({
        id: q.id,
        prompt: q.prompt,
        type: q.type,
        topic: q.topic,
        userAnswer: q.options[picked] ?? 'No answer',
        isCorrect,
        score: isCorrect ? 100 : 0,
        feedback: isCorrect ? 'Correct answer!' : `Correct answer: ${q.options[q.correctIndex] ?? ''}`,
        correctAnswer: q.options[q.correctIndex],
        explanation: q.explanation,
      })
    } else {
      openQuestions.push({
        id: q.id,
        prompt: q.prompt,
        rubric: q.rubricKeyPoints,
        answer: String(rawAns ?? '').trim(),
      })
    }
  }

  if (openQuestions.length > 0) {
    try {
      const graded = await sarvamChatJson({
        schema: openEvalSchema,
        model: SARVAM_MODELS.CHAT_CONVERSATION,
        userId: session.user.id,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'Grade these conceptual/SQL/scenario answers strictly against the rubric points. Never execute code. Return JSON: { "results": [{ "id": string, "score": 0-100, "feedback": string, "isCorrect": boolean }] }',
          },
          {
            role: 'user',
            content: wrapUntrustedContent('answers', JSON.stringify(openQuestions), 8000),
          },
        ],
      })

      for (const oq of openQuestions) {
        const g = graded.results.find((r) => r.id === oq.id)
        const qDef = questions.find((q) => q.id === oq.id)!
        evaluations.push({
          id: oq.id,
          prompt: oq.prompt,
          type: qDef.type,
          topic: qDef.topic,
          userAnswer: oq.answer || 'No answer',
          isCorrect: g ? g.isCorrect : false,
          score: g ? Math.round(g.score) : 0,
          feedback: g?.feedback ?? 'Answer could not be automatically evaluated.',
          explanation: qDef.explanation,
        })
      }
    } catch {
      for (const oq of openQuestions) {
        const qDef = questions.find((q) => q.id === oq.id)!
        evaluations.push({
          id: oq.id,
          prompt: oq.prompt,
          type: qDef.type,
          topic: qDef.topic,
          userAnswer: oq.answer || 'No answer',
          isCorrect: oq.answer.length >= 20,
          score: oq.answer.length >= 20 ? 50 : 0,
          feedback: 'Saved your response. Review the explanation below to self-check key concepts.',
          explanation: qDef.explanation,
        })
      }
    }
  }

  const totalScore = evaluations.reduce((s, e) => s + e.score, 0)
  const percentage =
    evaluations.length > 0 ? Math.round(totalScore / evaluations.length) : 0
  const weakTopics = Array.from(
    new Set(evaluations.filter((e) => e.score < 60).map((e) => e.topic))
  )
  const nextSteps =
    weakTopics.length > 0
      ? weakTopics.map((t) => `Add focused practice on "${t}" to your learning roadmap.`)
      : ['Strong score! Try the next difficulty tier or practice in a live Mock Interview.']

  const attemptId = crypto.randomUUID()
  const now = new Date().toISOString()

  await supabaseAdmin.from('assessment_attempts').insert({
    id: attemptId,
    assessmentId: assessment.id,
    userId: session.user.id,
    answers: params.answers,
    score: Math.round(totalScore),
    maxScore: evaluations.length * 100,
    percentage,
    evaluations,
    weakTopics,
    nextSteps,
    durationSeconds: Math.max(0, Math.round(params.durationSeconds)),
    createdAt: now,
  })

  await recordDailyProgress(session.user.id, {
    assessmentsCount: 1,
    practiceMinutes: Math.max(1, Math.round(params.durationSeconds / 60)),
  })

  revalidatePath('/copilot/assessments')
  revalidatePath('/copilot')

  return {
    id: attemptId,
    percentage,
    evaluations,
    weakTopics,
    nextSteps,
    targetSkill: assessment.targetSkill,
  }
}

export async function getAssessmentsHistoryAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data } = await supabaseAdmin
    .from('assessment_attempts')
    .select('*, skill_assessments(title, targetSkill, difficulty)')
    .eq('userId', session.user.id)
    .order('createdAt', { ascending: false })
    .limit(15)

  return data ?? []
}

// ================= AI PROJECT RECOMMENDATION ENGINE =================

const projectRecSchema = z.object({
  projects: z
    .array(
      z.object({
        title: z.string(),
        problemStatement: z.string(),
        techStack: z.array(z.string()).default([]),
        skillsGained: z.array(z.string()).default([]),
        difficulty: z.string().default('Intermediate'),
        estimatedDuration: z.string().default('1-2 weeks'),
        implementationSteps: z.array(z.string()).default([]),
        deliverables: z.array(z.string()).default([]),
        datasetSearchTerms: z.array(z.string()).default([]),
        interviewQuestions: z.array(z.string()).default([]),
      })
    )
    .min(1),
})

export async function generateProjectRecommendationsAction(params: {
  jdId?: string | null
  missingSkills: string[]
  language?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`proj-rec:${session.user.id}`, 8, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const ctx = await loadUserCopilotContext(session.user.id)
  const jdRecord = params.jdId
    ? ctx.savedJds.find((j) => j.id === params.jdId) ?? null
    : null
  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)

  const generated = await sarvamChatJson({
    schema: projectRecSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.4,
    maxTokens: 2800,
    messages: [
      {
        role: 'system',
        content: `You are a portfolio project mentor powered by Sarvam AI.
Recommend 3 practical, buildable portfolio projects that close the candidate's real skill gaps.
Write descriptions in ${langLabel} (${language}), keeping technical terms in English.
NEVER fabricate external URLs or dataset links — provide plain search terms instead.
Return strictly JSON:
{
  "projects": [{
    "title": string,
    "problemStatement": string,
    "techStack": string[],
    "skillsGained": string[],
    "difficulty": "Beginner" | "Intermediate" | "Advanced",
    "estimatedDuration": string,
    "implementationSteps": string[],
    "deliverables": string[],
    "datasetSearchTerms": string[],
    "interviewQuestions": string[]
  }]
}`,
      },
      {
        role: 'user',
        content: `${formatProfileForPrompt(ctx.profile)}
Target skills to practice: ${params.missingSkills.join(', ') || 'Full-stack & Data projects'}
${jdRecord ? `Target JD:\n${wrapUntrustedContent('job_description', jdRecord.rawText, 3500)}` : ''}`,
      },
    ],
  })

  const now = new Date().toISOString()
  const rows = generated.projects.map((p) => ({
    id: crypto.randomUUID(),
    userId: session.user.id,
    jdId: jdRecord?.id ?? null,
    recommendationType: 'project',
    title: p.title,
    payload: p,
    status: 'suggested',
    createdAt: now,
    updatedAt: now,
  }))

  await supabaseAdmin.from('career_recommendations').insert(rows)
  revalidatePath('/copilot/progress')
  return rows
}

export async function getProjectRecommendationsAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data } = await supabaseAdmin
    .from('career_recommendations')
    .select('*')
    .eq('userId', session.user.id)
    .eq('recommendationType', 'project')
    .order('createdAt', { ascending: false })
    .limit(12)

  return data ?? []
}

/**
 * Only adds a recommended project to the user's real PadiCV profile after explicit user confirmation.
 */
export async function confirmAddProjectToProfileAction(recommendationId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: rec } = await supabaseAdmin
    .from('career_recommendations')
    .select('*')
    .eq('id', recommendationId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!rec) throw new Error('Recommendation not found.')

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!profile) throw new Error('Please create your profile first.')

  const p = rec.payload as {
    title?: string
    problemStatement?: string
    techStack?: string[]
  }
  const now = new Date().toISOString()

  await supabaseAdmin.from('projects').insert({
    id: crypto.randomUUID(),
    profileId: profile.id,
    name: p.title || rec.title,
    description: p.problemStatement || '',
    problemSolved: p.problemStatement || '',
    techStack: Array.isArray(p.techStack) ? p.techStack : [],
    projectType: 'PERSONAL',
    updatedAt: now,
  })

  await supabaseAdmin
    .from('career_recommendations')
    .update({ status: 'added_to_profile', updatedAt: now })
    .eq('id', rec.id)
    .eq('userId', session.user.id)

  revalidatePath('/profile')
  revalidatePath('/copilot/progress')
  return { success: true }
}
