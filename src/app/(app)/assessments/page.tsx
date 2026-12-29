import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getAssessmentsHubAction } from '@/server/actions/proctored.actions'
import { AssessmentsHubClient } from './_components/assessments-hub-client'

export const dynamic = 'force-dynamic'

export default async function AssessmentsHubPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const [ctx, hub] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getAssessmentsHubAction(),
  ])

  return (
    <AssessmentsHubClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      defaultLanguage={ctx.preferences.preferredLanguage}
      initialData={hub}
    />
  )
}
