import { ATS_SKILL_DICTIONARY, extractSkillsFromText, textMatchesAtsTerm } from '@/lib/ats-score'
import { COMPATIBILITY_WEIGHTS } from './config'

export interface ProfileSnapshot {
  userId: string
  fullName: string | null
  headline: string | null
  summary: string | null
  skills: Array<{ name: string; proficiency: string; category: string; source: string }>
  projects: Array<{
    id?: string
    name: string
    description: string
    techStack: string[]
    problemSolved?: string
    impact?: string
  }>
  experiences: Array<{
    role: string
    company: string
    responsibilities: string
    achievements: string
    technologies: string[]
    isInternship?: boolean
  }>
  educations: Array<{
    institution: string
    degree: string | null
    branch: string | null
    cgpa: number | null
  }>
  certifications: Array<{ name: string; issuer: string }>
}

export interface DimensionScore {
  label: string
  score: number | null
  weight: number
  adjustedWeight: number
  evidence: string[]
}

export interface SkillClassification {
  skill: string
  category: 'strong' | 'intermediate' | 'needs_improvement' | 'missing' | 'recommended'
  status: 'matched' | 'partial' | 'missing'
  currentProficiency: string
  requiredProficiency: string
  importance: 'Mandatory' | 'Preferred' | 'Bonus'
  evidence: string
  sourceStatus: 'found' | 'missing_from_resume' | 'confirmed_missing'
}

export interface CompatibilityReport {
  overallScore: number
  disclaimer: string
  dimensions: {
    technicalSkills: DimensionScore
    experience: DimensionScore
    projectRelevance: DimensionScore
    education: DimensionScore
    keywordCoverage: DimensionScore
  }
  matchedSkills: SkillClassification[]
  partialSkills: SkillClassification[]
  missingSkills: SkillClassification[]
  allSkills: SkillClassification[]
}

function proficiencyRank(prof?: string): number {
  const p = (prof ?? '').toUpperCase()
  if (p === 'EXPERT') return 4
  if (p === 'ADVANCED') return 3
  if (p === 'INTERMEDIATE') return 2
  if (p === 'BEGINNER') return 1
  return 0
}

function extractYearsRequired(jdText: string): number | null {
  const match = jdText.match(/(\d{1,2})\s*(?:\+|to\s*\d{1,2})?\s*years?\s+(?:of\s+)?experience/i)
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) && n >= 0 && n <= 25 ? n : null
}

function extractDegreeMention(jdText: string): string | null {
  const m = jdText.match(
    /\b(b\.?tech|b\.?e\.?|bachelor'?s?|m\.?tech|m\.?s\.?|master'?s?|mba|ph\.?d|b\.?sc|m\.?sc|bca|mca|computer science|engineering)\b/i
  )
  return m ? m[0] : null
}

/**
 * Computes a transparent, documented, weighted compatibility score (NOT an official
 * employer ATS score). Redistributes weights cleanly when JD data is unavailable.
 */
