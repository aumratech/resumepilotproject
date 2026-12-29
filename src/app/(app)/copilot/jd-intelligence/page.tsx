import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getRecentJdAnalysesAction } from '@/server/actions/copilot-phase1.actions'
import { JdIntelligenceClient } from './_components/jd-intelligence-client'

export const dynamic = 'force-dynamic'

export default async function JdIntelligencePage({
  searchParams,
}: {
  searchParams: Promise<{ jdId?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const [ctx, recent] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getRecentJdAnalysesAction(),
  ])

  return (
    <JdIntelligenceClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      initialJdId={params.jdId ?? ctx.savedJds[0]?.id ?? ''}
      defaultLanguage={ctx.preferences.preferredLanguage}
      recentAnalyses={recent}
    />
  )
}
