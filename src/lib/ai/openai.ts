import OpenAI from 'openai'
import {
  ATS_SKILL_DICTIONARY,
  computeRealAtsScore,
  extractSkillsFromText,
  textMatchesAtsTerm,
} from '@/lib/ats-score'

function getOpenAIClient() {
  return new OpenAI({
    apiKey: process.env.OPENAI_API_KEY || 'dummy-key-for-build',
  })
}

export const openai = getOpenAIClient()

export const AI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini'

export type ChatMode = 'auto' | 'analyze_jd' | 'rewrite_bullets' | 'cover_letter' | 'interview_prep'

export interface NormalizedProfile {
  personalInfo?: {
    fullName?: string | null
    currentRole?: string | null
    headline?: string | null
    summary?: string | null
    location?: string | null
    email?: string | null
    linkedinUrl?: string | null
    githubUrl?: string | null
    portfolioUrl?: string | null
  } | null
  experiences?: Array<{
    role?: string | null
    company?: string | null
    location?: string | null
    startDate?: string | null
    endDate?: string | null
    isCurrent?: boolean
    responsibilities?: string | null
    achievements?: string | null
    impact?: string | null
    technologies?: string[] | null
  }>
  projects?: Array<{
    name?: string | null
    description?: string | null
    problemSolved?: string | null
    techStack?: string[] | string | null
    highlights?: string[] | null
    url?: string | null
    githubUrl?: string | null
  }>
  skills?: Array<{
    name?: string | null
    category?: string | null
    proficiency?: string | null
  }>
  educations?: Array<{
    degree?: string | null
    branch?: string | null
    institution?: string | null
    cgpa?: number | null
    percentage?: number | null
    startDate?: string | null
    endDate?: string | null
  }>
  certifications?: Array<{
    name?: string | null
    issuer?: string | null
  }>
  achievements?: Array<{
    title?: string | null
    description?: string | null
    type?: string | null
  }>
  publications?: Array<{
    title?: string | null
    journal?: string | null
    conference?: string | null
  }>
  volunteerExp?: Array<{
    role?: string | null
    organization?: string | null
    description?: string | null
  }>
}

export interface AttachedJdContext {
  id?: string
  title?: string | null
  company?: string | null
  rawText: string
}

/**
 * Analyze a job description and extract structured information
 */
export async function analyzeJobDescription(jdText: string) {
  const response = await getOpenAIClient().chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are an expert HR analyst and ATS specialist. Analyze the provided job description and extract key information in a structured format.`,
      },
      {
        role: 'user',
        content: `Analyze this job description and return a JSON object:\n\n${jdText}`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.2,
  })

  const content = response.choices[0].message.content
  if (!content) throw new Error('No response from AI')

  return JSON.parse(content) as {
    company: string
    role: string
    seniority: string
    requiredSkills: string[]
    preferredSkills: string[]
    responsibilities: string[]
    education: string
    experience: string
    atsKeywords: string[]
    softSkills: string[]
    location: string
    salary?: string
    industry: string
    summary: string
  }
}

/**
 * Extract skills and keywords from a text description (project/experience)
 */
export async function extractFromDescription(text: string, context: string) {
  const response = await getOpenAIClient().chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are a resume expert. Extract relevant information from ${context} descriptions to help create compelling resume bullets.`,
      },
      {
        role: 'user',
        content: `Extract from this ${context} description:\n\n${text}\n\nReturn JSON with: skills, technologies, keywords, responsibilities, achievements, resumeBullets (3-5 strong impact-driven bullets), atsKeywords, summary, businessImpact`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.3,
  })

  return JSON.parse(response.choices[0].message.content ?? '{}')
}

/**
 * Rewrite a resume bullet point to be more impactful
 */
