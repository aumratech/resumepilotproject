'use server'

import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { sarvamChatJson, wrapUntrustedContent } from '@/lib/sarvam/client'
import { getLanguageLabel, isValidLanguageCode } from '@/lib/sarvam/config'
import { formatProfileForPrompt, loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { computeCompatibilityReport, type CompatibilityReport } from '@/lib/sarvam/scoring'
import { recordDailyProgress } from '@/lib/sarvam/progress'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

const jdIntelligenceSchema = z.object({
  jobTitle: z.string().nullable().default(null),
  companyName: z.string().nullable().default(null),
  requiredExperience: z.string().nullable().default(null),
  requiredEducation: z.string().nullable().default(null),
  mandatoryTechnicalSkills: z.array(z.string()).default([]),
  preferredTechnicalSkills: z.array(z.string()).default([]),
  softSkills: z.array(z.string()).default([]),
  toolsAndTechnologies: z.array(z.string()).default([]),
  responsibilities: z.array(z.string()).default([]),
  importantKeywords: z.array(z.string()).default([]),
  salary: z.string().nullable().default(null),
  workLocation: z.string().nullable().default(null),
  employmentType: z.string().nullable().default(null),
  simpleExplanation: z.string().default(''),
  beginnerExplanation: z.string().default(''),
  skillBreakdowns: z
    .array(
      z.object({
        skill: z.string(),
        meaning: z.string(),
        whyRequired: z.string(),
        realWorldUsage: z.string(),
        expectedProficiency: z.string(),
        learningActivities: z.array(z.string()).default([]),
      })
    )
    .default([]),
})

export type JdIntelligenceOutput = z.infer<typeof jdIntelligenceSchema>

export async function getCopilotBootstrapAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')
  const ctx = await loadUserCopilotContext(session.user.id)
  return {
    savedJds: ctx.savedJds.map((j) => ({
      id: j.id,
      title: j.title,
      company: j.company,
      rawText: j.rawText,
    })),
    resumes: ctx.resumes.map((r) => ({
      id: r.id,
      title: r.title,
      jdId: r.jdId,
      atsScore: r.atsScore,
    })),
    preferences: ctx.preferences,
    profileSummary: {
      fullName: ctx.profile.fullName,
      headline: ctx.profile.headline,
      skillsCount: ctx.profile.skills.length,
      projectsCount: ctx.profile.projects.length,
      experiencesCount: ctx.profile.experiences.length,
    },
  }
}

export async function getRecentJdAnalysesAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data } = await supabaseAdmin
    .from('career_analyses')
    .select('*')
    .eq('userId', session.user.id)
    .eq('analysisType', 'jd_intelligence')
    .order('createdAt', { ascending: false })
    .limit(10)

  return data ?? []
}

export async function analyzeJdIntelligenceAction(params: {
  jdText: string
  jdId?: string | null
  language?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`jd-intel:${session.user.id}`, 15, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const jdText = params.jdText.trim()
  if (jdText.length < 30) {
    throw new Error('Please provide a fuller job description (at least 30 characters).')
  }

  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)

  const extracted = await sarvamChatJson({
    schema: jdIntelligenceSchema,
    userId: session.user.id,
    temperature: 0.15,
    maxTokens: 3200,
    messages: [
      {
        role: 'system',
        content: `You are an expert job description analyst powered by Sarvam AI.
Extract ONLY facts explicitly stated in the job description. NEVER invent salary, company, location, experience, or education if not mentioned — use null for any missing field.
Write "simpleExplanation", "beginnerExplanation" (as if explaining to a college beginner), and skillBreakdowns explanations in ${langLabel} (${language}), keeping technical skill names (SQL, React, Python, etc.) in English.
Limit skillBreakdowns to the top 8 most important required skills.

Return strictly this JSON structure:
{
  "jobTitle": string | null,
  "companyName": string | null,
  "requiredExperience": string | null,
  "requiredEducation": string | null,
  "mandatoryTechnicalSkills": string[],
  "preferredTechnicalSkills": string[],
  "softSkills": string[],
  "toolsAndTechnologies": string[],
  "responsibilities": string[],
  "importantKeywords": string[],
  "salary": string | null,
  "workLocation": string | null,
  "employmentType": string | null,
  "simpleExplanation": string,
  "beginnerExplanation": string,
  "skillBreakdowns": [
    {
      "skill": string,
      "meaning": string,
      "whyRequired": string,
      "realWorldUsage": string,
      "expectedProficiency": "Beginner" | "Intermediate" | "Advanced",
      "learningActivities": string[]
    }
  ]
}`,
      },
      {
        role: 'user',
        content: `Analyze this job description:\n${wrapUntrustedContent('job_description', jdText, 12000)}`,
      },
    ],
  })

  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  await supabaseAdmin.from('career_analyses').insert({
    id,
    userId: session.user.id,
    jdId: params.jdId || null,
    analysisType: 'jd_intelligence',
    language,
    title: extracted.jobTitle,
    company: extracted.companyName,
    rawJdText: jdText.slice(0, 15000),
    extractedData: extracted,
    simpleExplanation: extracted.simpleExplanation,
    skillBreakdowns: extracted.skillBreakdowns,
    createdAt: now,
    updatedAt: now,
  })

  await recordDailyProgress(session.user.id, { practiceMinutes: 3 })
  revalidatePath('/copilot/jd-intelligence')

  return { id, data: extracted, language }
}