export function computeCompatibilityReport(
  profile: ProfileSnapshot,
  jdText: string,
  options?: {
    mandatorySkills?: string[]
    preferredSkills?: string[]
    confirmedMissing?: string[]
    resumeText?: string
  }
): CompatibilityReport {
  const jdLower = jdText.toLowerCase()
  const confirmedSet = new Set((options?.confirmedMissing ?? []).map((s) => s.toLowerCase()))

  const profileSkillMap = new Map<string, ProfileSnapshot['skills'][number]>()
  for (const s of profile.skills) {
    profileSkillMap.set(s.name.toLowerCase(), s)
  }

  const projectText = profile.projects
    .map((p) => `${p.name} ${p.description} ${p.problemSolved ?? ''} ${p.techStack.join(' ')}`)
    .join(' ')
    .toLowerCase()

  const expText = profile.experiences
    .map((e) => `${e.role} ${e.company} ${e.responsibilities} ${e.achievements} ${e.technologies.join(' ')}`)
    .join(' ')
    .toLowerCase()

  const certText = profile.certifications.map((c) => `${c.name} ${c.issuer}`).join(' ').toLowerCase()
  const resumeExtra = (options?.resumeText ?? '').toLowerCase()
  const fullProfileText = [
    ...profile.skills.map((s) => s.name),
    projectText,
    expText,
    certText,
    resumeExtra,
  ]
    .join(' ')
    .toLowerCase()

  // Determine JD skills
  const detectedFromJd = extractSkillsFromText(jdText)
  const mandatoryList = Array.from(
    new Set([...(options?.mandatorySkills ?? []), ...detectedFromJd])
  ).slice(0, 24)
  const preferredSet = new Set((options?.preferredSkills ?? []).map((s) => s.toLowerCase()))

  const allSkills: SkillClassification[] = []
  const matchedSkills: SkillClassification[] = []
  const partialSkills: SkillClassification[] = []
  const missingSkills: SkillClassification[] = []

  for (const skill of mandatoryList) {
    const lower = skill.toLowerCase()
    const importance: SkillClassification['importance'] = preferredSet.has(lower)
      ? 'Preferred'
      : 'Mandatory'

    if (confirmedSet.has(lower)) {
      const item: SkillClassification = {
        skill,
        category: 'missing',
        status: 'missing',
        currentProficiency: 'None (Confirmed)',
        requiredProficiency: importance === 'Mandatory' ? 'Intermediate' : 'Beginner',
        importance,
        evidence: 'Confirmed by you as a skill to learn.',
        sourceStatus: 'confirmed_missing',
      }
      allSkills.push(item)
      missingSkills.push(item)
      continue
    }

    const entry = ATS_SKILL_DICTIONARY.find((d) => d.label.toLowerCase() === lower)
    const aliases = entry?.aliases ?? [lower]

    const explicitSkill = Array.from(profileSkillMap.values()).find(
      (s) =>
        s.name.toLowerCase() === lower ||
        aliases.some((a) => s.name.toLowerCase().includes(a))
    )
    const inProjects = aliases.some((a) => textMatchesAtsTerm(projectText, a))
    const inExperience = aliases.some((a) => textMatchesAtsTerm(expText, a))
    const inCerts = aliases.some((a) => textMatchesAtsTerm(certText, a))

    const evidenceParts: string[] = []
    if (explicitSkill) evidenceParts.push(`Listed in Skills (${explicitSkill.proficiency})`)
    if (inExperience) evidenceParts.push('Used in Work/Internship Experience')
    if (inProjects) evidenceParts.push('Applied in Projects')
    if (inCerts) evidenceParts.push('Backed by Certification')

    const rank = proficiencyRank(explicitSkill?.proficiency)
    const isStrong =
      (explicitSkill && (rank >= 3 || inExperience || inProjects)) ||
      (inExperience && inProjects)
    const isPartial =
      !isStrong && (Boolean(explicitSkill) || inProjects || inExperience || inCerts)

    if (isStrong) {
      const item: SkillClassification = {
        skill,
        category: 'strong',
        status: 'matched',
        currentProficiency: explicitSkill?.proficiency ?? 'Applied',
        requiredProficiency: importance === 'Mandatory' ? 'Intermediate' : 'Beginner',
        importance,
        evidence: evidenceParts.join(' · '),
        sourceStatus: 'found',
      }
      allSkills.push(item)
      matchedSkills.push(item)
    } else if (isPartial) {
      const item: SkillClassification = {
        skill,
        category: explicitSkill && rank === 1 ? 'needs_improvement' : 'intermediate',
        status: 'partial',
        currentProficiency: explicitSkill?.proficiency ?? 'Mentioned',
        requiredProficiency: importance === 'Mandatory' ? 'Intermediate' : 'Beginner',
        importance,
        evidence: evidenceParts.join(' · '),
        sourceStatus: 'found',
      }
      allSkills.push(item)
      partialSkills.push(item)
    } else {
      const item: SkillClassification = {
        skill,
        category: importance === 'Mandatory' ? 'missing' : 'recommended',
        status: 'missing',
        currentProficiency: 'Not found',
        requiredProficiency: importance === 'Mandatory' ? 'Intermediate' : 'Beginner',
        importance,
        evidence: 'Not found in your profile, projects, experience, or resume.',
        sourceStatus: 'missing_from_resume',
      }
      allSkills.push(item)
      missingSkills.push(item)
    }
  }

  // Dimension 1: Technical Skills
  const techScore: number | null =
    allSkills.length > 0
      ? Math.round(
          ((matchedSkills.length + partialSkills.length * 0.55) / allSkills.length) * 100
        )
      : null

  // Dimension 2: Experience Alignment
  const reqYears = extractYearsRequired(jdText)
  const expCount = profile.experiences.length
  const fullTimeCount = profile.experiences.filter((e) => !e.isInternship).length
  const internshipCount = profile.experiences.filter((e) => e.isInternship).length
  let expScore: number | null = null
  const expEvidence: string[] = []
  if (expCount > 0 || reqYears !== null) {
    if (reqYears !== null && reqYears === 0) {
      expScore = expCount > 0 ? 95 : 70
      expEvidence.push('Entry-level role (0+ years requested)')
    } else if (reqYears !== null) {
      const estYears = fullTimeCount * 1.5 + internshipCount * 0.5
      expScore = Math.min(100, Math.round((estYears / reqYears) * 100))
      expEvidence.push(`JD asks for ~${reqYears}+ yrs; profile shows ${fullTimeCount} role(s), ${internshipCount} internship(s)`)
    } else {
      expScore = expCount >= 2 ? 85 : expCount === 1 ? 70 : 30
      expEvidence.push(`${expCount} experience/internship entry(s) on profile`)
    }
  }

  // Dimension 3: Project Relevance
  let projScore: number | null = null
  const projEvidence: string[] = []
  if (profile.projects.length > 0 || allSkills.length > 0) {
    const matchedProjects = profile.projects.filter((p) => {
      const text = `${p.name} ${p.description} ${p.techStack.join(' ')}`.toLowerCase()
      return allSkills.some((s) => {
        const entry = ATS_SKILL_DICTIONARY.find(
          (d) => d.label.toLowerCase() === s.skill.toLowerCase()
        )
        return entry
          ? entry.aliases.some((a) => textMatchesAtsTerm(text, a))
          : textMatchesAtsTerm(text, s.skill)
      })
    })
    if (profile.projects.length === 0) {
      projScore = 15
      projEvidence.push('No projects added to your profile yet')
    } else if (allSkills.length === 0) {
      projScore = Math.min(90, profile.projects.length * 30)
      projEvidence.push(`${profile.projects.length} project(s) available`)
    } else {
      projScore = Math.min(
        100,
        Math.round((matchedProjects.length / Math.max(1, Math.min(profile.projects.length, 3))) * 100)
      )
      projEvidence.push(
        `${matchedProjects.length} of ${profile.projects.length} project(s) match JD skills`
      )
    }
  }

  // Dimension 4: Education Alignment
  const jdDegree = extractDegreeMention(jdText)
  let eduScore: number | null = null
  const eduEvidence: string[] = []
  if (jdDegree || profile.educations.length > 0) {
    if (profile.educations.length > 0) {
      eduScore = jdDegree ? 90 : 85
      const top = profile.educations[0]
      eduEvidence.push(
        [top.degree, top.branch].filter(Boolean).join(' in ') || top.institution
      )
      if (jdDegree) eduEvidence.push(`JD mentions "${jdDegree}"`)
    } else {
      eduScore = 25
      eduEvidence.push(`JD mentions "${jdDegree}"; no education entry on profile`)
    }
  }

  // Dimension 5: Keyword Coverage
  const stopWords = new Set([
    'with', 'that', 'this', 'from', 'have', 'will', 'your', 'about', 'into', 'team',
    'work', 'role', 'years', 'experience', 'ability', 'strong', 'skills', 'using',
    'good', 'must', 'should', 'would', 'their', 'they', 'them', 'been', 'being',
    'more', 'most', 'also', 'such', 'other', 'than', 'then', 'when', 'where', 'which',
  ])
  const rawTokens = jdLower
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w))
  const freq = new Map<string, number>()
  for (const t of rawTokens) freq.set(t, (freq.get(t) ?? 0) + 1)
  const topKeywords = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([word]) => word)
  const coveredKeywords = topKeywords.filter((kw) => textMatchesAtsTerm(fullProfileText, kw))
  const keywordScore: number | null =
    topKeywords.length > 0
      ? Math.round((coveredKeywords.length / topKeywords.length) * 100)
      : null

  // Redistribute weights when any dimension has null score
  const rawDims = {
    technicalSkills: {
      label: 'Technical Skills',
      score: techScore,
      weight: COMPATIBILITY_WEIGHTS.technicalSkills,
      evidence:
        allSkills.length > 0
          ? [`${matchedSkills.length} strong, ${partialSkills.length} partial, ${missingSkills.length} missing`]
          : ['No technical skills detected in JD'],
    },
    experience: {
      label: 'Experience Alignment',
      score: expScore,
      weight: COMPATIBILITY_WEIGHTS.experience,
      evidence: expEvidence.length > 0 ? expEvidence : ['No experience requirement specified'],
    },
    projectRelevance: {
      label: 'Project Relevance',
      score: projScore,
      weight: COMPATIBILITY_WEIGHTS.projectRelevance,
      evidence: projEvidence.length > 0 ? projEvidence : ['No project comparison available'],
    },
    education: {
      label: 'Education Alignment',
      score: eduScore,
      weight: COMPATIBILITY_WEIGHTS.education,
      evidence: eduEvidence.length > 0 ? eduEvidence : ['No education requirement specified'],
    },
    keywordCoverage: {
      label: 'Keyword Coverage',
      score: keywordScore,
      weight: COMPATIBILITY_WEIGHTS.keywordCoverage,
      evidence:
        topKeywords.length > 0
          ? [`${coveredKeywords.length}/${topKeywords.length} recurring JD terms found in profile`]
          : ['Not enough JD text for keyword coverage'],
    },
  }

  const activeWeightSum = Object.values(rawDims).reduce(
    (sum, d) => sum + (d.score !== null ? d.weight : 0),
    0
  )

  const finalize = (d: (typeof rawDims)[keyof typeof rawDims]): DimensionScore => {
    const adjustedWeight =
      d.score !== null && activeWeightSum > 0 ? d.weight / activeWeightSum : 0
    return {
      label: d.label,
      score: d.score,
      weight: Math.round(d.weight * 100),
      adjustedWeight: Math.round(adjustedWeight * 100),
      evidence: d.evidence,
    }
  }

  const dimensions = {
    technicalSkills: finalize(rawDims.technicalSkills),
    experience: finalize(rawDims.experience),
    projectRelevance: finalize(rawDims.projectRelevance),
    education: finalize(rawDims.education),
    keywordCoverage: finalize(rawDims.keywordCoverage),
  }

  const overallScore =
    activeWeightSum > 0
      ? Math.round(
          Object.values(rawDims).reduce(
            (sum, d) => sum + (d.score !== null ? d.score * (d.weight / activeWeightSum) : 0),
            0
          )
        )
      : 0

  return {
    overallScore: Math.max(0, Math.min(100, overallScore)),
    disclaimer:
      'Estimated compatibility score based on weighted profile-to-JD alignment. It is not an official employer ATS score and does not guarantee selection.',
    dimensions,
    matchedSkills,
    partialSkills,
    missingSkills,
    allSkills,
  }
}
