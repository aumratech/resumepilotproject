import test from 'node:test'
import assert from 'node:assert/strict'
import { computeCompatibilityReport, type ProfileSnapshot } from '../scoring'
import { computeStreak } from '../progress'

const sampleProfile: ProfileSnapshot = {
  userId: 'u1',
  fullName: 'Asha Rao',
  headline: 'Data Analyst',
  summary: 'Analyst skilled in Python and SQL',
  skills: [
    { name: 'Python', proficiency: 'ADVANCED', category: 'PROGRAMMING_LANGUAGE', source: 'MANUAL' },
    { name: 'SQL', proficiency: 'INTERMEDIATE', category: 'DATABASE', source: 'PROJECT' },
  ],
  projects: [
    {
      name: 'Sales Dashboard',
      description: 'Cleaned sales CSV using Python and Pandas, built SQL queries and dashboard.',
      techStack: ['Python', 'SQL', 'Pandas'],
    },
  ],
  experiences: [
    {
      role: 'Data Analyst Intern',
      company: 'Acme Corp',
      responsibilities: 'Built SQL reports and Python scripts.',
      achievements: 'Automated weekly report.',
      technologies: ['SQL', 'Python'],
      isInternship: true,
    },
  ],
  educations: [
    {
      institution: 'Example University',
      degree: 'B.Tech',
      branch: 'Computer Science',
      cgpa: 8.2,
    },
  ],
  certifications: [],
}

test('computeCompatibilityReport calculates transparent weighted scores and separates matched/missing', () => {
  const jd = `
    Data Analyst role requiring 2+ years of experience and a B.Tech degree.
    Mandatory skills: Python, SQL, Power BI, Docker, Kubernetes.
  `
  const report = computeCompatibilityReport(sampleProfile, jd)

  assert.ok(report.overallScore > 0 && report.overallScore <= 100)
  assert.ok(report.matchedSkills.some((s) => s.skill === 'Python'))
  assert.ok(report.missingSkills.some((s) => s.skill === 'Docker'))
  assert.match(report.disclaimer, /estimated compatibility score/i)

  const totalAdjusted = Object.values(report.dimensions).reduce(
    (sum, d) => sum + d.adjustedWeight,
    0
  )
  assert.ok(totalAdjusted >= 98 && totalAdjusted <= 102)
})

test('computeCompatibilityReport respects user confirmed missing skills', () => {
  const report = computeCompatibilityReport(sampleProfile, 'Looking for Python and SQL skills.', {
    confirmedMissing: ['SQL'],
  })
  const sql = report.missingSkills.find((s) => s.skill === 'SQL')
  assert.ok(sql)
  assert.equal(sql?.sourceStatus, 'confirmed_missing')
})

test('computeStreak counts consecutive active days accurately', () => {
  const today = new Date()
  const d1 = new Date(today)
  d1.setDate(today.getDate() - 1)
  const d2 = new Date(today)
  d2.setDate(today.getDate() - 2)
  const dOld = new Date(today)
  dOld.setDate(today.getDate() - 5)

  assert.equal(
    computeStreak([
      today.toISOString().slice(0, 10),
      d1.toISOString().slice(0, 10),
      d2.toISOString().slice(0, 10),
      dOld.toISOString().slice(0, 10),
    ]),
    3
  )
  assert.equal(computeStreak([]), 0)
})