export async function rewriteBullet(
  bullet: string,
  context: { role?: string; company?: string; jdKeywords?: string[] }
) {
  const response = await getOpenAIClient().chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are a professional resume writer. Rewrite bullet points to be more impactful using strong action verbs, quantified metrics, and ATS-friendly keywords. Keep them concise (1-2 lines max).`,
      },
      {
        role: 'user',
        content: `Rewrite this bullet point${context.role ? ` for a ${context.role} role` : ''}${context.jdKeywords?.length ? ` incorporating these keywords: ${context.jdKeywords.join(', ')}` : ''}:

"${bullet}"

Return 3 versions in JSON: { versions: [{ bullet: string, improvement: string }] }`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.5,
  })

  return JSON.parse(response.choices[0].message.content ?? '{}')
}

/**
 * Generate a complete resume from profile data and JD analysis
 */
export async function generateResumeContent(
  profile: Record<string, unknown>,
  jdAnalysis: Record<string, unknown>,
  options: { targetRole: string; template: string }
) {
  const response = await getOpenAIClient().chat.completions.create({
    model: AI_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are an expert resume writer and ATS optimization specialist. Generate a complete, highly optimized resume based on the user's profile and the target job description. 
        
Prioritize:
1. Matching skills and keywords from the JD
2. Quantified achievements and impact metrics
3. Strong action verbs
4. ATS-optimized formatting
5. Relevant experience ordering`,
      },
      {
        role: 'user',
        content: `Generate a resume for the "${options.targetRole}" role.

Profile: ${JSON.stringify(profile)}

Job Description Analysis: ${JSON.stringify(jdAnalysis)}

Return a complete JSON resume with: summary, skills (categorized), experience (selected and ordered), projects (selected and ordered), education, certifications, achievements, atsScore (0-100), matchingSkills, missingSkills, improvements`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.3,
    max_tokens: 4000,
  })

  return JSON.parse(response.choices[0].message.content ?? '{}')
}

/**
 * Generate streaming AI chat response with intelligent JD-aware fallback
 */
export async function* streamChatResponse(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  systemPrompt?: string,
  userProfile?: NormalizedProfile | null,
  options?: {
    jdContext?: AttachedJdContext | null
    mode?: ChatMode
    signal?: AbortSignal
  }
): AsyncGenerator<string> {
  const apiKey = process.env.OPENAI_API_KEY?.trim()
  const hasRealKey = Boolean(apiKey && !/dummy|your|xxx/i.test(apiKey))

  if (hasRealKey) {
    try {
      const client = getOpenAIClient()
      const stream = await client.chat.completions.create(
        {
          model: AI_MODEL,
          messages: [
            {
              role: 'system',
              content:
                systemPrompt ??
                `You are PadiCV, an intelligent AI resume architect and career coach. Read the user's full job description and saved profile carefully, answer their exact requirements directly, and ask for approval before generating tailored resumes.`,
            },
            ...messages,
          ],
          stream: true,
          temperature: 0.45,
          max_tokens: 2000,
        },
        options?.signal ? { signal: options.signal } : undefined
      )

      let yieldedAny = false
      for await (const chunk of stream) {
        if (options?.signal?.aborted) return
        const delta = chunk.choices[0]?.delta?.content
        if (delta) {
          yieldedAny = true
          yield delta
        }
      }
      if (yieldedAny) return
    } catch (error) {
      if (options?.signal?.aborted) return
      console.warn('[AI Service] OpenAI error, switching to smart local JD & profile analyzer:', error instanceof Error ? error.message : error)
    }
  }

  const fallbackText = buildSmartLocalResponse(
    messages,
    userProfile ?? null,
    options?.jdContext ?? null,
    options?.mode ?? 'auto'
  )

  // Stream smoothly in small chunks
  const tokens = fallbackText.match(/\S+\s*/g) ?? [fallbackText]
  for (let i = 0; i < tokens.length; i += 2) {
    if (options?.signal?.aborted) return
    yield tokens.slice(i, i + 2).join('')
    await new Promise((resolve) => setTimeout(resolve, 18))
  }
}

// ==================== SMART LOCAL JD PARSER & MATCHER ====================

