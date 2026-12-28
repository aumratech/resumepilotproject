import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { redirect } from 'next/navigation'
import { ChatInterface, type SavedJdOption, type Chat } from './_components/chat-interface'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'AI Chat' }

export default async function ChatPage({
  searchParams,
}: {
  searchParams?: Promise<{ jdId?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = searchParams ? await searchParams : {}
  const initialJdId = typeof params?.jdId === 'string' ? params.jdId : null

  // Fetch profile, chats (with messages), and saved JDs in parallel
  const [profileRes, chatsRes, jdsRes] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select(`
        *,
        personal_info(*),
        experiences(*),
        projects(*),
        skills(*),
        educations(*),
        certifications(*)
      `)
      .eq('userId', session.user.id)
      .maybeSingle(),
    supabaseAdmin
      .from('chats')
      .select('*, messages(*)')
      .eq('userId', session.user.id)
      .order('updatedAt', { ascending: false })
      .limit(40),
    supabaseAdmin
      .from('job_descriptions')
      .select('id, title, rawText, analyzed, createdAt')
      .eq('userId', session.user.id)
      .order('createdAt', { ascending: false })
      .limit(30),
  ])

  const rawProfile = profileRes.data as Record<string, unknown> | null

  const personalInfo = rawProfile
    ? Array.isArray(rawProfile.personal_info)
      ? (rawProfile.personal_info[0] as Record<string, unknown> | undefined) ?? null
      : (rawProfile.personal_info as Record<string, unknown> | null) ?? null
    : null

  const skills = (rawProfile?.skills as Array<{ name?: string }> | undefined) ?? []
  const experiences =
    (rawProfile?.experiences as Array<{ role?: string; company?: string }> | undefined) ?? []
  const projects =
    (rawProfile?.projects as Array<{ name?: string; techStack?: string[] | string | null }> | undefined) ?? []
  const educations =
    (rawProfile?.educations as Array<{ degree?: string; institution?: string }> | undefined) ?? []

  // Build safe profile summary
  const profileSummary = rawProfile
    ? [
        `Name: ${String(personalInfo?.fullName ?? 'Unknown')}`,
        `Role: ${String(personalInfo?.currentRole ?? personalInfo?.headline ?? 'Not specified')}`,
        `Skills: ${skills.map((s) => s.name).filter(Boolean).join(', ')}`,
        `Experience: ${experiences.map((e) => `${e.role ?? 'Role'} at ${e.company ?? 'Company'}`).join(', ')}`,
        `Projects: ${projects
          .map((p) => {
            const stack = Array.isArray(p.techStack) ? p.techStack.join(', ') : p.techStack || ''
            return stack ? `${p.name ?? 'Project'} (${stack})` : `${p.name ?? 'Project'}`
          })
          .join('; ')}`,
        `Education: ${educations.map((e) => `${e.degree ?? 'Degree'} from ${e.institution ?? 'Institution'}`).join(', ')}`,
      ].join('\n')
    : 'No profile created yet'

  // Ensure messages inside every chat are sorted chronologically
  const chats: Chat[] = ((chatsRes.data ?? []) as Array<Record<string, unknown>>).map((c) => {
    const rawMsgs = Array.isArray(c.messages) ? (c.messages as Array<Record<string, unknown>>) : []
    const sortedMsgs = [...rawMsgs].sort(
      (a, b) => new Date(String(a.createdAt)).getTime() - new Date(String(b.createdAt)).getTime()
    )
    return {
      id: String(c.id),
      userId: String(c.userId),
      title: String(c.title ?? 'New Chat'),
      createdAt: String(c.createdAt ?? new Date().toISOString()),
      updatedAt: String(c.updatedAt ?? new Date().toISOString()),
      messages: sortedMsgs.map((m) => ({
        id: String(m.id),
        chatId: String(m.chatId ?? c.id),
        role: (String(m.role ?? 'USER').toUpperCase() as 'USER' | 'ASSISTANT' | 'SYSTEM'),
        content: String(m.content ?? ''),
        createdAt: String(m.createdAt ?? new Date().toISOString()),
      })),
    }
  })

  const savedJds: SavedJdOption[] = ((jdsRes.data ?? []) as Array<Record<string, unknown>>).map(
    (jd) => {
      const analyzed = jd.analyzed as { company?: string; role?: string } | null | undefined
      return {
        id: String(jd.id),
        title: String(jd.title || analyzed?.role || 'Untitled Role'),
        company: analyzed?.company ?? null,
        rawText: String(jd.rawText ?? ''),
        createdAt: String(jd.createdAt ?? ''),
      }
    }
  )

  return (
    <ChatInterface
      userId={session.user.id}
      chats={chats}
      savedJds={savedJds}
      initialJdId={initialJdId}
      profileSummary={profileSummary}
      profileComplete={Boolean(personalInfo && (skills.length > 0 || projects.length > 0))}
      profileStats={{
        skillsCount: skills.length,
        projectsCount: projects.length,
        experiencesCount: experiences.length,
      }}
    />
  )
}
