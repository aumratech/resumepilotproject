import { NextResponse } from 'next/server'
import { z } from 'zod'
import { revalidatePath } from 'next/cache'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { gradeAssessmentAttempt } from '@/lib/assessment/evaluator'
import { recordDailyProgress } from '@/lib/sarvam/progress'

export const maxDuration = 60

const schema = z.object({
  reason: z.enum(['user_submit', 'time_expired', 'violation_limit']).optional().default('user_submit'),
})

export async function POST(
  req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})))
  const reason = parsed.success ? parsed.data.reason : 'user_submit'
  const { attemptId } = await context.params

  const { data: attempt } = await supabaseAdmin
    .from('proctored_attempts')
    .select('*')
    .eq('id', attemptId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 })
  }

  // Idempotent submission: return existing receipt if already submitted!
  if (['submitted', 'auto_submitted', 'expired'].includes(attempt.status)) {
    const { data: existingReport } = await supabaseAdmin
      .from('assessment_reports')
      .select('id, overallScore, maxScore, percentage, passed')
      .eq('attemptId', attemptId)
      .maybeSingle()

    return NextResponse.json({
      alreadySubmitted: true,
      attemptId,
      status: attempt.status,
      submittedAt: attempt.submittedAt,
      report: existingReport,
    })
  }

  const [{ data: assessment }, { data: sections }, { data: questions }, { data: answers }] =
    await Promise.all([
      supabaseAdmin.from('assessments').select('*').eq('id', attempt.assessmentId).single(),
      supabaseAdmin
        .from('assessment_sections')
        .select('id, title')
        .eq('assessmentId', attempt.assessmentId),
      supabaseAdmin
        .from('assessment_questions')
        .select('*')
        .eq('assessmentId', attempt.assessmentId)
        .order('orderIndex', { ascending: true }),
      supabaseAdmin
        .from('assessment_answers')
        .select('*')
        .eq('attemptId', attemptId)
        .eq('userId', session.user.id),
    ])

  const effectiveReason =
    attempt.endsAt && Date.now() >= new Date(attempt.endsAt).getTime()
      ? 'time_expired'
      : reason

  const graded = await gradeAssessmentAttempt({
    userId: session.user.id,
    questions: (questions ?? []).map((q) => ({
      id: q.id,
      sectionId: q.sectionId,
      orderIndex: q.orderIndex,
      format: q.format,
      prompt: q.prompt,
      marks: Number(q.marks ?? 1),
      options: Array.isArray(q.options) ? q.options.map(String) : [],
      correctAnswer: q.correctAnswer,
      rubricPoints: Array.isArray(q.rubricPoints) ? q.rubricPoints.map(String) : [],
      explanation: q.explanation,
      topic: q.topic,
    })),
    answers: (answers ?? []).map((a) => ({
      questionId: a.questionId,
      response: a.response,
      code: a.code,
      codeLanguage: a.codeLanguage,
      timeSpentSeconds: a.timeSpentSeconds ?? 0,
    })),
    sections: sections ?? [],
    negativeMarking: Number(assessment?.negativeMarking ?? 0),
    passingPercentage: Number(assessment?.passingPercentage ?? 60),
  })

  const now = new Date().toISOString()
  const finalStatus =
    effectiveReason === 'user_submit' ? 'submitted' : 'auto_submitted'
  const reportId = crypto.randomUUID()

  await supabaseAdmin
    .from('proctored_attempts')
    .update({
      status: finalStatus,
      submittedAt: now,
      submissionReason: effectiveReason,
      totalScore: graded.overallScore,
      maxScore: graded.maxScore,
      percentage: graded.percentage,
      updatedAt: now,
    })
    .eq('id', attemptId)
    .eq('userId', session.user.id)

  await supabaseAdmin.from('assessment_reports').upsert(
    {
      id: reportId,
      attemptId,
      assessmentId: attempt.assessmentId,
      userId: session.user.id,
      ...graded,
      createdAt: now,
    },
    { onConflict: 'attemptId' }
  )

  await supabaseAdmin
    .from('proctoring_sessions')
    .update({
      endedAt: now,
      status: effectiveReason === 'violation_limit' ? 'terminated' : 'completed',
    })
    .eq('entityType', 'assessment')
    .eq('entityId', attemptId)

  const durationMins = attempt.startedAt
    ? Math.max(1, Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 60_000))
    : 5
  await recordDailyProgress(session.user.id, {
    assessmentsCount: 1,
    practiceMinutes: durationMins,
  })

  revalidatePath('/assessments')
  revalidatePath('/copilot/interview-reports')
  revalidatePath('/copilot')

  return NextResponse.json({
    attemptId,
    assessmentTitle: assessment?.title ?? 'Assessment',
    status: finalStatus,
    submissionReason: effectiveReason,
    submittedAt: now,
    reportId,
    percentage: graded.percentage,
    passed: graded.passed,
  })
}