function extractJdDetails(jdText: string, explicitTitle?: string | null, explicitCompany?: string | null) {
  const textLower = jdText.toLowerCase()
  const lines = jdText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)

  // Extract role title
  let role = explicitTitle?.trim() || ''
  if (!role) {
    const rolePatterns = [
      /(?:job title|position|role)\s*[:\-]\s*([^\n,|]{3,60})/i,
      /(?:hiring|looking for|seeking)\s+(?:a|an)\s+([^\n.,|]{3,55}?)(?:\s+to\b|\s+with\b|\s+at\b|\s+who\b|$)/i,
    ]
    for (const pattern of rolePatterns) {
      const m = jdText.match(pattern)
      if (m?.[1]) {
        role = m[1].trim()
        break
      }
    }
  }
  if (!role && lines.length > 0 && lines[0].length <= 65 && !lines[0].endsWith('.')) {
    role = lines[0].replace(/^#+\s*/, '').trim()
  }
  if (!role) {
    if (textLower.includes('full stack') || textLower.includes('fullstack')) role = 'Full Stack Engineer'
    else if (textLower.includes('frontend') || textLower.includes('front-end')) role = 'Frontend Engineer'
    else if (textLower.includes('backend') || textLower.includes('back-end')) role = 'Backend Engineer'
    else if (textLower.includes('devops') || textLower.includes('site reliability') || textLower.includes('sre')) role = 'DevOps / Cloud Engineer'
    else if (textLower.includes('data scientist')) role = 'Data Scientist'
    else if (textLower.includes('data engineer')) role = 'Data Engineer'
    else if (textLower.includes('machine learning') || textLower.includes('ml engineer')) role = 'ML / AI Engineer'
    else if (textLower.includes('product manager')) role = 'Product Manager'
    else if (textLower.includes('ui/ux') || textLower.includes('product designer')) role = 'UI/UX Designer'
    else if (textLower.includes('mobile') || textLower.includes('android') || textLower.includes('ios')) role = 'Mobile Engineer'
    else role = 'Software Engineer'
  }

  // Extract company name
  let company = explicitCompany?.trim() || ''
  if (!company) {
    const companyPatterns = [
      /(?:company|organization|employer)\s*[:\-]\s*([^\n,|]{2,45})/i,
      /(?:at|join)\s+([A-Z][A-Za-z0-9&. -]{1,35}?)(?:\s+we\b|\s+as\b|[.,\n]|$)/,
    ]
    for (const pattern of companyPatterns) {
      const m = jdText.match(pattern)
      if (m?.[1] && !/^(our|the|a|an|this|google|team)$/i.test(m[1].trim())) {
        company = m[1].trim()
        break
      }
    }
  }

  // Extract years of experience
  const expMatch = jdText.match(/(\d+\s*(?:\+|to|-)\s*\d*|\d+\+?)\s*(?:years?|yrs?)(?:\s+of)?\s+(?:relevant\s+|professional\s+|industry\s+)?experience/i)
  const experienceReq = expMatch ? expMatch[0].trim() : null

  // Extract education requirement
  const eduMatch = jdText.match(/(?:bachelor'?s?|master'?s?|ph\.?d\.?|b\.?\s*tech|m\.?\s*tech|b\.?\s*s\.?|m\.?\s*s\.?|degree)\s+(?:in\s+[^\n.,;]{3,50})?/i)
  const educationReq = eduMatch ? eduMatch[0].trim() : null

  // Extract skills mentioned in JD using shared ATS dictionary
  const skillsFound = extractSkillsFromText(jdText)

  // Extract key responsibility/requirement bullets
  const requirements = lines
    .filter((l) => /^([-•*]|\d+\.)\s+/.test(l) && l.length > 18 && l.length < 220)
    .map((l) => l.replace(/^([-•*]|\d+\.)\s+/, '').trim())
    .slice(0, 6)

  return { role, company, experienceReq, educationReq, skillsFound, requirements }
}

function isLikelyJobDescription(text: string): boolean {
  const lower = text.toLowerCase()
  const keywords = [
    'responsibilities',
    'requirements',
    'qualifications',
    'what you will do',
    'what we are looking for',
    'about the role',
    'job description',
    'must have',
    'nice to have',
    'years of experience',
    'preferred qualifications',
    'skills required',
    'tech stack',
    'you will',
    'we are looking for',
  ]
  const hits = keywords.filter((k) => lower.includes(k)).length
  return hits >= 2 || (text.length >= 280 && hits >= 1)
}

