import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getAssessmentsHistoryAction } from '@/server/actions/copilot-phase3.actions'
import { AssessmentsClient } from './_components/assessments-client'

export const dynamic = 'force-dynamic'

export default async function AssessmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ skill?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const [ctx, history] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getAssessmentsHistoryAction(),
  ])

  return (
    <AssessmentsClient
      initialSkill={params.skill ?? ''}
      defaultLanguage={ctx.preferences.preferredLanguage}
      initialHistory={history}
    />
  )
}
