import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getRoadmapsAction } from '@/server/actions/copilot-phase1.actions'
import { RoadmapClient } from './_components/roadmap-client'

export const dynamic = 'force-dynamic'

export default async function RoadmapPage({
  searchParams,
}: {
  searchParams: Promise<{ jdId?: string; skill?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const [ctx, roadmaps] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getRoadmapsAction(),
  ])

  return (
    <RoadmapClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      initialJdId={params.jdId ?? ctx.savedJds[0]?.id ?? ''}
      initialSkill={params.skill ?? ''}
      defaultLanguage={ctx.preferences.preferredLanguage}
      initialRoadmaps={roadmaps}
    />
  )
}