function buildSmartLocalResponse(
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>,
  profile: NormalizedProfile | null,
  jdContext: AttachedJdContext | null,
  mode: ChatMode
): string {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')?.content?.trim() ?? ''
  const lastLower = lastUserMsg.toLowerCase()

  // Find JD text: prefer explicitly attached JD, otherwise detect pasted JD in current or prior user messages
  const priorJdMsg = [...messages]
    .reverse()
    .find((m) => m.role === 'user' && isLikelyJobDescription(m.content))?.content

  const effectiveJdText = jdContext?.rawText?.trim() || priorJdMsg || ''
  const hasJd = effectiveJdText.length > 0

  const profileName = profile?.personalInfo?.fullName?.trim() || 'there'
  const profileSkills = (profile?.skills ?? [])
    .map((s) => s.name?.trim() || '')
    .filter(Boolean)
  const projects = profile?.projects ?? []
  const experiences = profile?.experiences ?? []
  const educations = profile?.educations ?? []

  // Simple greetings with no JD
  const isGreeting = /^(hi|hello|hey|good morning|good afternoon|good evening|hlo|yo|namaste)[!.?\s]*$/i.test(lastUserMsg)
  if (isGreeting && !hasJd && mode === 'auto') {
    return `Hi **${profileName}**! 👋 I'm ready to help you tailor your resume using your saved profile (${profileSkills.length} skills, ${projects.length} projects, ${experiences.length} experience entries).

Here's what you can do right now:
- **Paste a Job Description** — I'll extract requirements, compare them against your profile, calculate your ATS match, and highlight missing skills.
- **Attach a Saved JD** — Click the **Saved JDs** button in the input bar to pull in any JD you saved earlier.
- **Rewrite Bullets** — Paste any resume bullet point and tell me your target role.
- **Interview Prep or Cover Letter** — Switch the mode chip below to get focused prep for your target role.`
  }

  // Compute exact real ATS score using the shared engine (same score in Chat & Resumes!)
  const jdSource = hasJd ? effectiveJdText : lastUserMsg
  const jd = extractJdDetails(jdSource, jdContext?.title, jdContext?.company)

  const atsResult = computeRealAtsScore(
    {
      skills: profile?.skills ?? [],
      projects,
      experiences,
      educations,
      certifications: profile?.certifications ?? [],
    },
    hasJd ? effectiveJdText : lastUserMsg
  )
  const { matchedSkills, missingSkills, score: atsScore } = atsResult

  // Rank user projects by overlap with JD skills
  const rankedProjects = projects
    .map((p) => {
      const pStack = Array.isArray(p.techStack) ? p.techStack.join(' ') : p.techStack ?? ''
      const pText = `${p.name ?? ''} ${p.description ?? ''} ${p.problemSolved ?? ''} ${pStack}`.toLowerCase()
      const matchedInProject = jd.skillsFound.filter((skill) => {
        const entry = ATS_SKILL_DICTIONARY.find((d) => d.label === skill)
        return entry
          ? entry.aliases.some((a) => textMatchesAtsTerm(pText, a))
          : textMatchesAtsTerm(pText, skill)
      })
      return { project: p, score: matchedInProject.length, matchedInProject }
    })
    .sort((a, b) => b.score - a.score)

  // Intent: Missing skills / gap analysis
  if (lastLower.includes('missing') || lastLower.includes('gap') || lastLower.includes('lack')) {
    if (!hasJd && jd.skillsFound.length === 0) {
      return `I need a **job description** or specific **target role & skills** to check your exact skill gaps.

Please paste the JD here (or click **Saved JDs** below) and I'll compare every requirement against your **${profileSkills.length} saved skills** and **${projects.length} projects**.`
    }
    return `### Skill Gap Analysis — ${jd.role}${jd.company ? ` at ${jd.company}` : ''}

**Estimated ATS Match:** **${atsScore}%**

| Category | Skills |
| --- | --- |
| **Matched in Your Profile (${matchedSkills.length})** | ${matchedSkills.length > 0 ? matchedSkills.map((s) => `\`${s}\``).join(', ') : 'None detected yet — consider adding core skills to your Profile'} |
| **Missing / Needs Emphasis (${missingSkills.length})** | ${missingSkills.length > 0 ? missingSkills.map((s) => `\`${s}\``).join(', ') : 'Great coverage across all detected JD skills!'} |

