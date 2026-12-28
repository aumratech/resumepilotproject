export interface AtsSkillEntry {
  label: string
  aliases: string[]
}

export const ATS_SKILL_DICTIONARY: AtsSkillEntry[] = [
  // Languages
  { label: 'JavaScript', aliases: ['javascript', 'es6', 'ecmascript'] },
  { label: 'TypeScript', aliases: ['typescript'] },
  { label: 'Python', aliases: ['python', 'py'] },
  { label: 'Java', aliases: ['java'] },
  { label: 'C++', aliases: ['c++', 'cpp'] },
  { label: 'C#', aliases: ['c#', 'csharp', '.net', 'dotnet'] },
  { label: 'Go', aliases: ['golang'] },
  { label: 'Rust', aliases: ['rust'] },
  { label: 'PHP', aliases: ['php', 'laravel'] },
  { label: 'Ruby', aliases: ['ruby', 'rails', 'ruby on rails'] },
  { label: 'Kotlin', aliases: ['kotlin'] },
  { label: 'Swift', aliases: ['swift', 'swiftui'] },
  { label: 'SQL', aliases: ['sql', 't-sql', 'pl/sql'] },
  { label: 'R', aliases: ['rstudio'] },
  { label: 'Scala', aliases: ['scala'] },
  { label: 'HTML', aliases: ['html', 'html5'] },
  { label: 'CSS', aliases: ['css', 'css3', 'scss', 'sass'] },
  // Frontend
  { label: 'React', aliases: ['react', 'reactjs', 'react.js'] },
  { label: 'Next.js', aliases: ['next.js', 'nextjs'] },
  { label: 'Vue.js', aliases: ['vue', 'vuejs', 'vue.js', 'nuxt'] },
  { label: 'Angular', aliases: ['angular', 'angularjs'] },
  { label: 'Tailwind CSS', aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
  { label: 'Redux', aliases: ['redux', 'zustand'] },
  { label: 'React Native', aliases: ['react native'] },
  { label: 'Flutter', aliases: ['flutter', 'dart'] },
  { label: 'Webpack', aliases: ['webpack', 'vite', 'rollup'] },
  { label: 'Accessibility (a11y)', aliases: ['accessibility', 'wcag', 'a11y', 'aria'] },
  // Backend & APIs
  { label: 'Node.js', aliases: ['node.js', 'nodejs', 'node js'] },
  { label: 'Express.js', aliases: ['express', 'expressjs', 'express.js'] },
  { label: 'NestJS', aliases: ['nestjs', 'nest.js'] },
  { label: 'Django', aliases: ['django'] },
  { label: 'FastAPI', aliases: ['fastapi'] },
  { label: 'Flask', aliases: ['flask'] },
  { label: 'Spring Boot', aliases: ['spring boot', 'spring'] },
  { label: 'REST APIs', aliases: ['rest', 'restful', 'rest api', 'rest apis', 'api design', 'apis'] },
  { label: 'GraphQL', aliases: ['graphql'] },
  { label: 'gRPC', aliases: ['grpc'] },
  { label: 'Microservices', aliases: ['microservices', 'microservice'] },
  { label: 'WebSockets', aliases: ['websocket', 'websockets', 'socket.io'] },
  { label: 'System Design', aliases: ['system design', 'distributed systems', 'architecture', 'scalability'] },
  // Databases
  { label: 'PostgreSQL', aliases: ['postgresql', 'postgres'] },
  { label: 'MySQL', aliases: ['mysql', 'mariadb'] },
  { label: 'MongoDB', aliases: ['mongodb', 'mongo', 'nosql'] },
  { label: 'Redis', aliases: ['redis', 'caching'] },
  { label: 'Supabase', aliases: ['supabase'] },
  { label: 'Firebase', aliases: ['firebase', 'firestore'] },
  { label: 'Prisma', aliases: ['prisma'] },
  { label: 'DynamoDB', aliases: ['dynamodb'] },
  { label: 'Elasticsearch', aliases: ['elasticsearch', 'opensearch'] },
  { label: 'Snowflake', aliases: ['snowflake'] },
  { label: 'BigQuery', aliases: ['bigquery'] },
  // Cloud & DevOps
  { label: 'AWS', aliases: ['aws', 'amazon web services', 'ec2', 's3', 'lambda', 'eks', 'ecs'] },
  { label: 'Azure', aliases: ['azure', 'microsoft azure'] },
  { label: 'GCP', aliases: ['gcp', 'google cloud', 'cloud run'] },
  { label: 'Docker', aliases: ['docker', 'containerization', 'containers'] },
  { label: 'Kubernetes', aliases: ['kubernetes', 'k8s', 'helm'] },
  { label: 'Terraform', aliases: ['terraform', 'iac', 'infrastructure as code'] },
  { label: 'CI/CD', aliases: ['ci/cd', 'cicd', 'github actions', 'jenkins', 'gitlab ci', 'circleci'] },
  { label: 'Linux', aliases: ['linux', 'unix', 'bash', 'shell scripting'] },
  { label: 'Nginx', aliases: ['nginx'] },
  { label: 'Kafka', aliases: ['kafka', 'rabbitmq', 'message queue', 'event-driven'] },
  { label: 'Observability', aliases: ['prometheus', 'grafana', 'datadog', 'monitoring', 'observability'] },
  // AI / ML / Data
  { label: 'Machine Learning', aliases: ['machine learning', 'ml'] },
  { label: 'Deep Learning', aliases: ['deep learning', 'neural network', 'neural networks'] },
  { label: 'NLP', aliases: ['nlp', 'natural language processing'] },
  { label: 'LLMs / GenAI', aliases: ['llm', 'llms', 'genai', 'generative ai', 'openai', 'langchain', 'rag'] },
  { label: 'PyTorch', aliases: ['pytorch'] },
  { label: 'TensorFlow', aliases: ['tensorflow', 'keras'] },
  { label: 'Scikit-learn', aliases: ['scikit-learn', 'sklearn'] },
  { label: 'Pandas', aliases: ['pandas'] },
  { label: 'NumPy', aliases: ['numpy'] },
  { label: 'Data Analysis', aliases: ['data analysis', 'analytics', 'power bi', 'tableau', 'looker', 'excel'] },
  { label: 'Apache Spark', aliases: ['spark', 'pyspark', 'airflow', 'etl'] },
  // Testing & Tools
  { label: 'Git', aliases: ['git', 'github', 'gitlab', 'version control'] },
  { label: 'Testing', aliases: ['jest', 'cypress', 'playwright', 'unit testing', 'automated testing', 'pytest', 'tdd'] },
  { label: 'Agile / Scrum', aliases: ['agile', 'scrum', 'jira', 'kanban'] },
  { label: 'Security', aliases: ['oauth', 'jwt', 'security', 'owasp', 'encryption', 'rbac'] },
  // Product / Design
  { label: 'Figma', aliases: ['figma', 'ui/ux', 'wireframing', 'prototyping', 'design systems'] },
  { label: 'Product Management', aliases: ['product management', 'roadmap', 'a/b testing', 'stakeholder management', 'kpis', 'okrs'] },
  // Soft Skills
  { label: 'Leadership', aliases: ['leadership', 'mentoring', 'mentor', 'cross-functional'] },
  { label: 'Communication', aliases: ['communication', 'stakeholder', 'collaboration', 'collaborative'] },
  { label: 'Problem Solving', aliases: ['problem solving', 'problem-solving', 'analytical'] },
]

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function textMatchesAtsTerm(haystackLower: string, term: string): boolean {
  const escaped = escapeRegex(term.toLowerCase())
  const re = new RegExp(`(^|[^a-z0-9+#])${escaped}([^a-z0-9+#]|$)`, 'i')
  return re.test(haystackLower)
}

export function extractSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase()
  const found: string[] = []
  for (const entry of ATS_SKILL_DICTIONARY) {
    if (entry.aliases.some((alias) => textMatchesAtsTerm(lower, alias))) {
      found.push(entry.label)
    }
  }
  return found
}

