import { z } from 'zod'
import { sarvamChatJson, wrapUntrustedContent } from '@/lib/sarvam/client'
import { SARVAM_MODELS } from '@/lib/sarvam/config'

export interface QuestionRowForGrading {
  id: string
  sectionId: string | null
  orderIndex: number
  format: string
  prompt: string
  marks: number
  options: string[]
  correctAnswer: unknown
  rubricPoints: string[]
  explanation: string | null
  topic: string
}

export interface AnswerRowForGrading {
  questionId: string
  response: unknown
  code: string | null
  codeLanguage: string | null
  timeSpentSeconds: number
}

const rubricEvalSchema = z.object({
  results: z.array(
    z.object({
      questionId: z.string(),
      fraction: z.number().min(0).max(1),
      feedback: z.string(),
    })
  ),
})

export async function gradeAssessmentAttempt(params: {
  userId: string
  questions: QuestionRowForGrading[]
  answers: AnswerRowForGrading[]
  sections: Array<{ id: string; title: string }>
  negativeMarking: number
  passingPercentage: number
}) {
  const answerMap = new Map(params.answers.map((a) => [a.questionId, a]))
  const sectionMap = new Map(params.sections.map((s) => [s.id, s.title]))
  const openToGrade: Array<{
    questionId: string
    prompt: string
    rubric: string[]
    answer: string
  }> = []

  const gradedDetails: Array<{
    questionId: string
    orderIndex: number
    sectionTitle: string
    topic: string
    format: string
    prompt: string
    marks: number
    awardedMarks: number
    isCorrect: boolean
    attempted: boolean
    timeSpentSeconds: number
    feedback: string
    explanation: string
  }> = []

  for (const q of params.questions) {
    const ans = answerMap.get(q.id)
    const sectionTitle = q.sectionId ? sectionMap.get(q.sectionId) ?? 'General' : 'General'
    const resp = ans?.response
    const rawText =
      ans?.code?.trim() ||
      (typeof resp === 'string' ? resp.trim() : '')

    const hasAttempt =
      resp !== undefined &&
      resp !== null &&
      !(Array.isArray(resp) && resp.length === 0) &&
      !(typeof resp === 'string' && resp.trim() === '') ||
      Boolean(ans?.code?.trim())

    if (!hasAttempt) {
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: 0,
        isCorrect: false,
        attempted: false,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback: 'Not attempted.',
        explanation: q.explanation ?? '',
      })
      continue
    }

    if (q.format === 'single_choice') {
      const correctIdx = Number(q.correctAnswer)
      const picked = Number(resp)
      const isCorrect = Number.isFinite(picked) && picked === correctIdx
      const awarded = isCorrect ? q.marks : -Math.abs(params.negativeMarking)
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: Number(awarded.toFixed(2)),
        isCorrect,
        attempted: true,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback: isCorrect ? 'Correct.' : `Incorrect. Correct option: ${q.options[correctIdx] ?? ''}`,
        explanation: q.explanation ?? '',
      })
    } else if (q.format === 'multiple_choice') {
      const correctArr = Array.isArray(q.correctAnswer)
        ? [...q.correctAnswer].map(Number).sort().join(',')
        : ''
      const pickedArr = Array.isArray(resp)
        ? [...resp].map(Number).sort().join(',')
        : ''
      const isCorrect = Boolean(correctArr) && pickedArr === correctArr
      const awarded = isCorrect ? q.marks : -Math.abs(params.negativeMarking)
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: Number(awarded.toFixed(2)),
        isCorrect,
        attempted: true,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback: isCorrect ? 'All correct options selected.' : 'Selection did not match all correct options.',
        explanation: q.explanation ?? '',
      })
    } else if (q.format === 'numerical') {
      const target = Number(q.correctAnswer)
      const got = Number(resp)
      const isCorrect = Number.isFinite(got) && Math.abs(got - target) <= 0.01
      const awarded = isCorrect ? q.marks : -Math.abs(params.negativeMarking)
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: Number(awarded.toFixed(2)),
        isCorrect,
        attempted: true,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback: isCorrect ? 'Correct numerical value.' : `Expected ${target}.`,
        explanation: q.explanation ?? '',
      })
    } else if (q.format === 'fill_blank') {
      const expected = String(q.correctAnswer ?? '').trim().toLowerCase()
      const got = String(resp ?? '').trim().toLowerCase()
      const isCorrect = Boolean(expected) && got === expected
      const awarded = isCorrect ? q.marks : 0
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: awarded,
        isCorrect,
        attempted: true,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback: isCorrect ? 'Exact match.' : `Expected: ${String(q.correctAnswer ?? '')}`,
        explanation: q.explanation ?? '',
      })
    } else {
      openToGrade.push({
        questionId: q.id,
        prompt: q.prompt,
        rubric: q.rubricPoints,
        answer: rawText.slice(0, 4000),
      })
    }
  }

  // Grade open-ended / SQL / coding concept answers via Sarvam rubric (no code execution!)
  if (openToGrade.length > 0) {
    let gradedMap = new Map<string, { fraction: number; feedback: string }>()
    try {
      const aiRes = await sarvamChatJson({
        schema: rubricEvalSchema,
        model: SARVAM_MODELS.CHAT_CONVERSATION,
        userId: params.userId,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'Evaluate each candidate answer strictly against the rubric points. Never execute code. Return JSON: { "results": [{ "questionId": string, "fraction": 0..1, "feedback": string }] }',
          },
          {
            role: 'user',
            content: wrapUntrustedContent('submissions', JSON.stringify(openToGrade), 10000),
          },
        ],
      })
      gradedMap = new Map(aiRes.results.map((r) => [r.questionId, r]))
    } catch {
      // Honest graceful fallback if Sarvam is unreachable
    }

    for (const item of openToGrade) {
      const q = params.questions.find((row) => row.id === item.questionId)!
      const ans = answerMap.get(q.id)
      const sectionTitle = q.sectionId ? sectionMap.get(q.sectionId) ?? 'General' : 'General'
      const g = gradedMap.get(item.questionId)
      const fraction = g ? g.fraction : item.answer.length >= 25 ? 0.5 : 0
      const awarded = Number((q.marks * fraction).toFixed(2))
      gradedDetails.push({
        questionId: q.id,
        orderIndex: q.orderIndex,
        sectionTitle,
        topic: q.topic,
        format: q.format,
        prompt: q.prompt,
        marks: q.marks,
        awardedMarks: awarded,
        isCorrect: fraction >= 0.7,
        attempted: true,
        timeSpentSeconds: ans?.timeSpentSeconds ?? 0,
        feedback:
          g?.feedback ?? 'Saved answer for review (automated rubric temporarily unavailable).',
        explanation: q.explanation ?? '',
      })
    }
  }

  gradedDetails.sort((a, b) => a.orderIndex - b.orderIndex)

  const maxScore = params.questions.reduce((s, q) => s + q.marks, 0)
  const overallScore = Math.max(
    0,
    Number(gradedDetails.reduce((s, d) => s + d.awardedMarks, 0).toFixed(2))
  )
  const percentage = maxScore > 0 ? Math.round((overallScore / maxScore) * 100) : 0
  const attemptedCount = gradedDetails.filter((d) => d.attempted).length
  const correctCount = gradedDetails.filter((d) => d.isCorrect).length
  const incorrectCount = attemptedCount - correctCount
  const accuracyPct =
    attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0

  // Section breakdown
  const secAgg = new Map<string, { score: number; max: number; correct: number; total: number }>()
  const topicAgg = new Map<string, { score: number; max: number }>()
  for (const d of gradedDetails) {
    const s = secAgg.get(d.sectionTitle) ?? { score: 0, max: 0, correct: 0, total: 0 }
    s.score += Math.max(0, d.awardedMarks)
    s.max += d.marks
    s.total += 1
    if (d.isCorrect) s.correct += 1
    secAgg.set(d.sectionTitle, s)

    const t = topicAgg.get(d.topic) ?? { score: 0, max: 0 }
    t.score += Math.max(0, d.awardedMarks)
    t.max += d.marks
    topicAgg.set(d.topic, t)
  }

  const sectionBreakdown = Array.from(secAgg.entries()).map(([section, v]) => ({
    section,
    score: Number(v.score.toFixed(2)),
    maxScore: v.max,
    percentage: v.max > 0 ? Math.round((v.score / v.max) * 100) : 0,
    correct: v.correct,
    total: v.total,
  }))

  const topicStrengths = Array.from(topicAgg.entries())
    .filter(([, v]) => v.max > 0 && v.score / v.max >= 0.7)
    .map(([topic]) => topic)
  const weakAreas = Array.from(topicAgg.entries())
    .filter(([, v]) => v.max > 0 && v.score / v.max < 0.7)
    .map(([topic]) => topic)

  const recommendedPlan =
    weakAreas.length > 0
      ? weakAreas.map((t) => `Review "${t}" concepts and generate a focused Learning Roadmap day.`)
      : ['Great performance! Advance to a higher difficulty tier or a JD-based Mock Interview.']

  return {
    overallScore,
    maxScore,
    percentage,
    accuracyPct,
    attemptedCount,
    correctCount,
    incorrectCount,
    totalQuestions: params.questions.length,
    passed: percentage >= params.passingPercentage,
    sectionBreakdown,
    topicStrengths,
    weakAreas,
    questionDetails: gradedDetails,
    recommendedPlan,
  }
}
