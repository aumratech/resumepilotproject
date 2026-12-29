import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { getLatestSkillGapReportAction } from '@/server/actions/copilot-phase1.actions'
import { SkillGapClient } from './_components/skill-gap-client'

export const dynamic = 'force-dynamic'

export default async function SkillGapPage({
  searchParams,
}: {
  searchParams: Promise<{ jdId?: string; tab?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const [ctx, latestReport] = await Promise.all([
    loadUserCopilotContext(session.user.id),
    getLatestSkillGapReportAction(),
  ])

  return (
    <SkillGapClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      resumes={ctx.resumes.map((r) => ({ id: r.id, title: r.title, atsScore: r.atsScore }))}
      initialJdId={params.jdId ?? ctx.savedJds[0]?.id ?? ''}
      initialTab={params.tab ?? 'overview'}
      defaultLanguage={ctx.preferences.preferredLanguage}
      hasExistingReport={Boolean(latestReport)}
    />
  )
}
