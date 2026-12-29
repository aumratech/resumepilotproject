import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

const schema = z.object({
  questionId: z.string().min(1),
  response: z.unknown().optional(),
  code: z.string().max(100_000).nullable().optional(),
  codeLanguage: z.string().max(30).nullable().optional(),
  markedForReview: z.boolean().optional(),
  visited: z.boolean().optional(),
  timeSpentSeconds: z.number().int().min(0).max(86400).optional(),
})

export async function POST(
  req: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid answer payload.' }, { status: 400 })
  }

  const { attemptId } = await context.params
  const { data: attempt } = await supabaseAdmin
    .from('proctored_attempts')
    .select('id, status, endsAt')
    .eq('id', attemptId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 })
  }
  if (['submitted', 'auto_submitted', 'expired'].includes(attempt.status)) {
    return NextResponse.json({ error: 'Attempt is closed.', expired: true }, { status: 409 })
  }
  if (attempt.endsAt && Date.now() >= new Date(attempt.endsAt).getTime()) {
    return NextResponse.json({ error: 'Assessment time has expired.', expired: true }, { status: 409 })
  }

  const now = new Date().toISOString()
  const { data: existing } = await supabaseAdmin
    .from('assessment_answers')
    .select('id')
    .eq('attemptId', attemptId)
    .eq('questionId', parsed.data.questionId)
    .eq('userId', session.user.id)
    .maybeSingle()

  const payload = {
    ...(parsed.data.response !== undefined ? { response: parsed.data.response } : {}),
    ...(parsed.data.code !== undefined ? { code: parsed.data.code } : {}),
    ...(parsed.data.codeLanguage !== undefined ? { codeLanguage: parsed.data.codeLanguage } : {}),
    ...(parsed.data.markedForReview !== undefined
      ? { markedForReview: parsed.data.markedForReview }
      : {}),
    ...(parsed.data.visited !== undefined ? { visited: parsed.data.visited } : {}),
    ...(parsed.data.timeSpentSeconds !== undefined
      ? { timeSpentSeconds: parsed.data.timeSpentSeconds }
      : {}),
    updatedAt: now,
  }

  if (existing) {
    await supabaseAdmin
      .from('assessment_answers')
      .update(payload)
      .eq('id', existing.id)
  } else {
    await supabaseAdmin.from('assessment_answers').insert({
      id: crypto.randomUUID(),
      attemptId,
      questionId: parsed.data.questionId,
      userId: session.user.id,
      visited: true,
      ...payload,
    })
  }

  return NextResponse.json({ saved: true, savedAt: now })
}
