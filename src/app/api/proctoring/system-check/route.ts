import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

const schema = z.object({
  entityType: z.enum(['assessment', 'interview']),
  entityId: z.string().min(1),
  checks: z.record(z.string()),
  allMandatoryPassed: z.boolean(),
})

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid system check payload.' }, { status: 400 })
  }

  await supabaseAdmin.from('system_check_results').insert({
    id: crypto.randomUUID(),
    userId: session.user.id,
    entityType: parsed.data.entityType,
    entityId: parsed.data.entityId,
    checks: parsed.data.checks,
    allMandatoryPassed: parsed.data.allMandatoryPassed,
    userAgent: (req.headers.get('user-agent') ?? '').slice(0, 300),
    checkedAt: new Date().toISOString(),
  })

  return NextResponse.json({ ok: true })
}
