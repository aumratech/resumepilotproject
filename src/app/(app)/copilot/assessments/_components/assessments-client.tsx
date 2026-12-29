'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Loader2, Sparkles, CheckCircle2, XCircle, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell } from '@/components/copilot/copilot-page-shell'
import {
  generateSkillAssessmentAction,
  submitSkillAssessmentAction,
} from '@/server/actions/copilot-phase3.actions'
import { cn, formatDate } from '@/lib/utils'

interface Question {
  id: string
  type: 'mcq' | 'short_answer' | 'scenario' | 'sql' | 'coding_concept'
  prompt: string
  options: string[]
  correctIndex: number | null
  rubricKeyPoints: string[]
  explanation: string
  topic: string
}

interface ActiveAssessment {
  id: string
  title: string
  targetSkill: string
  difficulty: string
  questions: Question[]
}

interface AssessmentResult {
  id: string
  percentage: number
  weakTopics: string[]
  nextSteps: string[]
  targetSkill: string
  evaluations: Array<{
    id: string
    prompt: string
    type: string
    topic: string
    userAnswer: string
    isCorrect: boolean
    score: number
    feedback: string
    explanation: string
  }>
}

interface HistoryRow {
  id: string
  percentage: number
  weakTopics: string[]
  createdAt: string
  skill_assessments?: { title?: string; targetSkill?: string; difficulty?: string } | null
}

const ASSESSMENT_TYPES = [
  { id: 'mixed', label: 'Mixed' },
  { id: 'mcq', label: 'Multiple Choice' },
  { id: 'short_answer', label: 'Short Answer' },
  { id: 'scenario', label: 'Scenario-Based' },
  { id: 'sql', label: 'SQL Queries' },
  { id: 'coding_concept', label: 'Coding Concepts' },
]

