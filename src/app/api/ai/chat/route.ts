import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'
import {
  streamChatResponse,
  type AttachedJdContext,
  type ChatMode,
  type NormalizedProfile,
} from '@/lib/ai/openai'
import { supabaseAdmin } from '@/lib/supabase'

export const maxDuration = 60

const VALID_MODES = new Set<ChatMode>([
  'auto',
  'analyze_jd',
  'rewrite_bullets',
  'cover_letter',
  'interview_prep',
])

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const rawMessages = body?.messages
  const chatId = typeof body?.chatId === 'string' ? body.chatId : undefined
  const jdId = typeof body?.jdId === 'string' ? body.jdId : undefined
  const inlineJdText = typeof body?.jdText === 'string' ? body.jdText.trim() : ''
  const inlineJdTitle = typeof body?.jdTitle === 'string' ? body.jdTitle.trim() : null
  const inlineJdCompany = typeof body?.jdCompany === 'string' ? body.jdCompany.trim() : null
  const mode: ChatMode = VALID_MODES.has(body?.mode) ? body.mode : 'auto'

  if (!rawMessages || !Array.isArray(rawMessages) || rawMessages.length === 0) {
    return NextResponse.json({ error: 'Invalid messages' }, { status: 400 })
  }

  const sanitizedMessages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }> =
    rawMessages
      .filter((m): m is { role: string; content: string } => {
        return Boolean(m && typeof m.content === 'string' && m.content.trim().length > 0)
      })
      .map((m) => {
        const lower = String(m.role ?? 'user').toLowerCase()
        const role: 'user' | 'assistant' | 'system' =
          lower === 'assistant' || lower === 'system' ? lower : 'user'
        return { role, content: m.content.trim() }
      })
      .slice(-24)

  if (sanitizedMessages.length === 0) {
    return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 })
  }

  const startOfMonth = new Date()
  startOfMonth.setDate(1)
  startOfMonth.setHours(0, 0, 0, 0)

  // Fetch subscription, monthly usage, complete profile, and optional saved JD in parallel
  const [subRes, usageRes, profileRes, jdRes] = await Promise.all([
    supabaseAdmin
      .from('user_subscriptions')
      .select('*, plan_packages(*)')
      .eq('userId', session.user.id)
      .maybeSingle(),
    supabaseAdmin
      .from('activity_logs')
      .select('*', { count: 'exact', head: true })
      .eq('userId', session.user.id)
      .eq('type', 'AI_CHAT_GENERATION')
      .gte('createdAt', startOfMonth.toISOString()),
    supabaseAdmin
      .from('profiles')
      .select(`
        *,
        personal_info(*),
        experiences(*),
        projects(*),
        skills(*),
        educations(*),
        certifications(*),
        achievements(*),
        publications(*),
        volunteer_experiences(*)
      `)
      .eq('userId', session.user.id)
      .maybeSingle(),
    jdId
      ? supabaseAdmin
          .from('job_descriptions')
          .select('id, title, rawText, analyzed')
          .eq('id', jdId)
          .eq('userId', session.user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  let userSub = subRes.data

  if (!userSub) {
    const { data: defaultPlan } = await supabaseAdmin
      .from('plan_packages')
      .select('*')
      .eq('isDefault', true)
      .eq('isActive', true)
      .maybeSingle()

    if (defaultPlan) {
      const now = new Date().toISOString()
      const { data: newSub } = await supabaseAdmin
        .from('user_subscriptions')
        .insert({
          id: crypto.randomUUID(),
          userId: session.user.id,
          planPackageId: defaultPlan.id,
          status: 'active',
          billingCycle: 'monthly',
          updatedAt: now,
        })
        .select('*, plan_packages(*)')
        .single()
      userSub = newSub
    }
  }

  const planPackage = (userSub as Record<string, unknown> | null)?.plan_packages as
    | Record<string, unknown>
    | undefined
  const maxAiGenerations =
    ((userSub as Record<string, unknown> | null)?.customMaxAiGenerations as
      | number
      | null
      | undefined) ??
    (planPackage?.maxAiGenerations as number | undefined) ??
    10

  const usedAiCount = usageRes.count

  if (maxAiGenerations !== -1 && (usedAiCount ?? 0) >= maxAiGenerations) {
    return NextResponse.json(
      {
        error: `Monthly AI prompt quota reached (${usedAiCount}/${maxAiGenerations}). Please upgrade your plan on the Pricing page to continue.`,
        quotaExceeded: true,
      },
      { status: 429 }
    )
  }

  const rawProfile = profileRes.data as Record<string, unknown> | null
  const normalizedProfile: NormalizedProfile | null = rawProfile
    ? {
        personalInfo: Array.isArray(rawProfile.personal_info)
          ? (rawProfile.personal_info[0] as NormalizedProfile['personalInfo']) ?? null
          : (rawProfile.personal_info as NormalizedProfile['personalInfo']) ?? null,
        experiences: (rawProfile.experiences as NormalizedProfile['experiences']) ?? [],
        projects: (rawProfile.projects as NormalizedProfile['projects']) ?? [],
        skills: (rawProfile.skills as NormalizedProfile['skills']) ?? [],
        educations: (rawProfile.educations as NormalizedProfile['educations']) ?? [],
        certifications: (rawProfile.certifications as NormalizedProfile['certifications']) ?? [],
        achievements: (rawProfile.achievements as NormalizedProfile['achievements']) ?? [],
        publications: (rawProfile.publications as NormalizedProfile['publications']) ?? [],
        volunteerExp:
          (rawProfile.volunteer_experiences as NormalizedProfile['volunteerExp']) ?? [],
      }
    : null

  // Resolve attached JD context (from saved JD DB record OR inline uploaded/pasted JD)
  let jdContext: AttachedJdContext | null = null
  if (jdRes?.data) {
    const analyzed = (jdRes.data as Record<string, unknown>).analyzed as
      | { company?: string; role?: string }
      | null
      | undefined
    jdContext = {
      id: jdRes.data.id,
      title: jdRes.data.title || analyzed?.role || null,
      company: analyzed?.company || null,
      rawText: jdRes.data.rawText,
    }
  } else if (inlineJdText) {
    jdContext = {
      title: inlineJdTitle,
      company: inlineJdCompany,
      rawText: inlineJdText.slice(0, 12000),
    }
  }

  const formatProjects = (normalizedProfile?.projects ?? [])
    .map((p) => {
      const stack = Array.isArray(p.techStack) ? p.techStack.join(', ') : p.techStack || 'N/A'
      const desc = (p.description || p.problemSolved || '').slice(0, 260)
      return `- ${p.name || 'Untitled'} [Tech: ${stack}]${desc ? `: ${desc}` : ''}`
    })
    .join('\n')

  const formatExperiences = (normalizedProfile?.experiences ?? [])
    .map((e) => {
      const tech = Array.isArray(e.technologies) && e.technologies.length > 0 ? ` [Tech: ${e.technologies.join(', ')}]` : ''
      const details = (e.achievements || e.responsibilities || e.impact || '').slice(0, 260)
      return `- ${e.role || 'Role'} at ${e.company || 'Company'}${tech}${details ? `: ${details}` : ''}`
    })
    .join('\n')

  const formatEducation = (normalizedProfile?.educations ?? [])
    .map((e) => `- ${[e.degree, e.branch].filter(Boolean).join(' in ')} from ${e.institution || 'Institution'}${e.cgpa ? ` (CGPA: ${e.cgpa})` : ''}`)
    .join('\n')

  const formatCerts = (normalizedProfile?.certifications ?? [])
    .map((c) => `- ${c.name}${c.issuer ? ` (${c.issuer})` : ''}`)
    .join('\n')

  const formatAchievements = (normalizedProfile?.achievements ?? [])
    .map((a) => `- ${a.title}${a.description ? `: ${a.description.slice(0, 140)}` : ''}`)
    .join('\n')

  const skillList = (normalizedProfile?.skills ?? []).map((s) => s.name).filter(Boolean).join(', ')

  const modeInstructions: Record<ChatMode, string> = {
    auto: 'Directly address whatever the user asked. If they pasted/attached a job description or asked to build/tailor a resume, perform a thorough JD-vs-profile analysis with honest ATS match score, matched vs missing skills table, ranked projects, and include the resume approval block at the end. For conversational questions, bullet rewrites, cover letters, or interview prep, answer concisely and do NOT force a resume approval block unless they asked to create a resume.',
    analyze_jd: 'Focus on reading every requirement in the job description line by line. Output: (1) Key Requirements & Role Summary, (2) Markdown table comparing Matched Skills vs Missing Skills against the user profile, (3) Honest estimated ATS Match Score (0-100), (4) Top matching projects and experience bullets from the profile, and (5) Concrete tailoring recommendations plus the resume approval block.',
    rewrite_bullets: 'Focus on rewriting the user’s resume bullet points with strong action verbs, quantified metrics, and keywords from the attached JD (if present). Offer 2-3 crisp variations per bullet and explain why each is stronger.',
    cover_letter: 'Write a compelling, tailored, concise cover letter grounded ONLY in the user’s real profile and the attached JD requirements. Avoid clichés and generic filler.',
    interview_prep: 'Provide a targeted interview prep plan based on the JD and user profile: key technical/behavioral topics, specific questions likely to be asked about their projects and any skill gaps, and strong talking points.',
  }

  const systemPrompt = `You are PadiCV, an expert AI resume architect, ATS analyst, and career coach.
Answer accurately, directly, and specifically based on the user's ACTUAL saved profile and the EXACT job description/requirements they provide. Never fabricate experiences, companies, or skills the user does not have. Use clean Markdown (headings, bullet lists, tables, bold, inline code).

=== MODE ===
${modeInstructions[mode]}

=== USER SAVED PROFILE ===
${
  normalizedProfile
    ? `Name: ${normalizedProfile.personalInfo?.fullName ?? 'Candidate'}
Current Role / Headline: ${normalizedProfile.personalInfo?.headline || normalizedProfile.personalInfo?.currentRole || 'Not specified'}
Summary: ${normalizedProfile.personalInfo?.summary || 'Not provided'}
Skills: ${skillList || 'None added yet'}

Experience:
${formatExperiences || '- None added yet'}

Projects:
${formatProjects || '- None added yet'}

Education:
${formatEducation || '- None added yet'}

Certifications:
${formatCerts || '- None added yet'}

Achievements:
${formatAchievements || '- None added yet'}`
    : 'No saved profile yet.'
}

${
  jdContext
    ? `=== ATTACHED JOB DESCRIPTION (READ CAREFULLY) ===
Title: ${jdContext.title || 'Target Role'}
Company: ${jdContext.company || 'Not specified'}
Full JD Text:
"""
${jdContext.rawText.slice(0, 10000)}
"""`
    : '=== NO SEPARATE JD ATTACHED ===\nCheck the conversation messages carefully for any job description or role requirements pasted by the user.'
}

=== RESUME PROPOSAL BLOCK ===
When (and only when) the user has shared a JD or asked to tailor/generate a resume and you are proposing a resume configuration for their approval, end your response with EXACTLY this fenced block (valid single-line JSON):
\`\`\`create_resume_proposal:{"targetRole":"Exact Role Title","selectedProjects":["Project 1","Project 2"],"selectedSkills":["Skill 1","Skill 2"],"atsScore":84}
\`\`\``

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    async start(controller) {
      let fullContent = ''

      try {
        for await (const chunk of streamChatResponse(
          sanitizedMessages,
          systemPrompt,
          normalizedProfile,
          { jdContext, mode, signal: req.signal }
        )) {
          if (req.signal.aborted) break
          fullContent += chunk
          controller.enqueue(encoder.encode(`data: ${JSON.stringify({ content: chunk })}\n\n`))
        }

        // Save assistant message and update chat timestamp if chat belongs to user
        if (chatId && fullContent.trim()) {
          const now = new Date().toISOString()
          const { data: chat } = await supabaseAdmin
            .from('chats')
            .select('id')
            .eq('id', chatId)
            .eq('userId', session.user.id)
            .maybeSingle()

          if (chat) {
            await Promise.all([
              supabaseAdmin.from('messages').insert({
                id: crypto.randomUUID(),
                chatId,
                role: 'ASSISTANT',
                content: fullContent,
                createdAt: now,
              }),
              supabaseAdmin
                .from('chats')
                .update({ updatedAt: now })
                .eq('id', chatId)
                .eq('userId', session.user.id),
              supabaseAdmin.from('activity_logs').insert({
                id: crypto.randomUUID(),
                userId: session.user.id,
                type: 'AI_CHAT_GENERATION',
                metadata: { chatId, jdId: jdContext?.id ?? null, mode },
                createdAt: now,
              }),
            ])
          }
        }

        if (!req.signal.aborted) {
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
        }
        controller.close()
      } catch (error) {
        console.error('Stream error:', error)
        try {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ error: 'Stream failed. Please try again.' })}\n\n`)
          )
          controller.close()
        } catch {
          // Stream already closed by client abort
        }
      }
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