export interface AtsProfileInput {
  skills?: Array<{ name?: string | null } | string>
  projects?: Array<{
    name?: string | null
    description?: string | null
    problemSolved?: string | null
    techStack?: string[] | string | null
  }>
  experiences?: Array<{
    role?: string | null
    company?: string | null
    responsibilities?: string | null
    achievements?: string | null
    technologies?: string[] | null
  }>
  educations?: Array<Record<string, unknown>>
  certifications?: Array<Record<string, unknown>>
}

export interface AtsScoreResult {
  score: number
  jdSkills: string[]
  matchedSkills: string[]
  missingSkills: string[]
}

/**
 * Single deterministic ATS score calculation used across Chat, Resume Creation,
 * Saved JDs, and Resume Views so the score is always real and consistent.
 */
export function computeRealAtsScore(
  profile: AtsProfileInput | null | undefined,
  jdText?: string | null
): AtsScoreResult {
  const profileSkills = (profile?.skills ?? [])
    .map((s) => (typeof s === 'string' ? s : s?.name ?? '').trim())
    .filter(Boolean)
  const profileSkillsLower = profileSkills.map((s) => s.toLowerCase())

  const projects = profile?.projects ?? []
  const experiences = profile?.experiences ?? []
  const educations = profile?.educations ?? []
  const certifications = profile?.certifications ?? []

  const allProfileText = [
    ...profileSkills,
    ...projects.map(
      (p) =>
        `${p.name ?? ''} ${p.description ?? ''} ${p.problemSolved ?? ''} ${
          Array.isArray(p.techStack) ? p.techStack.join(' ') : p.techStack ?? ''
        }`
    ),
    ...experiences.map(
      (e) =>
        `${e.role ?? ''} ${e.company ?? ''} ${e.responsibilities ?? ''} ${
          e.achievements ?? ''
        } ${(e.technologies ?? []).join(' ')}`
    ),
  ]
    .join(' ')
    .toLowerCase()

  const jdSkills = jdText ? extractSkillsFromText(jdText) : []
  const matchedSkills: string[] = []
  const missingSkills: string[] = []

  for (const skill of jdSkills) {
    const entry = ATS_SKILL_DICTIONARY.find((d) => d.label === skill)
    const inProfile =
      profileSkillsLower.some(
        (ps) => ps.includes(skill.toLowerCase()) || skill.toLowerCase().includes(ps)
      ) ||
      (entry
        ? entry.aliases.some((a) => textMatchesAtsTerm(allProfileText, a))
        : textMatchesAtsTerm(allProfileText, skill))

    if (inProfile) matchedSkills.push(skill)
    else missingSkills.push(skill)
  }

  let score = 0
  if (jdSkills.length > 0) {
    const skillRatio = matchedSkills.length / jdSkills.length
    const hasRelevantProject = projects.some((p) => {
      const pText = `${p.name ?? ''} ${p.description ?? ''} ${
        Array.isArray(p.techStack) ? p.techStack.join(' ') : p.techStack ?? ''
      }`.toLowerCase()
      return jdSkills.some((skill) => {
        const entry = ATS_SKILL_DICTIONARY.find((d) => d.label === skill)
        return entry
          ? entry.aliases.some((a) => textMatchesAtsTerm(pText, a))
          : textMatchesAtsTerm(pText, skill)
      })
    })
    const projBonus = hasRelevantProject ? 10 : projects.length > 0 ? 4 : 0
    const expBonus = experiences.length > 0 ? 8 : 0
    const eduBonus = educations.length > 0 ? 4 : 0
    const certBonus = certifications.length > 0 ? 4 : 0
    score = Math.min(96, Math.max(20, Math.round(skillRatio * 70 + projBonus + expBonus + eduBonus + certBonus)))
  } else {
    // Profile-completeness-based baseline score when no JD is attached
    const pts =
      (profileSkills.length >= 6 ? 28 : profileSkills.length * 4) +
      (projects.length >= 2 ? 25 : projects.length * 12) +
      (experiences.length >= 1 ? 22 : 0) +
      (educations.length >= 1 ? 15 : 0) +
      (certifications.length >= 1 ? 6 : 0)
    score = Math.min(96, Math.max(15, pts))
  }

  return { score, jdSkills, matchedSkills, missingSkills }
}
