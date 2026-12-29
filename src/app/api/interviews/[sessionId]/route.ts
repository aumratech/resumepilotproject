import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

export async function GET(
  _req: Request,
  context: { params: Promise<{ sessionId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { sessionId } = await context.params
  const { data: interview } = await supabaseAdmin
    .from('mock_interviews')
    .select('*, interview_questions(*)')
    .eq('id', sessionId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!interview) {
    return NextResponse.json({ error: 'Interview session not found.' }, { status: 404 })
  }

  const questions = Array.isArray(interview.interview_questions)
    ? [...interview.interview_questions].sort(
        (a: { orderIndex: number }, b: { orderIndex: number }) => a.orderIndex - b.orderIndex
      )
    : []

  return NextResponse.json({
    interview,
    candidateName: session.user.name || session.user.email || 'Candidate',
    questions,
  })
}
