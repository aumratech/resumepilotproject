'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { sarvamChatJson, wrapUntrustedContent } from '@/lib/sarvam/client'
import { SARVAM_MODELS, getLanguageLabel, isValidLanguageCode } from '@/lib/sarvam/config'
import { formatProfileForPrompt, loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { createSessionToken } from '@/lib/assessment/security'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

const generatedAssessmentSchema = z.object({
  title: z.string(),
  description: z.string().default(''),
  sections: z
    .array(
      z.object({
        title: z.string(),
        durationMinutes: z.number().int().min(5).max(120).optional(),
        questions: z
          .array(
            z.object({
              format: z.enum([
                'single_choice',
                'multiple_choice',
                'numerical',
                'fill_blank',
                'descriptive',
                'coding',
                'sql',
                'case_study',
              ]),
              prompt: z.string(),
              difficulty: z.string().default('Intermediate'),
              marks: z.number().min(1).max(20).default(1),
              options: z.array(z.string()).default([]),
              correctAnswer: z.unknown(),
              sampleTestCases: z
                .array(
                  z.object({
                    input: z.string(),
                    expectedOutput: z.string(),
                    explanation: z.string().optional(),
                  })
                )
                .default([]),
              hiddenTestCases: z
                .array(
                  z.object({
                    input: z.string(),
                    expectedOutput: z.string(),
                  })
                )
                .default([]),
              rubricPoints: z.array(z.string()).default([]),
              explanation: z.string().default(''),
              topic: z.string().default('General'),
            })
          )
          .min(1),
      })
    )
    .min(1),
})

export async function createCustomAssessmentAction(params: {
  title?: string
  category: string
  difficulty: string
  totalQuestions: number
  durationMinutes: number
  passingPercentage: number
  negativeMarking: number
  includeCoding: boolean
  randomizeQuestions: boolean
  jdId?: string | null
  language?: string
  focusTopics?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`create-assess:${session.user.id}`, 8, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Retry in ${rl.retryAfterSeconds}s.`)
  }

  const ctx = await loadUserCopilotContext(session.user.id)
  const jdRecord = params.jdId
    ? ctx.savedJds.find((j) => j.id === params.jdId) ?? null
    : null
  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)
  const count = Math.max(3, Math.min(15, Math.round(params.totalQuestions)))
  const durationMinutes = Math.max(5, Math.min(180, Math.round(params.durationMinutes)))

  const generated = await sarvamChatJson({
    schema: generatedAssessmentSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.35,
    maxTokens: 4200,
    messages: [
      {
        role: 'system',
        content: `You are a professional recruitment assessment designer (HackerRank / HackerEarth style), powered by Sarvam AI.
Create a realistic "${params.category}" assessment with exactly ${count} total questions across 1 or 2 logical sections.
Difficulty: ${params.difficulty}. Language: ${langLabel} (${language}), keeping code/SQL/technical identifiers in English.
${params.includeCoding || params.category === 'Coding Assessment' ? 'Include at least 1 "coding" question with sampleTestCases (2) and hiddenTestCases (2).' : 'Prefer single_choice, multiple_choice, numerical, fill_blank, sql, or descriptive formats.'}
For "single_choice": options has 4 strings, correctAnswer is integer 0..3.
For "multiple_choice": options has 4 strings, correctAnswer is array of integers e.g. [0,2].
For "numerical": options is [], correctAnswer is a number.
For "fill_blank": options is [], correctAnswer is exact short string.
For "descriptive" / "sql" / "coding" / "case_study": provide rubricPoints and clear explanation.
Return strictly JSON:
{
  "title": string,
  "description": string,
  "sections": [{
    "title": string,
    "questions": [{
      "format": "single_choice"|"multiple_choice"|"numerical"|"fill_blank"|"descriptive"|"coding"|"sql"|"case_study",
      "prompt": string,
      "difficulty": string,
      "marks": number,
      "options": string[],
      "correctAnswer": any,
      "sampleTestCases": [{ "input": string, "expectedOutput": string, "explanation"?: string }],
      "hiddenTestCases": [{ "input": string, "expectedOutput": string }],
      "rubricPoints": string[],
      "explanation": string,
      "topic": string
    }]
  }]
}`,
      },
      {
        role: 'user',
        content: `Title hint: ${params.title || params.category}
Focus topics: ${params.focusTopics || 'Match candidate profile and target role'}
${formatProfileForPrompt(ctx.profile).slice(0, 1800)}
${jdRecord ? `\nTarget JD:\n${wrapUntrustedContent('job_description', jdRecord.rawText, 3500)}` : ''}`,
      },
    ],
  })

  const now = new Date().toISOString()
  const assessmentId = crypto.randomUUID()
  const flatQuestionIds: string[] = []

  const { error: aErr } = await supabaseAdmin.from('assessments').insert({
    id: assessmentId,
    userId: session.user.id,
    title: params.title?.trim() || generated.title,
    description: generated.description,
    category: params.category,
    difficulty: params.difficulty,
    durationMinutes,
    totalQuestions: count,
    passingPercentage: Math.max(10, Math.min(100, params.passingPercentage)),
    negativeMarking: Math.max(0, Math.min(5, params.negativeMarking)),
    randomizeQuestions: params.randomizeQuestions,
    randomizeOptions: true,
    maxViolations: 3,
    jdId: jdRecord?.id ?? null,
    language,
    status: 'available',
    isSystemTemplate: false,
    createdAt: now,
    updatedAt: now,
  })
  if (aErr) throw new Error(aErr.message)

  let globalOrder = 1
  for (let si = 0; si < generated.sections.length; si++) {
    const sec = generated.sections[si]
    const sectionId = crypto.randomUUID()
    await supabaseAdmin.from('assessment_sections').insert({
      id: sectionId,
      assessmentId,
      title: sec.title,
      orderIndex: si + 1,
      durationMinutes: sec.durationMinutes ?? null,
      createdAt: now,
    })

    const qRows = sec.questions.map((q) => {
      const qid = crypto.randomUUID()
      flatQuestionIds.push(qid)
      return {
        id: qid,
        assessmentId,
        sectionId,
        orderIndex: globalOrder++,
        format: q.format,
        prompt: q.prompt,
        difficulty: q.difficulty || params.difficulty,
        marks: q.marks || 1,
        options: q.options ?? [],
        correctAnswer: q.correctAnswer ?? null,
        sampleTestCases: q.sampleTestCases ?? [],
        hiddenTestCases: q.hiddenTestCases ?? [],
        rubricPoints: q.rubricPoints ?? [],
        explanation: q.explanation ?? '',
        topic: q.topic || params.category,
        createdAt: now,
      }
    })
    await supabaseAdmin.from('assessment_questions').insert(qRows)
  }

  // Randomize question order server-side if enabled
  const questionOrder = params.randomizeQuestions
    ? [...flatQuestionIds].sort(() => Math.random() - 0.5)
    : flatQuestionIds

  const attemptId = crypto.randomUUID()
  const sessionToken = createSessionToken(attemptId, session.user.id)

  await supabaseAdmin.from('proctored_attempts').insert({
    id: attemptId,
    assessmentId,
    userId: session.user.id,
    status: 'preflight',
    sessionToken,
    questionOrder,
    maxViolations: 3,
    createdAt: now,
    updatedAt: now,
  })

  revalidatePath('/assessments')
  return { assessmentId, attemptId, url: `/exam/assessment/${attemptId}` }
}

export async function launchAssessmentAttemptAction(assessmentId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  // Enforce single active attempt per candidate & assessment (supports recovery!)
  const { data: existingActive } = await supabaseAdmin
    .from('proctored_attempts')
    .select('id, status')
    .eq('userId', session.user.id)
    .eq('assessmentId', assessmentId)
    .in('status', ['preflight', 'in_progress', 'locked'])
    .maybeSingle()

  if (existingActive) {
    return {
      attemptId: existingActive.id,
      resumed: true,
      url: `/exam/assessment/${existingActive.id}`,
    }
  }

  const [{ data: assessment }, { data: questions }] = await Promise.all([
    supabaseAdmin
      .from('assessments')
      .select('id, maxViolations, randomizeQuestions')
      .eq('id', assessmentId)
      .single(),
    supabaseAdmin
      .from('assessment_questions')
      .select('id')
      .eq('assessmentId', assessmentId)
      .order('orderIndex', { ascending: true }),
  ])

  if (!assessment) throw new Error('Assessment not found.')
  const ids = (questions ?? []).map((q) => q.id as string)
  const questionOrder = assessment.randomizeQuestions
    ? [...ids].sort(() => Math.random() - 0.5)
    : ids

  const attemptId = crypto.randomUUID()
  const now = new Date().toISOString()
  await supabaseAdmin.from('proctored_attempts').insert({
    id: attemptId,
    assessmentId,
    userId: session.user.id,
    status: 'preflight',
    sessionToken: createSessionToken(attemptId, session.user.id),
    questionOrder,
    maxViolations: assessment.maxViolations ?? 3,
    createdAt: now,
    updatedAt: now,
  })

  revalidatePath('/assessments')
  return { attemptId, resumed: false, url: `/exam/assessment/${attemptId}` }
}

export async function getAssessmentsHubAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const [assessmentsRes, attemptsRes, reportsRes] = await Promise.all([
    supabaseAdmin
      .from('assessments')
      .select('*')
      .or(`userId.eq.${session.user.id},isSystemTemplate.eq.true`)
      .order('createdAt', { ascending: false }),
    supabaseAdmin
      .from('proctored_attempts')
      .select('*, assessments(title, category, difficulty, durationMinutes)')
      .eq('userId', session.user.id)
      .order('createdAt', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('assessment_reports')
      .select('*, assessments(title, category, difficulty)')
      .eq('userId', session.user.id)
      .order('createdAt', { ascending: false })
      .limit(30),
  ])

  return {
    assessments: assessmentsRes.data ?? [],
    attempts: attemptsRes.data ?? [],
    reports: reportsRes.data ?? [],
  }
}

export async function getUnifiedReportsDataAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const userId = session.user.id

  const [
    assessmentReportsRes,
    interviewRes,
    proctoringSessionsRes,
    proctoringEventsRes,
    progressRes,
  ] = await Promise.all([
    supabaseAdmin
      .from('assessment_reports')
      .select('*, assessments(title, category, difficulty, durationMinutes)')
      .eq('userId', userId)
      .order('createdAt', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('mock_interviews')
      .select('*, interview_reports(*), interview_questions(*), interview_answers(*)')
      .eq('userId', userId)
      .eq('status', 'completed')
      .order('completedAt', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('proctoring_sessions')
      .select('*')
      .eq('userId', userId)
      .order('startedAt', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('proctoring_events')
      .select('*')
      .eq('userId', userId)
      .order('occurredAt', { ascending: false })
      .limit(100),
    supabaseAdmin
      .from('learning_progress')
      .select('*')
      .eq('userId', userId)
      .order('activityDate', { ascending: true })
      .limit(30),
  ])

  const interviews = (interviewRes.data ?? []).map((inv) => {
    const report = Array.isArray(inv.interview_reports)
      ? inv.interview_reports[0] ?? null
      : inv.interview_reports ?? null
    const questions = Array.isArray(inv.interview_questions)
      ? [...inv.interview_questions].sort(
          (a: { orderIndex: number }, b: { orderIndex: number }) => a.orderIndex - b.orderIndex
        )
      : []
    const answers = Array.isArray(inv.interview_answers) ? inv.interview_answers : []
    return { ...inv, report, questions, answers }
  })

  return {
    assessmentReports: assessmentReportsRes.data ?? [],
    interviews,
    proctoringSessions: proctoringSessionsRes.data ?? [],
    proctoringEvents: proctoringEventsRes.data ?? [],
    progressRows: progressRes.data ?? [],
  }
}

export async function createProctoredInterviewSessionAction(params: {
  interviewType: string
  targetRole: string
  company?: string
  jdId?: string | null
  resumeId?: string | null
  language: string
  difficulty: string
  totalQuestions: number
  durationMinutes: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const now = new Date().toISOString()
  const interviewId = crypto.randomUUID()
  const sessionToken = createSessionToken(interviewId, session.user.id)

  await supabaseAdmin.from('mock_interviews').insert({
    id: interviewId,
    userId: session.user.id,
    jdId: params.jdId || null,
    resumeId: params.resumeId || null,
    interviewType: params.interviewType,
    targetRole: params.targetRole.trim() || 'Software Engineer',
    company: params.company?.trim() || null,
    language: params.language || 'en-IN',
    difficulty: params.difficulty || 'Intermediate',
    mode: 'voice',
    totalQuestions: Math.max(3, Math.min(10, params.totalQuestions)),
    durationMinutes: Math.max(5, Math.min(60, params.durationMinutes)),
    status: 'in_progress',
    currentStage: 'Introduction',
    sessionToken,
    consentAccepted: false,
    violationCount: 0,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  revalidatePath('/interviews')
  return { interviewId, url: `/exam/interview/${interviewId}` }
}