const improvementsSchema = z.object({
  resumeImprovements: z.array(z.string()).default([]),
  recommendedActions: z.array(z.string()).default([]),
  skillEnrichments: z
    .array(
      z.object({
        skill: z.string(),
        estimatedDuration: z.string(),
        priority: z.enum(['High', 'Medium', 'Low']),
        practiceTasks: z.array(z.string()).default([]),
        miniProject: z.string().default(''),
      })
    )
    .default([]),
})

export interface SkillGapReportView {
  id: string
  targetRole: string | null
  jdId: string | null
  resumeId: string | null
  compatibility: CompatibilityReport
  resumeImprovements: string[]
  recommendedActions: string[]
  skillEnrichments: Array<{
    skill: string
    estimatedDuration: string
    priority: 'High' | 'Medium' | 'Low'
    practiceTasks: string[]
    miniProject: string
  }>
  userOverrides: Record<string, 'known' | 'confirmed_missing' | 'learned'>
}

export async function runSkillGapAnalysisAction(params: {
  jdId?: string | null
  jdText?: string
  resumeId?: string | null
  language?: string
}): Promise<SkillGapReportView> {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`skill-gap:${session.user.id}`, 15, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const ctx = await loadUserCopilotContext(session.user.id)
  const jdRecord = params.jdId
    ? ctx.savedJds.find((j) => j.id === params.jdId) ?? null
    : null
  const jdText = (params.jdText?.trim() || jdRecord?.rawText || '').trim()

  if (jdText.length < 20) {
    throw new Error('Select a saved Job Description or paste a JD to analyze.')
  }

  const resumeRecord = params.resumeId
    ? ctx.resumes.find((r) => r.id === params.resumeId) ?? null
    : ctx.resumes[0] ?? null

  const resumeText = resumeRecord?.content ? JSON.stringify(resumeRecord.content).slice(0, 6000) : ''

  // Deterministic weighted compatibility scoring (transparent, no fake scores!)
  const analyzed = jdRecord?.analyzed as
    | { requiredSkills?: string[]; mandatoryTechnicalSkills?: string[]; preferredTechnicalSkills?: string[] }
    | null
  const compatibility = computeCompatibilityReport(ctx.profile, jdText, {
    mandatorySkills: analyzed?.mandatoryTechnicalSkills ?? analyzed?.requiredSkills ?? [],
    preferredSkills: analyzed?.preferredTechnicalSkills ?? [],
    resumeText,
  })

  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)

  // Use Sarvam 105B for honest, grounded improvement advice & learning plans (fallback gracefully if unavailable)
  let enrichments = {
    resumeImprovements: [] as string[],
    recommendedActions: [] as string[],
    skillEnrichments: [] as Array<{
      skill: string
      estimatedDuration: string
      priority: 'High' | 'Medium' | 'Low'
      practiceTasks: string[]
      miniProject: string
    }>,
  }

  try {
    const gapSkills = [
      ...compatibility.missingSkills.map((s) => s.skill),
      ...compatibility.partialSkills.map((s) => s.skill),
    ].slice(0, 10)

    enrichments = await sarvamChatJson({
      schema: improvementsSchema,
      userId: session.user.id,
      temperature: 0.25,
      maxTokens: 2000,
      messages: [
        {
          role: 'system',
          content: `You are a practical career mentor powered by Sarvam AI. Write advice in ${langLabel} (${language}) while keeping technical terms in English.
NEVER tell the candidate to add fake skills, fake projects, or fake metrics to their resume.
For each missing/partial skill, give realistic learning duration, priority, 2-3 practice tasks, and 1 compact mini project idea.
Return strictly JSON:
{
  "resumeImprovements": string[],
  "recommendedActions": string[],
  "skillEnrichments": [{ "skill": string, "estimatedDuration": string, "priority": "High"|"Medium"|"Low", "practiceTasks": string[], "miniProject": string }]
}`,
        },
        {
          role: 'user',
          content: `${formatProfileForPrompt(ctx.profile)}
Estimated compatibility score: ${compatibility.overallScore}%
Matched: ${compatibility.matchedSkills.map((s) => s.skill).join(', ') || 'None'}
Partial: ${compatibility.partialSkills.map((s) => s.skill).join(', ') || 'None'}
Missing: ${compatibility.missingSkills.map((s) => s.skill).join(', ') || 'None'}
Focus gap skills: ${gapSkills.join(', ') || 'General strengthening'}
JD excerpt:
${wrapUntrustedContent('job_description', jdText, 5000)}`,
        },
      ],
    })
  } catch {
    // Keep deterministic report intact even if Sarvam is temporarily unreachable
    enrichments.resumeImprovements = [
      'Highlight concrete project outcomes using skills already present on your profile.',
      'Reword summary and experience bullets to mirror exact verified terminology from the JD.',
    ]
    enrichments.recommendedActions = compatibility.missingSkills
      .slice(0, 4)
      .map((s) => `Study ${s.skill} fundamentals and build a small hands-on mini project before applying.`)
  }

  const now = new Date().toISOString()
  const reportId = crypto.randomUUID()
  const strong = compatibility.allSkills.filter((s) => s.category === 'strong')
  const intermediate = compatibility.allSkills.filter((s) => s.category === 'intermediate')
  const needsImprovement = compatibility.allSkills.filter((s) => s.category === 'needs_improvement')
  const missing = compatibility.allSkills.filter((s) => s.category === 'missing')
  const recommended = compatibility.allSkills.filter((s) => s.category === 'recommended')

  await supabaseAdmin.from('skill_gap_reports').insert({
    id: reportId,
    userId: session.user.id,
    jdId: jdRecord?.id ?? null,
    resumeId: resumeRecord?.id ?? null,
    targetRole: jdRecord?.title ?? null,
    estimatedMatch: compatibility.overallScore,
    strongSkills: strong,
    intermediateSkills: intermediate,
    needsImprovement,
    missingSkills: missing,
    recommendedSkills: recommended,
    userOverrides: {},
    createdAt: now,
    updatedAt: now,
  })

  await supabaseAdmin.from('career_analyses').insert({
    id: crypto.randomUUID(),
    userId: session.user.id,
    jdId: jdRecord?.id ?? null,
    resumeId: resumeRecord?.id ?? null,
    analysisType: 'match_report',
    language,
    title: jdRecord?.title ?? 'Match Report',
    company: jdRecord?.company ?? null,
    estimatedScore: compatibility.overallScore,
    scoreBreakdown: compatibility.dimensions,
    recommendations: enrichments,
    createdAt: now,
    updatedAt: now,
  })

  revalidatePath('/copilot/skill-gap')
  revalidatePath('/copilot')

  return {
    id: reportId,
    targetRole: jdRecord?.title ?? null,
    jdId: jdRecord?.id ?? null,
    resumeId: resumeRecord?.id ?? null,
    compatibility,
    resumeImprovements: enrichments.resumeImprovements,
    recommendedActions: enrichments.recommendedActions,
    skillEnrichments: enrichments.skillEnrichments,
    userOverrides: {},
  }
}