export function AssessmentsClient({
  initialSkill,
  defaultLanguage,
  initialHistory,
}: {
  initialSkill: string
  defaultLanguage: string
  initialHistory: HistoryRow[]
}) {
  const [skill, setSkill] = useState(initialSkill || 'SQL')
  const [assessmentType, setAssessmentType] = useState('mixed')
  const [difficulty, setDifficulty] = useState('Intermediate')
  const [questionCount, setQuestionCount] = useState(5)
  const [language, setLanguage] = useState(defaultLanguage)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [active, setActive] = useState<ActiveAssessment | null>(null)
  const [answers, setAnswers] = useState<Record<string, string | number>>({})
  const [startedAt, setStartedAt] = useState<number>(0)
  const [result, setResult] = useState<AssessmentResult | null>(null)
  const [history, setHistory] = useState<HistoryRow[]>(initialHistory)

  const handleGenerate = async () => {
    if (!skill.trim()) {
      toast.error('Please enter a target skill.')
      return
    }
    setLoading(true)
    setResult(null)
    setAnswers({})
    try {
      const created = await generateSkillAssessmentAction({
        targetSkill: skill.trim(),
        assessmentType,
        difficulty,
        questionCount,
        language,
      })
      setActive(created)
      setStartedAt(Date.now())
      toast.success('Assessment ready!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate assessment.')
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async () => {
    if (!active) return
    setSubmitting(true)
    try {
      const secs = Math.max(10, Math.round((Date.now() - startedAt) / 1000))
      const res = await submitSkillAssessmentAction({
        assessmentId: active.id,
        answers,
        durationSeconds: secs,
      })
      setResult(res)
      setHistory((prev) => [
        {
          id: res.id,
          percentage: res.percentage,
          weakTopics: res.weakTopics,
          createdAt: new Date().toISOString(),
          skill_assessments: {
            title: active.title,
            targetSkill: active.targetSkill,
            difficulty: active.difficulty,
          },
        },
        ...prev,
      ])
      toast.success(`Assessment scored: ${res.percentage}%`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not grade assessment.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <CopilotPageShell
      title="AI Skill Assessment"
      description="Test your skills with MCQ, SQL, scenario, and conceptual questions. MCQs are checked deterministically; user code is never executed on the server."
      language={language}
      onLanguageChange={setLanguage}
    >
      {/* Generator */}
      <div className="premium-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Skill / Topic</label>
            <input
              type="text"
              value={skill}
              onChange={(e) => setSkill(e.target.value)}
              placeholder="e.g. SQL Joins, Python, React"
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Format</label>
            <select
              value={assessmentType}
              onChange={(e) => setAssessmentType(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              {ASSESSMENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Difficulty</label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
              <option>Advanced</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-foreground">Questions</label>
            <input
              type="number"
              min={3}
              max={10}
              value={questionCount}
              onChange={(e) => setQuestionCount(Number(e.target.value) || 5)}
              className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            <span>{loading ? 'Generating Test...' : 'Start Skill Assessment'}</span>
          </button>
        </div>
      </div>

      {/* Active Assessment */}
      {active && !result && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">{active.title}</h2>
            <span className="text-xs text-muted-foreground">
              {active.questions.length} questions · {active.difficulty}
            </span>
          </div>

          {active.questions.map((q, idx) => (
            <div key={q.id} className="premium-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-semibold text-foreground">
                  {idx + 1}. {q.prompt}
                </p>
                <span className="shrink-0 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground uppercase">
                  {q.topic}
                </span>
              </div>

              {q.type === 'mcq' && q.options.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {q.options.map((opt, oi) => (
                    <button
                      key={oi}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oi }))}
                      className={cn(
                        'rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer',
                        answers[q.id] === oi
                          ? 'border-primary bg-primary text-primary-foreground font-semibold'
                          : 'border-border bg-background text-foreground hover:bg-accent'
                      )}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={String(answers[q.id] ?? '')}
                  onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                  placeholder="Write your explanation or SQL/pseudocode answer (never executed)..."
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground"
                />
              )}
            </div>
          ))}

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
            >
              {submitting && <Loader2 size={15} className="animate-spin" />}
              <span>{submitting ? 'Grading...' : 'Submit Assessment'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Results */}
      {result && (
        <div className="space-y-4">
          <div className="premium-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Assessment Score
              </p>
              <p className="text-4xl font-bold text-foreground">{result.percentage}%</p>
              {result.weakTopics.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  Weak topics: <strong className="text-foreground">{result.weakTopics.join(', ')}</strong>
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {result.weakTopics.length > 0 && (
                <Link
                  href={`/copilot/roadmap?skill=${encodeURIComponent(result.weakTopics.join(', '))}`}
                  className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                >
                  Practice Weak Topics in Roadmap
                </Link>
              )}
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Retry</span>
              </button>
            </div>
          </div>

          {result.evaluations.map((ev, idx) => (
            <div key={ev.id} className="premium-card p-4 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold text-sm text-foreground flex items-start gap-2">
                  {ev.isCorrect ? (
                    <CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle size={16} className="text-red-500 shrink-0 mt-0.5" />
                  )}
                  <span>
                    {idx + 1}. {ev.prompt}
                  </span>
                </p>
                <span className="shrink-0 font-bold text-foreground">{ev.score}/100</span>
              </div>
              <p className="text-muted-foreground">
                <strong className="text-foreground">Your Answer: </strong>
                {ev.userAnswer}
              </p>
              <p className="text-foreground">{ev.feedback}</p>
              {ev.explanation && (
                <p className="rounded-lg bg-muted/40 border border-border p-2.5 text-muted-foreground">
                  {ev.explanation}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Past Assessment Attempts
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {history.map((h) => (
              <div key={h.id} className="premium-card p-4 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-foreground truncate">
                    {h.skill_assessments?.targetSkill || 'Skill Test'}
                  </p>
                  <span className="text-sm font-bold text-foreground">{h.percentage}%</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {h.skill_assessments?.difficulty || ''} · {formatDate(h.createdAt)}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </CopilotPageShell>
  )
}
