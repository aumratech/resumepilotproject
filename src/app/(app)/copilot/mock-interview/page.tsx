import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { MockInterviewClient } from './_components/mock-interview-client'

export const dynamic = 'force-dynamic'

export default async function MockInterviewPage({
  searchParams,
}: {
  searchParams: Promise<{ jdId?: string; skill?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const ctx = await loadUserCopilotContext(session.user.id)

  return (
    <MockInterviewClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      resumes={ctx.resumes.map((r) => ({ id: r.id, title: r.title }))}
      initialJdId={params.jdId ?? ctx.savedJds[0]?.id ?? ''}
      initialSkill={params.skill ?? ''}
      defaultLanguage={ctx.preferences.preferredLanguage}
      defaultSpeaker={ctx.preferences.speaker}
    />
  )
}
