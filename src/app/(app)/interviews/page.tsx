import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getInterviewReportsAction } from '@/server/actions/copilot-phase2.actions'
import { InterviewsHubClient } from './_components/interviews-hub-client'

export const dynamic = 'force-dynamic'

export default async function InterviewsHubPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const [ctx, reports] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getInterviewReportsAction(),
  ])

  return (
    <InterviewsHubClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      resumes={ctx.resumes.map((r) => ({ id: r.id, title: r.title }))}
      defaultLanguage={ctx.preferences.preferredLanguage}
      history={reports}
    />
  )
}
