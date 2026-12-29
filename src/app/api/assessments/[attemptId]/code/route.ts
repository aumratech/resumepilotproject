import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { executeInIsolatedSandbox } from '@/lib/assessment/judge0'
import type { CodingLanguageId } from '@/lib/assessment/types'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

export const maxDuration = 60

const schema = z.object({
  questionId: z.string().min(1),
  language: z.enum(['python', 'javascript', 'typescript', 'java', 'c', 'cpp', 'sql']),
  code: z.string().min(1).max(60_000),
  customInput: z.string().max(10_000).optional(),
  isFinal: z.boolean().optional().default(false),
})

export async function POST(
  req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`code:${session.user.id}`, 12, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Code execution rate limit reached. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    )
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid code submission.' }, { status: 400 })
  }

  const { attemptId } = await context.params
  const [{ data: attempt }, { data: question }] = await Promise.all([
    supabaseAdmin
      .from('proctored_attempts')
      .select('id, status, endsAt, assessmentId')
      .eq('id', attemptId)
      .eq('userId', session.user.id)
      .maybeSingle(),
    supabaseAdmin
      .from('assessment_questions')
      .select('id, sampleTestCases, hiddenTestCases')
      .eq('id', parsed.data.questionId)
      .single(),
  ])

  if (!attempt || !question) {
    return NextResponse.json({ error: 'Attempt or question not found.' }, { status: 404 })
  }
  if (['submitted', 'auto_submitted', 'expired'].includes(attempt.status)) {
    return NextResponse.json({ error: 'Assessment is already closed.' }, { status: 409 })
  }
  if (attempt.endsAt && Date.now() >= new Date(attempt.endsAt).getTime()) {
    return NextResponse.json({ error: 'Assessment time has expired.' }, { status: 409 })
  }

  const sampleCases = (Array.isArray(question.sampleTestCases) ? question.sampleTestCases : []).map(
    (tc: { input: string; expectedOutput: string }) => ({
      input: String(tc.input ?? ''),
      expectedOutput: String(tc.expectedOutput ?? ''),
      isHidden: false,
    })
  )
  const hiddenCases = parsed.data.isFinal
    ? (Array.isArray(question.hiddenTestCases) ? question.hiddenTestCases : []).map(
        (tc: { input: string; expectedOutput: string }) => ({
          input: String(tc.input ?? ''),
          expectedOutput: String(tc.expectedOutput ?? ''),
          isHidden: true,
        })
      )
    : []

  const cases =
    parsed.data.customInput !== undefined && !parsed.data.isFinal
      ? [{ input: parsed.data.customInput, expectedOutput: '', isHidden: false }]
      : [...sampleCases, ...hiddenCases]

  const result = await executeInIsolatedSandbox({
    language: parsed.data.language as CodingLanguageId,
    code: parsed.data.code,
    testCases: cases,
  })

  await supabaseAdmin.from('coding_submissions').insert({
    id: crypto.randomUUID(),
    attemptId,
    questionId: question.id,
    userId: session.user.id,
    language: parsed.data.language,
    code: parsed.data.code,
    isFinal: parsed.data.isFinal,
    status: result.status,
    passedCount: result.passedCount,
    totalCount: result.totalCount,
    executionTimeMs: result.executionTimeMs,
    memoryKb: result.memoryKb,
    output: result.message.slice(0, 1000),
    createdAt: new Date().toISOString(),
  })

  return NextResponse.json(result)
}
