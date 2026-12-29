'use client'

import { useState } from 'react'
import { Loader2, Sparkles, CheckCircle2, FolderPlus, Flame, Clock, Award, TrendingUp } from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import {
  generateProjectRecommendationsAction,
  confirmAddProjectToProfileAction,
} from '@/server/actions/copilot-phase3.actions'
import { cn } from '@/lib/utils'

interface ProjectPayload {
  title: string
  problemStatement: string
  techStack: string[]
  skillsGained: string[]
  difficulty: string
  estimatedDuration: string
  implementationSteps: string[]
  deliverables: string[]
  datasetSearchTerms: string[]
  interviewQuestions: string[]
}

interface RecommendationRow {
  id: string
  title: string
  status: string
  payload: ProjectPayload
}

export function ProgressClient({
  jds,
  defaultLanguage,
  metrics,
  initialProjects,
}: {
  jds: CopilotJdOption[]
  defaultLanguage: string
  metrics: {
    jobReadinessScore: number
    learningStreak: number
    totalPracticeMinutes: number
    learningProgress: number
    interviewsCompleted: number
    assessmentsCompleted: number
  }
  initialProjects: RecommendationRow[]
}) {
  const [selectedJdId, setSelectedJdId] = useState(jds[0]?.id ?? '')
  const [language, setLanguage] = useState(defaultLanguage)
  const [skillsInput, setSkillsInput] = useState('')
  const [projects, setProjects] = useState<RecommendationRow[]>(initialProjects)
  const [generating, setGenerating] = useState(false)
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const [addingId, setAddingId] = useState<string | null>(null)

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const missingSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const rows = (await generateProjectRecommendationsAction({
        jdId: selectedJdId || null,
        missingSkills,
        language,
      })) as RecommendationRow[]
      setProjects((prev) => [...rows, ...prev])
      toast.success('Generated portfolio project recommendations!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate recommendations.')
    } finally {
      setGenerating(false)
    }
  }

  const handleConfirmAdd = async (id: string) => {
    setAddingId(id)
    try {
      await confirmAddProjectToProfileAction(id)
      setProjects((prev) =>
        prev.map((p) => (p.id === id ? { ...p, status: 'added_to_profile' } : p))
      )
      setConfirmingId(null)
      toast.success('Project added to your PadiCV profile!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add project.')
    } finally {
      setAddingId(null)
    }
  }

  return (
    <CopilotPageShell
      title="Career Progress & Projects"
      description="Track real learning progress and generate portfolio project recommendations to close skill gaps. Projects are never added to your resume until you confirm completion."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={setSelectedJdId}
    >
      {/* Progress Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="premium-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Readiness Score</span>
            <TrendingUp size={14} />
          </div>
          <p className="text-2xl font-bold text-foreground">{metrics.jobReadinessScore}%</p>
        </div>
        <div className="premium-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Learning Streak</span>
            <Flame size={14} />
          </div>
          <p className="text-2xl font-bold text-foreground">{metrics.learningStreak} days</p>
        </div>
        <div className="premium-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Practice Time</span>
            <Clock size={14} />
          </div>
          <p className="text-2xl font-bold text-foreground">{metrics.totalPracticeMinutes} min</p>
        </div>
        <div className="premium-card p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Milestones</span>
            <Award size={14} />
          </div>
          <p className="text-sm font-bold text-foreground mt-1">
            {metrics.interviewsCompleted} interviews · {metrics.assessmentsCompleted} tests
          </p>
        </div>
      </div>

      {/* Project Recommendation Generator */}
      <div className="premium-card p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">AI Project Recommendation Engine</h2>
          <p className="text-xs text-muted-foreground">
            Get buildable portfolio project blueprints with steps, deliverables, dataset search
            terms (no fake URLs), and related interview questions.
          </p>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={skillsInput}
            onChange={(e) => setSkillsInput(e.target.value)}
            placeholder="Missing skills to practice (e.g. SQL, Power BI, FastAPI, Docker)"
            className="flex-1 rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground"
          />
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
          >
            {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            <span>{generating ? 'Designing...' : 'Recommend Projects'}</span>
          </button>
        </div>
      </div>

      {/* Project Cards */}
      {projects.length === 0 ? (
        <div className="premium-card p-10 text-center text-sm text-muted-foreground">
          No project recommendations generated yet. Click <strong>Recommend Projects</strong> above
          to get practical ideas matched to your target role.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {projects.map((rec) => {
            const p = rec.payload
            const added = rec.status === 'added_to_profile'
            return (
              <div key={rec.id} className="premium-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-foreground">{p.title || rec.title}</h3>
                      <p className="text-[11px] text-muted-foreground">
                        {p.difficulty} · {p.estimatedDuration}
                      </p>
                    </div>
                    {added && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 size={11} />
                        Added to Profile
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {p.problemStatement}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {(p.techStack ?? []).map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-foreground"
                      >
                        {t}
                      </span>
                    ))}
                  </div>

                  {p.implementationSteps?.length > 0 && (
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-foreground">Implementation Steps</p>
                      <ol className="list-decimal pl-4 space-y-0.5 text-muted-foreground">
                        {p.implementationSteps.map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {p.datasetSearchTerms?.length > 0 && (
                    <p className="text-[11px] text-muted-foreground">
                      <strong className="text-foreground">Dataset search terms: </strong>
                      {p.datasetSearchTerms.join(' · ')}
                    </p>
                  )}

                  {p.interviewQuestions?.length > 0 && (
                    <div className="space-y-1 text-xs">
                      <p className="font-semibold text-foreground">Likely Interview Questions</p>
                      <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                        {p.interviewQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {!added && (
                  <div className="border-t border-border pt-3">
                    {confirmingId === rec.id ? (
                      <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
                        <p className="text-xs text-foreground">
                          Confirm you have actually built this project before adding it to your
                          PadiCV profile.
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleConfirmAdd(rec.id)}
                            disabled={addingId === rec.id}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
                          >
                            {addingId === rec.id && <Loader2 size={12} className="animate-spin" />}
                            <span>Yes, Add to Profile</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmingId(null)}
                            className={cn(
                              'rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer'
                            )}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(rec.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                      >
                        <FolderPlus size={13} />
                        <span>Completed — Add to My Profile</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </CopilotPageShell>
  )
}
