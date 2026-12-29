import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { VIOLATION_EVENTS, getViolationAction } from '@/lib/assessment/security'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

const schema = z.object({
  entityType: z.enum(['assessment', 'interview']),
  entityId: z.string().min(1),
  eventType: z.enum([
    'fullscreen_exit',
    'tab_switch',
    'visibility_hidden',
    'focus_loss',
    'camera_disconnect',
    'mic_disconnect',
    'screen_share_end',
    'duplicate_session',
    'network_offline',
    'page_refresh',
    'clipboard_event',
    'no_face',
    'multiple_faces',
    'window_close',
  ]),
  dedupeKey: z.string().max(120).optional(),
  details: z.record(z.unknown()).optional(),
})

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`proc-ev:${session.user.id}`, 60, 60_000)
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Too many events.' }, { status: 429 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid proctoring event.' }, { status: 400 })
  }

  const { entityType, entityId, eventType, dedupeKey, details } = parsed.data
  const now = new Date().toISOString()

  // Ensure proctoring session belongs to current user (or create if consented)
  let { data: procSession } = await supabaseAdmin
    .from('proctoring_sessions')
    .select('*')
    .eq('entityType', entityType)
    .eq('entityId', entityId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!procSession) {
    const { data: created } = await supabaseAdmin
      .from('proctoring_sessions')
      .insert({
        id: crypto.randomUUID(),
        userId: session.user.id,
        entityType,
        entityId,
        consentAccepted: true,
        startedAt: now,
        violationCount: 0,
        status: 'active',
      })
      .select('*')
      .single()
    procSession = created
  }

  if (!procSession) {
    return NextResponse.json({ error: 'Proctoring session unavailable.' }, { status: 500 })
  }

  // De-duplicate multiple browser events triggered by one user action within 4 seconds
  const effectiveDedupe = dedupeKey || `${eventType}:${Math.floor(Date.now() / 4000)}`
  const { data: dup } = await supabaseAdmin
    .from('proctoring_events')
    .select('id')
    .eq('proctoringSessionId', procSession.id)
    .eq('dedupeKey', effectiveDedupe)
    .maybeSingle()

  const shouldCount = VIOLATION_EVENTS.has(eventType) && !dup
  const severity: 'info' | 'warning' | 'violation' = shouldCount
    ? 'violation'
    : eventType === 'network_offline' || eventType === 'page_refresh'
    ? 'info'
    : 'warning'

  if (!dup) {
    await supabaseAdmin.from('proctoring_events').insert({
      id: crypto.randomUUID(),
      proctoringSessionId: procSession.id,
      userId: session.user.id,
      eventType,
      severity,
      counted: shouldCount,
      dedupeKey: effectiveDedupe,
      details: details ?? null,
      reviewStatus: 'unreviewed',
      occurredAt: now,
    })
  }

  let violationCount = Number(procSession.violationCount ?? 0)
  let maxViolations = 3

  if (shouldCount) {
    violationCount += 1
    await supabaseAdmin
      .from('proctoring_sessions')
      .update({ violationCount })
      .eq('id', procSession.id)

    if (entityType === 'assessment') {
      const { data: attempt } = await supabaseAdmin
        .from('proctored_attempts')
        .select('maxViolations, status')
        .eq('id', entityId)
        .eq('userId', session.user.id)
        .maybeSingle()
      maxViolations = Number(attempt?.maxViolations ?? 3)
      const action = getViolationAction(violationCount, maxViolations)
      if (attempt && !['submitted', 'auto_submitted', 'expired'].includes(attempt.status)) {
        await supabaseAdmin
          .from('proctored_attempts')
          .update({
            violationCount,
            ...(action === 'final_lock' ? { status: 'locked' } : {}),
            updatedAt: now,
          })
          .eq('id', entityId)
          .eq('userId', session.user.id)
      }
    } else {
      await supabaseAdmin
        .from('mock_interviews')
        .update({ violationCount, updatedAt: now })
        .eq('id', entityId)
        .eq('userId', session.user.id)
    }
  }

  return NextResponse.json({
    counted: shouldCount,
    violationCount,
    maxViolations,
    action: shouldCount ? getViolationAction(violationCount, maxViolations) : 'none',
  })
}
