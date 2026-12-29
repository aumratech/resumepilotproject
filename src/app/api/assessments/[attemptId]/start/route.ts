import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

const schema = z.object({
  consentAccepted: z.literal(true),
  tabId: z.string().min(4).max(120),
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
    return NextResponse.json(
      { error: 'Explicit proctoring consent is required before starting.' },
      { status: 400 }
    )
  }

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
  if (['submitted', 'auto_submitted', 'expired'].includes(attempt.status)) {
    return NextResponse.json({ error: 'Attempt has already ended.' }, { status: 409 })
  }

  // Enforce mandatory system check record
  const { data: sysCheck } = await supabaseAdmin
    .from('system_check_results')
    .select('allMandatoryPassed')
    .eq('entityType', 'assessment')
    .eq('entityId', attemptId)
    .eq('userId', session.user.id)
    .order('checkedAt', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!sysCheck?.allMandatoryPassed) {
    return NextResponse.json(
      { error: 'All mandatory system compatibility checks must pass before starting.' },
      { status: 400 }
    )
  }

  const { data: assessment } = await supabaseAdmin
    .from('assessments')
    .select('durationMinutes')
    .eq('id', attempt.assessmentId)
    .single()

  const now = new Date()
  // Never reset startedAt / endsAt if the candidate already started (refresh/recovery!)
  const startedAt = attempt.startedAt ? new Date(attempt.startedAt) : now
  const endsAt = attempt.endsAt
    ? new Date(attempt.endsAt)
    : new Date(startedAt.getTime() + (assessment?.durationMinutes ?? 30) * 60_000)

  await supabaseAdmin
    .from('proctored_attempts')
    .update({
      status: 'in_progress',
      consentAccepted: true,
      consentAt: attempt.consentAt ?? now.toISOString(),
      startedAt: startedAt.toISOString(),
      endsAt: endsAt.toISOString(),
      activeTabId: parsed.data.tabId,
      lastHeartbeatAt: now.toISOString(),
      updatedAt: now.toISOString(),
    })
    .eq('id', attemptId)
    .eq('userId', session.user.id)

  await supabaseAdmin.from('proctoring_sessions').upsert(
    {
      id: crypto.randomUUID(),
      userId: session.user.id,
      entityType: 'assessment',
      entityId: attemptId,
      consentAccepted: true,
      consentVersion: '1.0',
      retentionDays: 30,
      startedAt: startedAt.toISOString(),
      status: 'active',
    },
    { onConflict: 'entityType,entityId' }
  )

  return NextResponse.json({
    status: 'in_progress',
    startedAt: startedAt.toISOString(),
    endsAt: endsAt.toISOString(),
    serverTime: now.toISOString(),
  })
}
