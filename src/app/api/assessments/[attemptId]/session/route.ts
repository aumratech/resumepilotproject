import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { sanitizeQuestionForClient } from '@/lib/assessment/security'
import { isJudge0Configured } from '@/lib/assessment/judge0'

export async function GET(
  _req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { attemptId } = await context.params
  const { data: attempt } = await supabaseAdmin
    .from('proctored_attempts')
    .select('*')
    .eq('id', attemptId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!attempt) {
    return NextResponse.json({ error: 'Assessment attempt not found.' }, { status: 404 })
  }

  const [{ data: assessment }, { data: sections }, { data: questions }, { data: answers }] =
    await Promise.all([
      supabaseAdmin
        .from('assessments')
        .select('id, title, description, category, difficulty, durationMinutes, passingPercentage, negativeMarking, maxViolations')
        .eq('id', attempt.assessmentId)
        .single(),
      supabaseAdmin
        .from('assessment_sections')
        .select('id, title, orderIndex, durationMinutes')
        .eq('assessmentId', attempt.assessmentId)
        .order('orderIndex', { ascending: true }),
      supabaseAdmin
        .from('assessment_questions')
        .select('id, sectionId, orderIndex, format, prompt, difficulty, marks, options, starterCode, sampleTestCases, topic')
        .eq('assessmentId', attempt.assessmentId)
        .order('orderIndex', { ascending: true }),
      supabaseAdmin
        .from('assessment_answers')
        .select('questionId, response, code, codeLanguage, markedForReview, visited, timeSpentSeconds')
        .eq('attemptId', attempt.id)
        .eq('userId', session.user.id),
    ])

  const sectionTitleMap = new Map(
    (sections ?? []).map((s) => [s.id as string, String(s.title)])
  )

  const orderList = Array.isArray(attempt.questionOrder)
    ? (attempt.questionOrder as string[])
    : []
  const rawSafe = (questions ?? []).map((q) =>
    sanitizeQuestionForClient(q as Record<string, unknown>, sectionTitleMap)
  )
  const orderedQuestions =
    orderList.length > 0
      ? orderList
          .map((id) => rawSafe.find((q) => q.id === id))
          .filter((q): q is NonNullable<typeof q> => Boolean(q))
          .map((q, i) => ({ ...q, orderIndex: i + 1 }))
      : rawSafe

  const nowMs = Date.now()
  const endsMs = attempt.endsAt ? new Date(attempt.endsAt).getTime() : null
  const isExpired = Boolean(
    attempt.status === 'in_progress' && endsMs !== null && nowMs >= endsMs
  )

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      status: isExpired ? 'expired' : attempt.status,
      startedAt: attempt.startedAt,
      endsAt: attempt.endsAt,
      submittedAt: attempt.submittedAt,
      violationCount: attempt.violationCount,
      maxViolations: attempt.maxViolations,
      consentAccepted: attempt.consentAccepted,
      sessionToken: attempt.sessionToken,
      percentage: attempt.percentage,
    },
    candidateName: session.user.name || session.user.email || 'Candidate',
    assessment,
    sections: sections ?? [],
    questions: orderedQuestions,
    answers: answers ?? [],
    serverTime: new Date(nowMs).toISOString(),
    judge0Configured: isJudge0Configured(),
  })
}