#### Recommended Next Steps
${missingSkills.length > 0 ? missingSkills.slice(0, 4).map((s) => `- **${s}**: If you have used it in any project or coursework, add it to **Profile → Skills** and mention it in a quantified bullet point.`).join('\n') : '- Quantify your impact metrics (latency, conversion, users, revenue) in your top experience and project bullets.'}
- Would you like me to draft updated bullet points or generate a tailored **${jd.role}** resume now?`
  }

  // Intent: Bullet rewrite
  if (mode === 'rewrite_bullets' || lastLower.includes('rewrite') || lastLower.includes('improve this bullet') || lastLower.includes('better bullet')) {
    const cleaned = lastUserMsg.replace(/^(please\s+)?(rewrite|improve)\s+(this\s+)?(resume\s+)?bullet(s| point)?\s*[:\-]?\s*/i, '').trim()
    const kwHint = (missingSkills.length > 0 ? missingSkills : jd.skillsFound).slice(0, 3)
    const kwSuffix = kwHint.length > 0 ? ` using ${kwHint.join(', ')}` : ''
    return `### Stronger Resume Bullet Options${jd.role ? ` (${jd.role})` : ''}

> **Original:** ${cleaned || 'Provide a bullet point so I can tailor it directly.'}

1. **Impact-Led:** Engineered and shipped ${cleaned ? cleaned.toLowerCase().replace(/\.$/, '') : 'key features'}${kwSuffix}, improving overall reliability and reducing turnaround time by **[X]%**.
2. **Metric-Focused:** Led end-to-end delivery of ${cleaned ? cleaned.toLowerCase().replace(/\.$/, '') : 'the core module'}, serving **[X]+ users** and boosting efficiency by **[Y]%**.
3. **ATS-Optimized:** Architected scalable ${jd.role.toLowerCase()} workflows${kwSuffix}, accelerating deployment velocity and maintaining **99.9% uptime**.