export async function updateSkillOverrideAction(params: {
  reportId: string
  skill: string
  status: 'known' | 'confirmed_missing' | 'learned'
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: report } = await supabaseAdmin
    .from('skill_gap_reports')
    .select('id, userOverrides')
    .eq('id', params.reportId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!report) throw new Error('Report not found')

  const overrides = {
    ...((report.userOverrides as Record<string, string> | null) ?? {}),
    [params.skill]: params.status,
  }

  await supabaseAdmin
    .from('skill_gap_reports')
    .update({ userOverrides: overrides, updatedAt: new Date().toISOString() })
    .eq('id', params.reportId)
    .eq('userId', session.user.id)

  revalidatePath('/copilot/skill-gap')
  return overrides
}

export async function getLatestSkillGapReportAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data } = await supabaseAdmin
    .from('skill_gap_reports')
    .select('*')
    .eq('userId', session.user.id)
    .order('createdAt', { ascending: false })
    .limit(1)
    .maybeSingle()

  return data ?? null
}

const roadmapSchema = z.object({
  title: z.string(),
  summary: z.string(),
  days: z
    .array(
      z.object({
        dayNumber: z.number().int().min(1),
        title: z.string(),
        objectives: z.array(z.string()).default([]),
        topics: z.array(z.string()).default([]),
        explanation: z.string().default(''),
        examples: z.array(z.string()).default([]),
        practiceQuestions: z.array(z.string()).default([]),
        codingExercises: z.array(z.string()).default([]),
        miniAssignment: z.string().default(''),
        dailyQuiz: z
          .array(
            z.object({
              question: z.string(),
              options: z.array(z.string()).default([]),
              answerIndex: z.number().int().min(0).default(0),
              explanation: z.string().default(''),
            })
          )
          .default([]),
        estimatedMinutes: z.number().int().min(15).max(480).default(60),
      })
    )
    .min(1),
})

