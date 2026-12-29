import { supabaseAdmin } from '@/lib/supabase'
import type { ProfileSnapshot } from './scoring'

export interface UserCopilotContext {
  profile: ProfileSnapshot
  savedJds: Array<{
    id: string
    title: string
    company: string | null
    rawText: string
    analyzed: Record<string, unknown> | null
    createdAt: string
  }>
  resumes: Array<{
    id: string
    title: string
    jdId: string | null
    atsScore: number | null
    content: Record<string, unknown> | null
    createdAt: string
  }>
  preferences: {
    preferredLanguage: string
    nativeLanguage: string
    speaker: string
    speechPace: number
    autoPlayAudio: boolean
  }
}

export async function loadUserCopilotContext(userId: string): Promise<UserCopilotContext> {
  const [profileRes, jdsRes, resumesRes, prefsRes] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select(`
        *,
        personal_info(*),
        skills(*),
        projects(*),
        experiences(*),
        internships(*),
        educations(*),
        certifications(*)
      `)
      .eq('userId', userId)
      .maybeSingle(),
    supabaseAdmin
      .from('job_descriptions')
      .select('id, title, rawText, analyzed, createdAt')
      .eq('userId', userId)
      .order('createdAt', { ascending: false })
      .limit(30),
    supabaseAdmin
      .from('resume_versions')
      .select('id, title, jdId, atsScore, content, createdAt')
      .eq('userId', userId)
      .order('createdAt', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('language_preferences')
      .select('preferredLanguage, nativeLanguage, speaker, speechPace, autoPlayAudio')
      .eq('userId', userId)
      .maybeSingle(),
  ])

  const raw = profileRes.data as Record<string, unknown> | null
  const personalInfo = raw
    ? Array.isArray(raw.personal_info)
      ? (raw.personal_info[0] as Record<string, unknown> | undefined)
      : (raw.personal_info as Record<string, unknown> | undefined)
    : undefined

  const experiencesRaw = Array.isArray(raw?.experiences)
    ? (raw.experiences as Array<Record<string, unknown>>)
    : []
  const internshipsRaw = Array.isArray(raw?.internships)
    ? (raw.internships as Array<Record<string, unknown>>)
    : []

  const profile: ProfileSnapshot = {
    userId,
    fullName: (personalInfo?.fullName as string | null) ?? null,
    headline: (personalInfo?.headline as string | null) ?? null,
    summary: (personalInfo?.summary as string | null) ?? null,
    skills: (Array.isArray(raw?.skills) ? (raw.skills as Array<Record<string, unknown>>) : []).map(
      (s) => ({
        name: String(s.name ?? ''),
        proficiency: String(s.proficiency ?? 'INTERMEDIATE'),
        category: String(s.category ?? 'OTHER'),
        source: String(s.source ?? 'MANUAL'),
      })
    ).filter((s) => s.name),
    projects: (
      Array.isArray(raw?.projects) ? (raw.projects as Array<Record<string, unknown>>) : []
    ).map((p) => ({
      id: typeof p.id === 'string' ? p.id : undefined,
      name: String(p.name ?? 'Untitled Project'),
      description: String(p.description ?? ''),
      techStack: Array.isArray(p.techStack)
        ? p.techStack.map(String)
        : typeof p.techStack === 'string' && p.techStack
        ? p.techStack.split(',').map((t) => t.trim()).filter(Boolean)
        : [],
      problemSolved: typeof p.problemSolved === 'string' ? p.problemSolved : undefined,
      impact: typeof p.impact === 'string' ? p.impact : undefined,
    })),
    experiences: [
      ...experiencesRaw.map((e) => ({
        role: String(e.role ?? ''),
        company: String(e.company ?? ''),
        responsibilities: String(e.responsibilities ?? ''),
        achievements: String(e.achievements ?? ''),
        technologies: Array.isArray(e.technologies) ? e.technologies.map(String) : [],
        isInternship: false,
      })),
      ...internshipsRaw.map((e) => ({
        role: String(e.role ?? ''),
        company: String(e.company ?? ''),
        responsibilities: String(e.responsibilities ?? ''),
        achievements: String(e.achievements ?? ''),
        technologies: Array.isArray(e.technologies) ? e.technologies.map(String) : [],
        isInternship: true,
      })),
    ],
    educations: (
      Array.isArray(raw?.educations) ? (raw.educations as Array<Record<string, unknown>>) : []
    ).map((e) => ({
      institution: String(e.institution ?? ''),
      degree: typeof e.degree === 'string' ? e.degree : null,
      branch: typeof e.branch === 'string' ? e.branch : null,
      cgpa: typeof e.cgpa === 'number' ? e.cgpa : null,
    })),
    certifications: (
      Array.isArray(raw?.certifications)
        ? (raw.certifications as Array<Record<string, unknown>>)
        : []
    ).map((c) => ({
      name: String(c.name ?? ''),
      issuer: String(c.issuer ?? ''),
    })),
  }

  const savedJds = (jdsRes.data ?? []).map((jd) => {
    const analyzed = (jd.analyzed as Record<string, unknown> | null) ?? null
    return {
      id: jd.id as string,
      title: String(jd.title || analyzed?.role || 'Untitled Role'),
      company: typeof analyzed?.company === 'string' && analyzed.company ? analyzed.company : null,
      rawText: String(jd.rawText ?? ''),
      analyzed,
      createdAt: String(jd.createdAt ?? ''),
    }
  })

  const resumes = (resumesRes.data ?? []).map((r) => ({
    id: r.id as string,
    title: String(r.title || 'Untitled Resume'),
    jdId: typeof r.jdId === 'string' ? r.jdId : null,
    atsScore: typeof r.atsScore === 'number' ? r.atsScore : null,
    content: (r.content as Record<string, unknown> | null) ?? null,
    createdAt: String(r.createdAt ?? ''),
  }))

  const prefsData = prefsRes.error ? null : prefsRes.data

  return {
    profile,
    savedJds,
    resumes,
    preferences: {
      preferredLanguage: (prefsData?.preferredLanguage as string) || 'en-IN',
      nativeLanguage: (prefsData?.nativeLanguage as string) || 'te-IN',
      speaker: (prefsData?.speaker as string) || 'shubh',
      speechPace: typeof prefsData?.speechPace === 'number' ? prefsData.speechPace : 1.0,
      autoPlayAudio: Boolean(prefsData?.autoPlayAudio),
    },
  }
}

