import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { loadUserCopilotContext } from '@/lib/sarvam/profile-context'
import { VoiceAssistantClient } from './_components/voice-assistant-client'

export const dynamic = 'force-dynamic'

export default async function VoiceAssistantPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const ctx = await loadUserCopilotContext(session.user.id)

  return (
    <VoiceAssistantClient
      jds={ctx.savedJds.map((j) => ({
        id: j.id,
        title: j.title,
        company: j.company,
        rawText: j.rawText,
      }))}
      defaultLanguage={ctx.preferences.preferredLanguage}
    />
  )
}