export async function generateLearningRoadmapAction(params: {
  jdId?: string | null
  targetRole?: string
  focusSkills: string[]
  durationDays: number
  dailyMinutes: number
  language?: string
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const rl = checkRateLimit(`roadmap:${session.user.id}`, 8, 60_000)
  if (!rl.allowed) {
    throw new Error(`Rate limit reached. Please retry in ${rl.retryAfterSeconds}s.`)
  }

  const durationDays = Math.max(1, Math.min(60, Math.round(params.durationDays)))
  const dailyMinutes = Math.max(20, Math.min(360, Math.round(params.dailyMinutes)))
  // Keep generated detailed days compact and reliable within token limits (max 15 detailed day entries; larger plans group milestones)
  const dayCount = Math.min(durationDays, 14)

  const ctx = await loadUserCopilotContext(session.user.id)
  const jdRecord = params.jdId
    ? ctx.savedJds.find((j) => j.id === params.jdId) ?? null
    : null
  const language = isValidLanguageCode(params.language) ? params.language! : 'en-IN'
  const langLabel = getLanguageLabel(language)

  const focusSkills = params.focusSkills.filter(Boolean).slice(0, 10)
  const targetRole = params.targetRole?.trim() || jdRecord?.title || 'Target Role'

  const generated = await sarvamChatJson({
    schema: roadmapSchema,
    userId: session.user.id,
    temperature: 0.3,
    maxTokens: 4000,
    messages: [
      {
        role: 'system',
        content: `You are a structured career learning coach powered by Sarvam AI.
Create a personalised ${dayCount}-part learning roadmap (representing a ${durationDays}-day plan at ${dailyMinutes} min/day) for "${targetRole}".
Write explanations and objectives in ${langLabel} (${language}), keeping technical terms in English.
NEVER fabricate external URLs, paid course links, or fake certification names.
Each entry must include practical objectives, topics, beginner-friendly explanation, concrete examples, practice questions, coding exercises when relevant, a mini assignment, and 1-2 short multiple-choice quiz questions with answerIndex.

Return strictly JSON:
{
  "title": string,
  "summary": string,
  "days": [
    {
      "dayNumber": 1,
      "title": string,
      "objectives": string[],
      "topics": string[],
      "explanation": string,
      "examples": string[],
      "practiceQuestions": string[],
      "codingExercises": string[],
      "miniAssignment": string,
      "dailyQuiz": [{ "question": string, "options": [string, string, string, string], "answerIndex": 0, "explanation": string }],
      "estimatedMinutes": number
    }
  ]
}`,
      },
      {
        role: 'user',
        content: `${formatProfileForPrompt(ctx.profile)}
Focus skill gaps to learn: ${focusSkills.join(', ') || 'Core role fundamentals'}
${jdRecord ? `Target JD:\n${wrapUntrustedContent('job_description', jdRecord.rawText, 4000)}` : ''}
Generate exactly ${dayCount} days numbered 1 through ${dayCount}.`,
      },
    ],
  })

  const now = new Date().toISOString()
  const roadmapId = crypto.randomUUID()

  const { error: rmErr } = await supabaseAdmin.from('learning_roadmaps').insert({
    id: roadmapId,
    userId: session.user.id,
    jdId: jdRecord?.id ?? null,
    title: generated.title,
    targetRole,
    durationDays,
    dailyMinutes,
    language,
    focusSkills,
    summary: generated.summary,
    completionPct: 0,
    createdAt: now,
    updatedAt: now,
  })
  if (rmErr) throw new Error(rmErr.message)

  const tasks = generated.days.map((d, idx) => ({
    id: crypto.randomUUID(),
    roadmapId,
    userId: session.user.id,
    dayNumber: idx + 1,
    title: d.title,
    objectives: d.objectives,
    topics: d.topics,
    explanation: d.explanation,
    examples: d.examples,
    practiceQuestions: d.practiceQuestions,
    codingExercises: d.codingExercises,
    miniAssignment: d.miniAssignment,
    dailyQuiz: d.dailyQuiz,
    estimatedMinutes: d.estimatedMinutes || dailyMinutes,
    isCompleted: false,
    createdAt: now,
    updatedAt: now,
  }))

  await supabaseAdmin.from('learning_tasks').insert(tasks)
  revalidatePath('/copilot/roadmap')
  revalidatePath('/copilot')

  return getRoadmapByIdAction(roadmapId)
}

export async function getRoadmapsAction() {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: roadmaps } = await supabaseAdmin
    .from('learning_roadmaps')
    .select('*, learning_tasks(*)')
    .eq('userId', session.user.id)
    .order('createdAt', { ascending: false })

  return (roadmaps ?? []).map((rm) => ({
    ...rm,
    tasks: Array.isArray(rm.learning_tasks)
      ? [...rm.learning_tasks].sort(
          (a: { dayNumber: number }, b: { dayNumber: number }) => a.dayNumber - b.dayNumber
        )
      : [],
  }))
}

