import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getCoachHistoryAction } from '@/server/actions/copilot-phase2.actions'
import { CoachClient } from './_components/coach-client'

export const dynamic = 'force-dynamic'

export default async function CoachPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const [ctx, history] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getCoachHistoryAction(),
  ])

  return (
    <CoachClient
      defaultNativeLanguage={ctx.preferences.nativeLanguage}
      defaultSpeaker={ctx.preferences.speaker}
      initialHistory={history}
    />
  )
}