*Tip: Replace \`[X]\` / \`[Y]\` with your exact numbers. Paste another bullet or attach a JD for sharper keyword matching.*`
  }

  // Intent: Cover letter
  if (mode === 'cover_letter' || lastLower.includes('cover letter')) {
    const topProj = rankedProjects[0]?.project?.name
    const topSkills = (matchedSkills.length > 0 ? matchedSkills : profileSkills).slice(0, 5).join(', ')
    return `### Tailored Cover Letter Draft — ${jd.role}${jd.company ? ` at ${jd.company}` : ''}

Dear Hiring Manager${jd.company ? ` at ${jd.company}` : ''},

I am excited to apply for the **${jd.role}** position${jd.company ? ` at ${jd.company}` : ''}. With hands-on experience in ${topSkills || 'modern software engineering'}${topProj ? `, including building **${topProj}**` : ''}, I bring a strong track record of turning requirements into reliable, high-impact solutions.

${jd.requirements.length > 0 ? `Your focus on **${jd.requirements[0].slice(0, 90)}** aligns closely with my background. ` : ''}I thrive in collaborative environments where quality, ownership, and measurable outcomes matter.

I would welcome the opportunity to discuss how my skills and projects can contribute to your team. Thank you for your time and consideration.

Sincerely,  
**${profile?.personalInfo?.fullName || 'Your Name'}**`
  }

  // Intent: Interview prep
  if (mode === 'interview_prep' || lastLower.includes('interview')) {
    const focusTopics = (jd.skillsFound.length > 0 ? jd.skillsFound : profileSkills).slice(0, 5)
    return `### Interview Prep Plan — ${jd.role}${jd.company ? ` at ${jd.company}` : ''}

#### Technical Focus Areas
${focusTopics.length > 0 ? focusTopics.map((s) => `- **${s}**: Be ready to explain trade-offs, performance bottlenecks, and one real project where you used it.`).join('\n') : '- Core data structures, system design fundamentals, and deep dives into your top 2 projects.'}

#### Likely Questions for This Role
1. Walk me through **${rankedProjects[0]?.project?.name || 'your most challenging project'}** — what architectural decisions did you make and why?
2. How do you handle debugging, testing, and reliability in production?
${missingSkills.length > 0 ? `3. How would you ramp up quickly on **${missingSkills.slice(0, 2).join(' and ')}**?` : '3. Tell me about a time you improved a system or process measurably.'}

Ask me to run a mock question on any of these topics!`
  }

  // Default: Full JD Reading & Tailoring Proposal (when JD is attached/pasted OR user requests a resume)
  const topProjects = rankedProjects.slice(0, 3)
  const projectBlock =
    topProjects.length > 0
      ? topProjects
          .map((item, idx) => {
            const p = item.project
            const stack = Array.isArray(p.techStack) ? p.techStack.join(', ') : p.techStack || 'Not specified'
            const matchNote =
              item.matchedInProject.length > 0
                ? `Matches JD keywords: ${item.matchedInProject.map((k) => `\`${k}\``).join(', ')}`
                : 'General technical project — highlight measurable outcomes'
            return `**${idx + 1}. ${p.name || 'Untitled Project'}**\n   - **Stack:** ${stack}\n   - **JD Relevance:** ${matchNote}`
          })
          .join('\n\n')
      : '*No projects saved in your profile yet. Add 2–3 projects in **Profile → Projects** to boost your ATS match.*'

  const expBlock =
    experiences.length > 0
      ? experiences
          .slice(0, 3)
          .map((e) => `- **${e.role || 'Role'}** at **${e.company || 'Company'}** — prioritize bullets aligning with ${jd.role} impact metrics.`)
          .join('\n')
      : '- No work experience saved yet — emphasize projects, internships, and coursework.'

  const proposalPayload = JSON.stringify({
    targetRole: jd.role,
    selectedProjects: topProjects.map((t) => t.project.name).filter(Boolean),
    selectedSkills: (matchedSkills.length > 0 ? matchedSkills : profileSkills).slice(0, 12),
    atsScore,
  })

  return `### JD Analysis & Resume Tailoring — ${jd.role}${jd.company ? ` at ${jd.company}` : ''}

${hasJd ? `I read the **${jd.role}** job description${jd.company ? ` for **${jd.company}**` : ''} (${effectiveJdText.split(/\s+/).length} words) and matched it against your saved profile.` : `I analyzed your request for **${jd.role}** against your saved profile. For the sharpest keyword breakdown, paste the full job description or pick one from **Saved JDs**.`}

#### 1. Key JD Requirements Extracted
- **Role:** ${jd.role}${jd.company ? ` · **Company:** ${jd.company}` : ''}
${jd.experienceReq ? `- **Experience:** ${jd.experienceReq}` : ''}
${jd.educationReq ? `- **Education:** ${jd.educationReq}` : ''}
${jd.requirements.length > 0 ? jd.requirements.slice(0, 4).map((r) => `- ${r}`).join('\n') : '- Paste the full bulleted requirements section for line-by-line matching.'}

---

#### 2. ATS Match Breakdown — **${atsScore}% Match**

| Status | Skills & Keywords |
| --- | --- |
| **Matched (${matchedSkills.length})** | ${matchedSkills.length > 0 ? matchedSkills.map((s) => `\`${s}\``).join(', ') : (profileSkills.length > 0 ? profileSkills.slice(0, 8).map((s) => `\`${s}\``).join(', ') : 'Add skills in Profile')} |
| **Missing (${missingSkills.length})** | ${missingSkills.length > 0 ? missingSkills.map((s) => `\`${s}\``).join(', ') : 'No major skill gaps detected'} |

---

#### 3. Top Matching Projects from Your Profile
${projectBlock}

---

#### 4. Experience Positioning
${expBlock}

---

#### Ready to Create Your Tailored Resume?
Review the selection above. Click below to generate a tailored **${jd.role}** resume using your matched projects and skills, or reply with adjustments (e.g. *"emphasize backend"*, *"rewrite my summary"*, or *"missing skills"*).

\`\`\`create_resume_proposal:${proposalPayload}
\`\`\``
}