export async function getRoadmapByIdAction(roadmapId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: rm } = await supabaseAdmin
    .from('learning_roadmaps')
    .select('*, learning_tasks(*)')
    .eq('id', roadmapId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!rm) return null
  return {
    ...rm,
    tasks: Array.isArray(rm.learning_tasks)
      ? [...rm.learning_tasks].sort(
          (a: { dayNumber: number }, b: { dayNumber: number }) => a.dayNumber - b.dayNumber
        )
      : [],
  }
}

export async function toggleLearningTaskAction(params: {
  taskId: string
  isCompleted: boolean
  quizScore?: number
}) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  const { data: task } = await supabaseAdmin
    .from('learning_tasks')
    .select('id, roadmapId, isCompleted, estimatedMinutes')
    .eq('id', params.taskId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!task) throw new Error('Task not found')

  const now = new Date().toISOString()
  await supabaseAdmin
    .from('learning_tasks')
    .update({
      isCompleted: params.isCompleted,
      completedAt: params.isCompleted ? now : null,
      ...(params.quizScore !== undefined ? { quizScore: params.quizScore } : {}),
      updatedAt: now,
    })
    .eq('id', task.id)
    .eq('userId', session.user.id)

  const { data: allTasks } = await supabaseAdmin
    .from('learning_tasks')
    .select('isCompleted')
    .eq('roadmapId', task.roadmapId)

  const total = allTasks?.length ?? 0
  const done = (allTasks ?? []).filter((t) => t.isCompleted).length
  const pct = total > 0 ? Math.round((done / total) * 100) : 0

  await supabaseAdmin
    .from('learning_roadmaps')
    .update({ completionPct: pct, updatedAt: now })
    .eq('id', task.roadmapId)

  if (params.isCompleted && !task.isCompleted) {
    await recordDailyProgress(session.user.id, {
      tasksCompleted: 1,
      practiceMinutes: Math.min(180, task.estimatedMinutes ?? 30),
    })
  }

  revalidatePath('/copilot/roadmap')
  revalidatePath('/copilot')
  return { completionPct: pct }
}

export async function deleteRoadmapAction(roadmapId: string) {
  const session = await auth()
  if (!session?.user?.id) throw new Error('Unauthorized')

  await supabaseAdmin
    .from('learning_roadmaps')
    .delete()
    .eq('id', roadmapId)
    .eq('userId', session.user.id)

  revalidatePath('/copilot/roadmap')
  revalidatePath('/copilot')
}
