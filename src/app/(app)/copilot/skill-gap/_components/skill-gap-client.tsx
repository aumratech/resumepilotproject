'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Loader2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  XCircle,
  BookOpen,
  GraduationCap,
  Map,
  Info,
} from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import {
  runSkillGapAnalysisAction,
  updateSkillOverrideAction,
  type SkillGapReportView,
} from '@/server/actions/copilot-phase1.actions'
import { cn } from '@/lib/utils'

type TabId = 'overview' | 'matched' | 'missing' | 'improvements' | 'actions'

function CircularScore({ score }: { score: number }) {
  const r = 46
  const circ = 2 * Math.PI * r
  const offset = circ - (Math.max(0, Math.min(100, score)) / 100) * circ
  const colorClass =
    score >= 75
      ? 'stroke-emerald-500'
      : score >= 50
      ? 'stroke-amber-500'
      : 'stroke-red-500'

  return (
    <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-label={`Estimated match ${score}%`}>
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          strokeWidth="8"
          className="stroke-muted"
        />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className={cn('transition-all duration-500', colorClass)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold text-foreground">{score}%</span>
        <span className="text-[10px] text-muted-foreground">Est. Match</span>
      </div>
    </div>
  )
}

export function SkillGapClient({
  jds,
  resumes,
  initialJdId,
  initialTab,
  defaultLanguage,
}: {
  jds: CopilotJdOption[]
  resumes: Array<{ id: string; title: string; atsScore: number | null }>
  initialJdId: string
  initialTab: string
  defaultLanguage: string
  hasExistingReport: boolean
}) {
  const [selectedJdId, setSelectedJdId] = useState(initialJdId)
  const [selectedResumeId, setSelectedResumeId] = useState(resumes[0]?.id ?? '')
  const [language, setLanguage] = useState(defaultLanguage)
  const [tab, setTab] = useState<TabId>(
    ['overview', 'matched', 'missing', 'improvements', 'actions'].includes(initialTab)
      ? (initialTab as TabId)
      : 'overview'
  )
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<SkillGapReportView | null>(null)
  const [overrides, setOverrides] = useState<Record<string, 'known' | 'confirmed_missing' | 'learned'>>({})

  const handleRun = async () => {
    if (!selectedJdId) {
      toast.error('Please select a Saved Job Description first.')
      return
    }
    setLoading(true)
    try {
      const res = await runSkillGapAnalysisAction({
        jdId: selectedJdId,
        resumeId: selectedResumeId || null,
        language,
      })
      setReport(res)
      setOverrides(res.userOverrides)
      toast.success('Skill gap and compatibility report generated.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to generate report.')
    } finally {
      setLoading(false)
    }
  }

  const handleOverride = async (
    skill: string,
    status: 'known' | 'confirmed_missing' | 'learned'
  ) => {
    if (!report) return
    setOverrides((prev) => ({ ...prev, [skill]: status }))
    try {
      await updateSkillOverrideAction({ reportId: report.id, skill, status })
      toast.success(
        status === 'learned'
          ? `Marked "${skill}" as learned (still recommended to verify via assessment).`
          : status === 'known'
          ? `Confirmed you already have "${skill}".`
          : `Confirmed "${skill}" as a skill to learn.`
      )
    } catch {
      toast.error('Could not save skill status.')
    }
  }

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: 'overview', label: 'Overview' },
    {
      id: 'matched',
      label: `Matched (${report?.compatibility.matchedSkills.length ?? 0})`,
    },
    {
      id: 'missing',
      label: `Missing (${report?.compatibility.missingSkills.length ?? 0})`,
    },
    { id: 'improvements', label: 'Resume Improvements' },
    { id: 'actions', label: 'Recommended Actions' },
  ]

  return (
    <CopilotPageShell
      title="Skill Gap & Match Analysis"
      description="Transparent weighted comparison between your real PadiCV profile/resume and your target job description."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={setSelectedJdId}
      actions={
        <button
          type="button"
          onClick={handleRun}
          disabled={loading || !selectedJdId}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          <span>{loading ? 'Analyzing...' : 'Run Match Analysis'}</span>
        </button>
      }
    >
      {/* Resume Selector + Disclaimer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs">
        <div className="flex items-start gap-2 text-muted-foreground">
          <Info size={14} className="shrink-0 mt-0.5" />
          <span>
            Scores are <strong className="text-foreground">estimated compatibility scores</strong>{' '}
            (Skills 35%, Experience 20%, Projects 20%, Education 10%, Keywords 15%). Weights
            redistribute automatically when JD data is unavailable. Not an official employer ATS
            score.
          </span>
        </div>
        {resumes.length > 0 && (
          <select
            value={selectedResumeId}
            onChange={(e) => setSelectedResumeId(e.target.value)}
            aria-label="Select resume"
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground max-w-[220px]"
          >
            {resumes.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {!report ? (
        <div className="premium-card p-10 text-center space-y-3">
          <Sparkles size={24} className="mx-auto text-muted-foreground" />
          <h2 className="text-base font-bold text-foreground">Ready to check your match</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Select a Saved Job Description and click <strong>Run Match Analysis</strong> to compare
            your existing skills, projects, experience, education, and resume keywords transparently.
          </p>
          {jds.length === 0 ? (
            <Link
              href="/saved-jds"
              className="inline-flex rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground"
            >
              Add a Job Description
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleRun}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
            >
              {loading && <Loader2 size={14} className="animate-spin" />}
              <span>Run Match Analysis</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Score Banner */}
          <div className="premium-card p-6 flex flex-col md:flex-row items-center gap-6">
            <CircularScore score={report.compatibility.overallScore} />
            <div className="flex-1 w-full space-y-3">
              {Object.values(report.compatibility.dimensions).map((dim) => (
                <div key={dim.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {dim.label}{' '}
                      <span className="text-muted-foreground font-normal">
                        ({dim.adjustedWeight}% weight)
                      </span>
                    </span>
                    <span className="font-semibold text-foreground">
                      {dim.score === null ? 'N/A' : `${dim.score}%`}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        dim.score === null
                          ? 'bg-transparent'
                          : dim.score >= 75
                          ? 'bg-emerald-500'
                          : dim.score >= 50
                          ? 'bg-amber-500'
                          : 'bg-red-500'
                      )}
                      style={{ width: `${dim.score ?? 0}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">{dim.evidence.join(' · ')}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={cn(
                  'shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                  tab === t.id
                    ? 'bg-card text-foreground shadow-xs font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          {tab === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="premium-card p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 size={16} />
                  <span>Matched ({report.compatibility.matchedSkills.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.compatibility.matchedSkills.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No strong matches yet.</p>
                  ) : (
                    report.compatibility.matchedSkills.map((s) => (
                      <span
                        key={s.skill}
                        className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                      >
                        {s.skill}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="premium-card p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-amber-600 dark:text-amber-400">
                  <AlertCircle size={16} />
                  <span>Partially Matched ({report.compatibility.partialSkills.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.compatibility.partialSkills.length === 0 ? (
                    <p className="text-xs text-muted-foreground">None partially matched.</p>
                  ) : (
                    report.compatibility.partialSkills.map((s) => (
                      <span
                        key={s.skill}
                        className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                      >
                        {s.skill}
                      </span>
                    ))
                  )}
                </div>
              </div>

              <div className="premium-card p-5 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-red-600 dark:text-red-400">
                  <XCircle size={16} />
                  <span>Missing ({report.compatibility.missingSkills.length})</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {report.compatibility.missingSkills.length === 0 ? (
                    <p className="text-xs text-muted-foreground">All detected JD skills covered!</p>
                  ) : (
                    report.compatibility.missingSkills.map((s) => (
                      <span
                        key={s.skill}
                        className="rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300"
                      >
                        {s.skill}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'matched' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[...report.compatibility.matchedSkills, ...report.compatibility.partialSkills].map(
                (s) => (
                  <div key={s.skill} className="premium-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm text-foreground">{s.skill}</span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-medium border',
                          s.status === 'matched'
                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                            : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                        )}
                      >
                        {s.status === 'matched' ? 'Strong' : 'Partial'}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Current: {s.currentProficiency} · Required: {s.requiredProficiency}
                    </p>
                    <p className="text-xs text-foreground">{s.evidence}</p>
                  </div>
                )
              )}
            </div>
          )}

          {tab === 'missing' && (
            <div className="space-y-3">
              {report.compatibility.missingSkills.length === 0 ? (
                <div className="premium-card p-8 text-center text-sm text-muted-foreground">
                  No missing technical skills detected from this JD.
                </div>
              ) : (
                report.compatibility.missingSkills.map((s) => {
                  const enrichment = report.skillEnrichments.find(
                    (e) => e.skill.toLowerCase() === s.skill.toLowerCase()
                  )
                  const override = overrides[s.skill]
                  return (
                    <div key={s.skill} className="premium-card p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold text-sm text-foreground">{s.skill}</h3>
                            <span className="rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
                              {override === 'learned'
                                ? 'Marked Learned (unverified)'
                                : override === 'known'
                                ? 'Confirmed Known'
                                : override === 'confirmed_missing'
                                ? 'Confirmed Missing'
                                : 'Missing from Resume'}
                            </span>
                            <span className="rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                              {s.importance}
                            </span>
                            {enrichment && (
                              <span className="text-[11px] text-muted-foreground">
                                Est. {enrichment.estimatedDuration} · {enrichment.priority} priority
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">{s.evidence}</p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOverride(s.skill, 'known')}
                            className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                          >
                            I Know This
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOverride(s.skill, 'confirmed_missing')}
                            className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
                          >
                            Need to Learn
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOverride(s.skill, 'learned')}
                            className="rounded-lg border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                          >
                            Mark Learned
                          </button>
                        </div>
                      </div>

                      {enrichment && (
                        <div className="rounded-xl bg-muted/40 border border-border p-3.5 text-xs space-y-2">
                          {enrichment.practiceTasks.length > 0 && (
                            <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                              {enrichment.practiceTasks.map((pt, i) => (
                                <li key={i}>{pt}</li>
                              ))}
                            </ul>
                          )}
                          {enrichment.miniProject && (
                            <p className="text-foreground">
                              <span className="font-semibold">Mini project: </span>
                              {enrichment.miniProject}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Link
                          href={`/copilot/roadmap?skill=${encodeURIComponent(s.skill)}${
                            selectedJdId ? `&jdId=${selectedJdId}` : ''
                          }`}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-[11px] font-semibold text-primary-foreground hover:opacity-90"
                        >
                          <Map size={12} />
                          <span>Add to Roadmap</span>
                        </Link>
                        <Link
                          href={`/copilot/assessments?skill=${encodeURIComponent(s.skill)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground hover:bg-accent"
                        >
                          <GraduationCap size={12} />
                          <span>Take Skill Test</span>
                        </Link>
                        <Link
                          href={`/copilot/mock-interview?skill=${encodeURIComponent(s.skill)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] font-medium text-foreground hover:bg-accent"
                        >
                          <BookOpen size={12} />
                          <span>Practice Questions</span>
                        </Link>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          )}

          {tab === 'improvements' && (
            <div className="premium-card p-5 space-y-3">
              <p className="text-xs text-muted-foreground">
                Honest improvements grounded strictly in your real profile — never add fake skills
                or unverified metrics.
              </p>
              <ul className="space-y-2">
                {report.resumeImprovements.map((imp, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
                  >
                    {imp}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === 'actions' && (
            <div className="premium-card p-5 space-y-3">
              <ul className="space-y-2">
                {report.recommendedActions.map((act, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm text-foreground"
                  >
                    {act}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link
                  href={`/copilot/roadmap${selectedJdId ? `?jdId=${selectedJdId}` : ''}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                >
                  <Map size={14} />
                  <span>Generate Learning Roadmap</span>
                </Link>
                <Link
                  href={`/copilot/mock-interview${selectedJdId ? `?jdId=${selectedJdId}` : ''}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent"
                >
                  <span>Start Mock Interview</span>
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