export function formatProfileForPrompt(profile: ProfileSnapshot): string {
  const skills = profile.skills
    .map((s) => `${s.name} (${s.proficiency})`)
    .join(', ')
  const projects = profile.projects
    .map(
      (p) =>
        `- ${p.name} [${p.techStack.join(', ')}]: ${p.description.slice(0, 220)}`
    )
    .join('\n')
  const experiences = profile.experiences
    .map(
      (e) =>
        `- ${e.isInternship ? '[Intern] ' : ''}${e.role} at ${e.company} [${e.technologies.join(
          ', '
        )}]: ${(e.achievements || e.responsibilities).slice(0, 220)}`
    )
    .join('\n')
  const educations = profile.educations
    .map(
      (e) =>
        `- ${[e.degree, e.branch].filter(Boolean).join(' in ')} — ${e.institution}${
          e.cgpa ? ` (CGPA ${e.cgpa})` : ''
        }`
    )
    .join('\n')
  const certs = profile.certifications
    .map((c) => `- ${c.name} (${c.issuer})`)
    .join('\n')

  return `Candidate Profile (ground strictly in this real data; never invent skills or experience):
Role/Headline: ${profile.headline || 'Not specified'}
Summary: ${profile.summary || 'Not provided'}
Skills: ${skills || 'None listed'}
Experience & Internships:
${experiences || '- None listed'}
Projects:
${projects || '- None listed'}
Education:
${educations || '- None listed'}
Certifications:
${certs || '- None listed'}`
}
