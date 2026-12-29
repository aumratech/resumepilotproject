import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

const schema = z.object({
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
    return NextResponse.json({ error: 'Invalid heartbeat.' }, { status: 400 })
  }

  const { attemptId } = await context.params
  const { data: attempt } = await supabaseAdmin
    .from('proctored_attempts')
    .select('id, status, endsAt, activeTabId, violationCount, maxViolations')
    .eq('id', attemptId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!attempt) {
    return NextResponse.json({ error: 'Attempt not found.' }, { status: 404 })
  }

  const now = new Date()
  const expired = Boolean(attempt.endsAt && now.getTime() >= new Date(attempt.endsAt).getTime())
  const duplicateTab = Boolean(
    attempt.activeTabId &&
      attempt.activeTabId !== parsed.data.tabId &&
      attempt.status === 'in_progress'
  )

  await supabaseAdmin
    .from('proctored_attempts')
    .update({
      lastHeartbeatAt: now.toISOString(),
      updatedAt: now.toISOString(),
    })
    .eq('id', attemptId)
    .eq('userId', session.user.id)

  return NextResponse.json({
    serverTime: now.toISOString(),
    endsAt: attempt.endsAt,
    expired,
    duplicateTab,
    status: attempt.status,
    violationCount: attempt.violationCount,
    maxViolations: attempt.maxViolations,
  })
}
