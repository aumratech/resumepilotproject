import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import {
  getCareerDashboardDataAction,
  getProjectRecommendationsAction,
} from '@/server/actions/copilot-phase3.actions'
import { ProgressClient } from './_components/progress-client'

export const dynamic = 'force-dynamic'

export default async function CareerProgressPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const [ctx, dash, projects] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getCareerDashboardDataAction(),
    getProjectRecommendationsAction(),
  ])

  return (
    <ProgressClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      defaultLanguage={ctx.preferences.preferredLanguage}
      metrics={dash.metrics}
      initialProjects={projects}
    />
  )
}
