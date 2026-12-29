'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import {
  sarvamChatJson,
  sarvamDecision,
  wrapUntrustedContent,
} from '@/lib/sarvam/client'
import {
  SARVAM_MODELS,
  getLanguageLabel,
  isValidLanguageCode,
} from '@/lib/sarvam/config'
import { formatProfileForPrompt, loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { recordDailyProgress } from '@/lib/sarvam/progress'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

const questionSchema = z.object({
  question: z.string().min(5),
  category: z.string().default('Technical'),
  difficulty: z.string().default('intermediate'),
  isFollowUp: z.boolean().default(false),
})

const evalSchema = z.object({
  technicalScore: z.number().min(0).max(100),
  communicationScore: z.number().min(0).max(100),
  relevanceScore: z.number().min(0).max(100),
  completenessScore: z.number().min(0).max(100),
  problemSolvingScore: z.number().min(0).max(100),
  strengths: z.array(z.string()).default([]),
  weaknesses: z.array(z.string()).default([]),
  missingConcepts: z.array(z.string()).default([]),
  improvedAnswer: z.string().default(''),
  explanation: z.string().default(''),
  nextQuestion: questionSchema.nullable().default(null),
})

export async function startMockInterviewAction(params: {
  interviewType: string
  targetRole: string
  company?: string
  jdId?: string | null
  resumeId?: string | null
  language: string
  difficulty: string
  mode: 'voice' | 'text'
  totalQuestions: number
  durationMinutes: number
  focusSkill?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`interview:${session.user.id}`, 12, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const ctx = await loadUserCopilotContext(session.user.id)
  const jdRecord = params.jdId
    ? ctx.savedJds.find((j) => j.id === params.jdId) ?? null
    : null
  const language = isValidLanguageCode(params.language) ? params.language : 'en-IN'
  const langLabel = getLanguageLabel(language)
  const totalQuestions = Math.max(2, Math.min(12, Math.round(params.totalQuestions)))
  const targetRole = params.targetRole.trim() || jdRecord?.title || 'Software Engineer'

  const firstQ = await sarvamChatJson({
    schema: questionSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.4,
    messages: [
      {
        role: 'system',
        content: `You are a fair, professional AI interviewer powered by Sarvam AI.
Conduct a "${params.interviewType}" interview for "${targetRole}"${params.company ? ` at ${params.company}` : ''}.
Difficulty: ${params.difficulty}. Language: ${langLabel} (${language}). Keep technical terms in English.
Ask ONE clear, focused opening question grounded in the candidate's real profile${params.focusSkill ? ` focusing on ${params.focusSkill}` : ''}.
Never judge confidence, accent, or personality.
Return strictly JSON: { "question": string, "category": string, "difficulty": string, "isFollowUp": false }`,
      },
      {
        role: 'user',
        content: `${formatProfileForPrompt(ctx.profile)}
${jdRecord ? `\nTarget JD:\n${wrapUntrustedContent('job_description', jdRecord.rawText, 4500)}` : ''}`,
      },
    ],
  })

  const now = new Date().toISOString()
  const interviewId = crypto.randomUUID()
  const questionId = crypto.randomUUID()

  await supabaseAdmin.from('mock_interviews').insert({
    id: interviewId,
    userId: session.user.id,
    jdId: jdRecord?.id ?? null,
    resumeId: params.resumeId || null,
    interviewType: params.interviewType,
    targetRole,
    company: params.company?.trim() || jdRecord?.company || null,
    language,
    difficulty: params.difficulty,
    mode: params.mode,
    totalQuestions,
    durationMinutes: Math.max(5, Math.min(90, params.durationMinutes)),
    status: 'in_progress',
    elapsedSeconds: 0,
    startedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  await supabaseAdmin.from('interview_questions').insert({
    id: questionId,
    interviewId,
    userId: session.user.id,
    orderIndex: 1,
    question: firstQ.question,
    category: firstQ.category,
    difficulty: firstQ.difficulty || params.difficulty,
    isFollowUp: false,
    skipped: false,
    createdAt: now,
  })

  return {
    interviewId,
    currentQuestion: {
      id: questionId,
      orderIndex: 1,
      question: firstQ.question,
      category: firstQ.category,
      difficulty: firstQ.difficulty || params.difficulty,
      isFollowUp: false,
    },
    totalQuestions,
    language,
  }
}

export async function submitInterviewAnswerAction(params: {
  interviewId: string
  questionId: string
  answerText: string
  originalText?: string
  inputMode: 'voice' | 'text'
  elapsedSeconds: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: interview } = await supabaseAdmin
    .from('mock_interviews')
    .select('*')
    .eq('id', params.interviewId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!interview) throw new Error('Interview session not found.')

  const [{ data: questions }, { data: prevAnswers }, ctx] = await Promise.all([
    supabaseAdmin
      .from('interview_questions')
      .select('*')
      .eq('interviewId', interview.id)
      .order('orderIndex', { ascending: true }),
    supabaseAdmin
      .from('interview_answers')
      .select('questionId, originalText, editedTranscript, overallScore')
      .eq('interviewId', interview.id),
    loadUserCopilotContext(session.user.id),
  ])

  const currentQ = (questions ?? []).find((q) => q.id === params.questionId)
  if (!currentQ) throw new Error('Question not found.')

  const answerText = params.answerText.trim()
  if (!answerText) throw new Error('Please enter or record an answer.')

  const askNext = (questions?.length ?? 0) < interview.totalQuestions
  const langLabel = getLanguageLabel(interview.language)
  const askedList = (questions ?? []).map((q, i) => `Q${i + 1}: ${q.question}`).join('\n')
  const historySummary = (prevAnswers ?? [])
    .map((a) => `Prev Answer (score ${a.overallScore ?? '-'}): ${(a.editedTranscript || a.originalText).slice(0, 180)}`)
    .join('\n')

  // Optional Sarvam Prism structured decision check (graceful null fallback if unavailable)
  const prismSignal = await sarvamDecision({
    state: `Question: ${currentQ.question}\nCandidate Answer: ${answerText.slice(0, 2000)}`,
    questions: {
      answersQuestion: {
        type: 'noul',
        instructions: 'Does the candidate answer directly address the interview question?',
      },
      depth: {
        type: 'choice',
        instructions: 'Rate the technical depth of the answer.',
        options: ['basic', 'moderate', 'strong'],
      },
    },
    userId: session.user.id,
  })

  const evaluation = await sarvamChatJson({
    schema: evalSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.25,
    maxTokens: 2000,
    messages: [
      {
        role: 'system',
        content: `You are a fair technical & career interview evaluator powered by Sarvam AI.
Evaluate TECHNICAL KNOWLEDGE separately from ENGLISH COMMUNICATION so language fluency or native-language phrasing NEVER lowers technical scores.
Never infer confidence, personality, or emotion from writing style or language.
Never invent candidate achievements in improvedAnswer — preserve their real meaning only.
Respond in ${langLabel} (${interview.language}) while keeping technical terms in English.
${askNext ? 'Generate ONE relevant follow-up or next question NOT repeating any previously asked question.' : 'Set nextQuestion to null because this is the final question.'}
Return strictly JSON:
{
  "technicalScore": 0-100,
  "communicationScore": 0-100,
  "relevanceScore": 0-100,
  "completenessScore": 0-100,
  "problemSolvingScore": 0-100,
  "strengths": string[],
  "weaknesses": string[],
  "missingConcepts": string[],
  "improvedAnswer": string,
  "explanation": string,
  "nextQuestion": ${askNext ? '{ "question": string, "category": string, "difficulty": string, "isFollowUp": boolean }' : 'null'}
}`,
      },
      {
        role: 'user',
        content: `Role: ${interview.targetRole} | Type: ${interview.interviewType} | Difficulty: ${interview.difficulty}
Previously asked questions (DO NOT REPEAT):
${askedList}
${historySummary ? `\nPrevious answers:\n${historySummary}` : ''}
${prismSignal ? `\nPrism decision signal: ${JSON.stringify(prismSignal)}` : ''}
Current Question: ${currentQ.question}
Candidate Answer:
${wrapUntrustedContent('candidate_answer', answerText, 4000)}
${formatProfileForPrompt(ctx.profile).slice(0, 1800)}`,
      },
    ],
  })

  const overall = Math.round(
    evaluation.technicalScore * 0.3 +
      evaluation.relevanceScore * 0.2 +
      evaluation.communicationScore * 0.2 +
      evaluation.completenessScore * 0.15 +
      evaluation.problemSolvingScore * 0.15
  )

  const now = new Date().toISOString()
  await supabaseAdmin.from('interview_answers').insert({
    id: crypto.randomUUID(),
    interviewId: interview.id,
    questionId: currentQ.id,
    userId: session.user.id,
    originalText: params.originalText || answerText,
    editedTranscript: answerText,
    language: interview.language,
    inputMode: params.inputMode,
    technicalScore: Math.round(evaluation.technicalScore),
    communicationScore: Math.round(evaluation.communicationScore),
    relevanceScore: Math.round(evaluation.relevanceScore),
    completenessScore: Math.round(evaluation.completenessScore),
    problemSolvingScore: Math.round(evaluation.problemSolvingScore),
    overallScore: overall,
    evaluation: {
      strengths: evaluation.strengths,
      weaknesses: evaluation.weaknesses,
      missingConcepts: evaluation.missingConcepts,
      explanation: evaluation.explanation,
      prismUsed: Boolean(prismSignal),
    },
    improvedAnswer: evaluation.improvedAnswer,
    createdAt: now,
  })

  await supabaseAdmin
    .from('mock_interviews')
    .update({ elapsedSeconds: Math.max(0, Math.round(params.elapsedSeconds)), updatedAt: now })
    .eq('id', interview.id)

  let nextQuestion: {
    id: string
    orderIndex: number
    question: string
    category: string
    difficulty: string
    isFollowUp: boolean
  } | null = null

  if (askNext && evaluation.nextQuestion) {
    const nextIdx = (questions?.length ?? 0) + 1
    const nextId = crypto.randomUUID()
    await supabaseAdmin.from('interview_questions').insert({
      id: nextId,
      interviewId: interview.id,
      userId: session.user.id,
      orderIndex: nextIdx,
      question: evaluation.nextQuestion.question,
      category: evaluation.nextQuestion.category,
      difficulty: evaluation.nextQuestion.difficulty || interview.difficulty,
      isFollowUp: evaluation.nextQuestion.isFollowUp,
      skipped: false,
      createdAt: now,
    })
    nextQuestion = {
      id: nextId,
      orderIndex: nextIdx,
      question: evaluation.nextQuestion.question,
      category: evaluation.nextQuestion.category,
      difficulty: evaluation.nextQuestion.difficulty || interview.difficulty,
      isFollowUp: evaluation.nextQuestion.isFollowUp,
    }
  }

  return {
    evaluation: { ...evaluation, overallScore: overall },
    nextQuestion,
    isFinalQuestion: !askNext,
  }
}

export async function skipInterviewQuestionAction(params: {
  interviewId: string
  questionId: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: interview } = await supabaseAdmin
    .from('mock_interviews')
    .select('*')
    .eq('id', params.interviewId)
    .eq('userId', session.user.id)
    .maybeSingle()
  if (!interview) throw new Error('Interview not found.')

  await supabaseAdmin
    .from('interview_questions')
    .update({ skipped: true })
    .eq('id', params.questionId)
    .eq('userId', session.user.id)

  const { data: questions } = await supabaseAdmin
    .from('interview_questions')
    .select('*')
    .eq('interviewId', interview.id)
    .order('orderIndex', { ascending: true })

  if ((questions?.length ?? 0) >= interview.totalQuestions) {
    return { nextQuestion: null, isFinalQuestion: true }
  }

  const nextQ = await sarvamChatJson({
    schema: questionSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.5,
    messages: [
      {
        role: 'system',
        content: `Ask a fresh ${interview.difficulty} ${interview.interviewType} interview question for "${interview.targetRole}" in ${getLanguageLabel(interview.language)}. Do NOT repeat previous questions. Return strictly JSON: { "question": string, "category": string, "difficulty": string, "isFollowUp": false }`,
      },
      {
        role: 'user',
        content: `Previously asked:\n${(questions ?? []).map((q) => `- ${q.question}`).join('\n')}`,
      },
    ],
  })

  const nextIdx = (questions?.length ?? 0) + 1
  const nextId = crypto.randomUUID()
  await supabaseAdmin.from('interview_questions').insert({
    id: nextId,
    interviewId: interview.id,
    userId: session.user.id,
    orderIndex: nextIdx,
    question: nextQ.question,
    category: nextQ.category,
    difficulty: nextQ.difficulty || interview.difficulty,
    isFollowUp: false,
    skipped: false,
    createdAt: new Date().toISOString(),
  })

  return {
    nextQuestion: {
      id: nextId,
      orderIndex: nextIdx,
      question: nextQ.question,
      category: nextQ.category,
      difficulty: nextQ.difficulty || interview.difficulty,
      isFollowUp: false,
    },
    isFinalQuestion: false,
  }
}

export async function finishMockInterviewAction(params: {
  interviewId: string
  elapsedSeconds: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: interview } = await supabaseAdmin
    .from('mock_interviews')
    .select('*')
    .eq('id', params.interviewId)
    .eq('userId', session.user.id)
    .maybeSingle()
  if (!interview) throw new Error('Interview not found.')

  const { data: answers } = await supabaseAdmin
    .from('interview_answers')
    .select('*')
    .eq('interviewId', interview.id)

  const avg = (key: keyof NonNullable<typeof answers>[number]) => {
    const vals = (answers ?? [])
      .map((a) => Number(a[key]))
      .filter((n) => Number.isFinite(n))
    return vals.length > 0 ? Math.round(vals.reduce((s, n) => s + n, 0) / vals.length) : 0
  }

  const technicalScore = avg('technicalScore')
  const relevanceScore = avg('relevanceScore')
  const communicationScore = avg('communicationScore')
  const completenessScore = avg('completenessScore')
  const problemSolvingScore = avg('problemSolvingScore')
  const overallScore = avg('overallScore')

  const strengths = Array.from(
    new Set(
      (answers ?? []).flatMap((a) => ((a.evaluation as { strengths?: string[] } | null)?.strengths ?? []))
    )
  ).slice(0, 6)
  const weaknesses = Array.from(
    new Set(
      (answers ?? []).flatMap((a) => ((a.evaluation as { weaknesses?: string[] } | null)?.weaknesses ?? []))
    )
  ).slice(0, 6)
  const missingConcepts = Array.from(
    new Set(
      (answers ?? []).flatMap(
        (a) => ((a.evaluation as { missingConcepts?: string[] } | null)?.missingConcepts ?? [])
      )
    )
  ).slice(0, 8)

  const recommendedImprovements = weaknesses.length > 0
    ? weaknesses.map((w) => `Practice explaining concisely to address: ${w}`)
    : ['Continue practicing harder follow-up scenarios to build consistency.']

  const summary = `Completed ${answers?.length ?? 0} answered question(s) for ${interview.targetRole}. Technical score (${technicalScore}/100) and communication clarity (${communicationScore}/100) were evaluated independently.`

  const now = new Date().toISOString()
  const reportId = crypto.randomUUID()

  await supabaseAdmin
    .from('mock_interviews')
    .update({
      status: 'completed',
      elapsedSeconds: Math.max(0, Math.round(params.elapsedSeconds)),
      overallScore,
      completedAt: now,
      updatedAt: now,
    })
    .eq('id', interview.id)

  await supabaseAdmin.from('interview_reports').upsert(
    {
      id: reportId,
      interviewId: interview.id,
      userId: session.user.id,
      overallScore,
      technicalScore,
      relevanceScore,
      communicationScore,
      completenessScore,
      problemSolvingScore,
      strengths,
      weaknesses,
      missingConcepts,
      recommendedImprovements,
      summary,
      createdAt: now,
    },
    { onConflict: 'interviewId' }
  )

  await recordDailyProgress(session.user.id, {
    interviewsCount: 1,
    practiceMinutes: Math.max(1, Math.round(params.elapsedSeconds / 60)),
  })

  revalidatePath('/copilot/interview-reports')
  revalidatePath('/copilot')

  return { reportId, interviewId: interview.id, overallScore }
}

export async function getInterviewReportsAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: interviews } = await supabaseAdmin
    .from('mock_interviews')
    .select('*, interview_reports(*), interview_questions(*), interview_answers(*)')
    .eq('userId', session.user.id)
    .eq('status', 'completed')
    .order('completedAt', { ascending: false })
    .limit(20)

  return (interviews ?? []).map((inv) => {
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
}

export async function deleteInterviewAction(interviewId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  await supabaseAdmin
    .from('mock_interviews')
    .delete()
    .eq('id', interviewId)
    .eq('userId', session.user.id)

  revalidatePath('/copilot/interview-reports')
  revalidatePath('/copilot')
}

// ================= NATIVE LANGUAGE -> PROFESSIONAL ENGLISH COACH =================

const coachOutputSchema = z.object({
  englishTranslation: z.string(),
  correctedEnglish: z.string(),
  professionalAnswer: z.string(),
  technicalVocabulary: z
    .array(z.object({ term: z.string(), usage: z.string() }))
    .default([]),
  missingDetails: z.array(z.string()).default([]),
  followUpQuestion: z.string(),
  technicalScore: z.number().min(0).max(100),
  communicationScore: z.number().min(0).max(100),
  feedback: z.string(),
})

export async function analyzeNativeToEnglishAction(params: {
  question: string
  nativeLanguage: string
  originalTranscript: string
  sessionGroupId?: string
  attemptNumber?: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`coach:${session.user.id}`, 20, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const original = params.originalTranscript.trim()
  if (original.length < 5) {
    throw new Error('Please speak or type a fuller response.')
  }

  const nativeLang = isValidLanguageCode(params.nativeLanguage)
    ? params.nativeLanguage
    : 'te-IN'
  const langLabel = getLanguageLabel(nativeLang)

  const result = await sarvamChatJson({
    schema: coachOutputSchema,
    model: SARVAM_MODELS.CHAT_CONVERSATION,
    userId: session.user.id,
    temperature: 0.2,
    maxTokens: 1600,
    messages: [
      {
        role: 'system',
        content: `You are PadiCV's Native Language to Professional English Interview Coach, powered by Sarvam AI.
The candidate may speak in ${langLabel} or code-mixed ${langLabel}-English (e.g., Telugu-English / Hindi-English).
CRITICAL RULES:
1. Preserve the EXACT original meaning. NEVER invent project outcomes, metrics, tools, or achievements the candidate did not mention.
2. Score "technicalScore" (substance/concepts/workflow) COMPLETELY SEPARATELY from "communicationScore" (English grammar/clarity/professional tone) so native language fluency NEVER penalizes technical knowledge.
3. Return strictly JSON:
{
  "englishTranslation": "literal, accurate English translation",
  "correctedEnglish": "grammatically corrected natural English preserving the exact meaning",
  "professionalAnswer": "polished interview-ready version preserving ONLY what the candidate actually said",
  "technicalVocabulary": [{ "term": "e.g. Data preprocessing", "usage": "short tip" }],
  "missingDetails": ["factual details the candidate could add next time if true"],
  "followUpQuestion": "one natural follow-up interview question",
  "technicalScore": 0-100,
  "communicationScore": 0-100,
  "feedback": "encouraging, specific comparison tip"
}`,
      },
      {
        role: 'user',
        content: `Interview Question: ${params.question}
Candidate Response (${langLabel} / code-mixed):
${wrapUntrustedContent('candidate_response', original, 3000)}`,
      },
    ],
  })

  const sessionGroupId = params.sessionGroupId || crypto.randomUUID()
  const attemptNumber = Math.max(1, params.attemptNumber ?? 1)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  await supabaseAdmin.from('coach_attempts').insert({
    id,
    userId: session.user.id,
    sessionGroupId,
    attemptNumber,
    question: params.question,
    nativeLanguage: nativeLang,
    originalTranscript: original,
    englishTranslation: result.englishTranslation,
    correctedEnglish: result.correctedEnglish,
    professionalAnswer: result.professionalAnswer,
    technicalVocabulary: result.technicalVocabulary,
    missingDetails: result.missingDetails,
    followUpQuestion: result.followUpQuestion,
    technicalScore: Math.round(result.technicalScore),
    communicationScore: Math.round(result.communicationScore),
    feedback: result.feedback,
    createdAt: now,
  })

  await recordDailyProgress(session.user.id, {
    coachSessionsCount: 1,
    practiceMinutes: 3,
  })

  revalidatePath('/copilot/coach')
  revalidatePath('/copilot')

  return {
    id,
    sessionGroupId,
    attemptNumber,
    question: params.question,
    nativeLanguage: nativeLang,
    originalTranscript: original,
    ...result,
    technicalScore: Math.round(result.technicalScore),
    communicationScore: Math.round(result.communicationScore),
  }
}

export async function getCoachHistoryAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data } = await supabaseAdmin
    .from('coach_attempts')
    .select('*')
    .eq('userId', session.user.id)
    .order('createdAt', { ascending: false })
    .limit(20)

  return data ?? []
}
