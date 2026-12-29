'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  Play,
  Loader2,
  ShieldCheck,
  Clock,
  CheckCircle2,
  ExternalLink,
  AlertTriangle,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { ASSESSMENT_CATEGORIES } from '@/lib/assessment/types'
import {
  createCustomAssessmentAction,
  launchAssessmentAttemptAction,
} from '@/server/actions/proctored.actions'
import { cn, formatDate } from '@/lib/utils'

type Tab = 'available' | 'custom' | 'upcoming' | 'completed' | 'history'

function openDedicatedWindow(url: string): boolean {
  const win = window.open(
    url,
    'padicv-proctored-exam',
    'width=1280,height=860,menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes'
  )
  if (!win || win.closed || typeof win.closed === 'undefined') {
    return false
  }
  win.focus()
  return true
}

export function AssessmentsHubClient({
  jds,
  defaultLanguage,
  initialData,
}: {
  jds: CopilotJdOption[]
  defaultLanguage: string
  initialData: {
    assessments: Array<{
      id: string
      title: string
      description: string | null
      category: string
      difficulty: string
      durationMinutes: number
      totalQuestions: number
      status: string
      scheduledAt: string | null
      createdAt: string
    }>
    attempts: Array<{
      id: string
      assessmentId: string
      status: string
      percentage: number | null
      violationCount: number
      createdAt: string
      submittedAt: string | null
      assessments?: { title?: string; category?: string; difficulty?: string; durationMinutes?: number } | null
    }>
    reports: Array<{
      id: string
      attemptId: string
      percentage: number
      passed: boolean
      accuracyPct: number
      createdAt: string
      assessments?: { title?: string; category?: string; difficulty?: string } | null
    }>
  }
}) {
  const [tab, setTab] = useState<Tab>('available')
  const [language, setLanguage] = useState(defaultLanguage)
  const [selectedJdId, setSelectedJdId] = useState(jds[0]?.id ?? '')
  const [category, setCategory] = useState<string>('Technical MCQs')
  const [title, setTitle] = useState('')
  const [difficulty, setDifficulty] = useState('Intermediate')
  const [totalQuestions, setTotalQuestions] = useState(8)
  const [durationMinutes, setDurationMinutes] = useState(25)
  const [passingPercentage, setPassingPercentage] = useState(60)
  const [negativeMarking, setNegativeMarking] = useState(0)
  const [includeCoding, setIncludeCoding] = useState(false)
  const [randomizeQuestions, setRandomizeQuestions] = useState(true)
  const [focusTopics, setFocusTopics] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null)

  const launchUrl = (url: string) => {
    const opened = openDedicatedWindow(url)
    if (!opened) {
      setPopupBlockedUrl(url)
      toast.error('Popup blocked! Use the direct launch button below or allow popups for this site.')
    } else {
      setPopupBlockedUrl(null)
      toast.success('Opened dedicated proctored assessment window.')
    }
  }

  const handleCreateAndStart = async () => {
    setBusyId('create')
    try {
      const res = await createCustomAssessmentAction({
        title: title.trim() || undefined,
        category,
        difficulty,
        totalQuestions,
        durationMinutes,
        passingPercentage,
        negativeMarking,
        includeCoding,
        randomizeQuestions,
        jdId: selectedJdId || null,
        language,
        focusTopics,
      })
      launchUrl(res.url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create assessment.')
    } finally {
      setBusyId(null)
    }
  }

  const handleLaunchExisting = async (assessmentId: string) => {
    setBusyId(assessmentId)
    try {
      const res = await launchAssessmentAttemptAction(assessmentId)
      if (res.resumed) toast.info('Resuming your active attempt (timer preserved).')
      launchUrl(res.url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to launch assessment.')
    } finally {
      setBusyId(null)
    }
  }

  const quickPresets = [
    { label: 'Quantitative Aptitude', category: 'Quantitative Aptitude', coding: false },
    { label: 'Technical MCQs', category: 'Technical MCQs', coding: false },
    { label: 'Coding Assessment', category: 'Coding Assessment', coding: true },
    { label: 'SQL Assessment', category: 'SQL Assessment', coding: false },
    { label: 'Resume-Based Assessment', category: 'Resume-Based Assessment', coding: false },
    { label: 'JD-Based Assessment', category: 'Job Description-Based Assessment', coding: false },
  ]

  const upcoming = initialData.assessments.filter((a) => a.status === 'upcoming')
  const available = initialData.assessments.filter((a) => a.status !== 'upcoming')

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'available', label: 'Available Tests' },
    { id: 'custom', label: 'Custom Test' },
    { id: 'upcoming', label: `Upcoming (${upcoming.length})` },
    { id: 'completed', label: `Completed (${initialData.reports.length})` },
    { id: 'history', label: `History (${initialData.attempts.length})` },
  ]

  return (
    <CopilotPageShell
      title="Assessments"
      description="Proctored recruitment-style tests launched in a dedicated fullscreen window with system checks, auto-save, server-synced timer, and isolated coding execution."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={setSelectedJdId}
    >
      {popupBlockedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} />
            <span>
              Your browser blocked the dedicated assessment popup. Click below to open it directly.
            </span>
          </div>
          <a
            href={popupBlockedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
          >
            <ExternalLink size={12} />
            <span>Open Assessment Window</span>
          </a>
        </div>
      )}

      {/* Internal Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors',
              tab === t.id
                ? 'bg-card text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'available' && (
        <div className="space-y-6">
          {/* Quick Proctored Launch Cards */}
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-foreground">Quick-Launch Proctored Tracks</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {quickPresets.map((p) => (
                <div key={p.label} className="premium-card p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                        <ShieldCheck size={11} className="text-emerald-500" />
                        Proctored
                      </span>
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <Clock size={11} /> 25 min
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-foreground">{p.label}</h3>
                    <p className="text-xs text-muted-foreground">
                      Generated dynamically from your PadiCV profile{selectedJdId ? ' & selected JD' : ''}.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyId !== null}
                    onClick={() => {
                      setCategory(p.category)
                      setIncludeCoding(p.coding)
                      setTitle(p.label)
                      setTab('custom')
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={13} />
                    <span>Configure &amp; Start</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Saved Assessments */}
          {available.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-foreground">Your Assessments</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {available.map((a) => (
                  <div key={a.id} className="premium-card p-5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-foreground truncate">{a.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {a.category} · {a.difficulty} · {a.totalQuestions} Qs · {a.durationMinutes} min
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => handleLaunchExisting(a.id)}
                      className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
                    >
                      {busyId === a.id ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                      <span>Start Assessment</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'custom' && (
        <div className="premium-card p-6 space-y-5">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">Create Custom AI Proctored Test</h2>
            <p className="text-xs text-muted-foreground">
              Mandatory proctoring (fullscreen, camera, microphone, and screen share) applies to all
              assessments. Clicking start opens a dedicated exam window.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Title (optional)</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Backend Screening Test"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {ASSESSMENT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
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

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Questions (3–15)</label>
              <input
                type="number"
                min={3}
                max={15}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value) || 8)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 25)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Passing % / Neg. Mark</label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={passingPercentage}
                  onChange={(e) => setPassingPercentage(Number(e.target.value) || 60)}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                  aria-label="Passing percentage"
                />
                <input
                  type="number"
                  min={0}
                  max={5}
                  step={0.25}
                  value={negativeMarking}
                  onChange={(e) => setNegativeMarking(Number(e.target.value) || 0)}
                  className="rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                  aria-label="Negative marking per wrong answer"
                />
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Focus Topics (optional)
              </label>
              <input
                type="text"
                value={focusTopics}
                onChange={(e) => setFocusTopics(e.target.value)}
                placeholder="e.g. Arrays, SQL Joins, REST APIs, Probability"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCoding}
                onChange={(e) => setIncludeCoding(e.target.checked)}
                className="accent-primary"
              />
              <span>Include Coding Problem (Monaco Editor + Isolated Sandbox)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={randomizeQuestions}
                onChange={(e) => setRandomizeQuestions(e.target.checked)}
                className="accent-primary"
              />
              <span>Randomize Question Order</span>
            </label>
          </div>

          <button
            type="button"
            disabled={busyId === 'create'}
            onClick={handleCreateAndStart}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
          >
            {busyId === 'create' ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
            <span>{busyId === 'create' ? 'Generating Assessment...' : 'Start Assessment (Proctored Window)'}</span>
          </button>
        </div>
      )}

      {tab === 'upcoming' && (
        <div className="premium-card p-10 text-center text-sm text-muted-foreground">
          {upcoming.length === 0
            ? 'No scheduled upcoming assessments.'
            : `${upcoming.length} scheduled assessment(s).`}
        </div>
      )}

      {tab === 'completed' && (
        <div className="space-y-3">
          {initialData.reports.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              Complete a proctored assessment to see results here.
            </div>
          ) : (
            initialData.reports.map((r) => (
              <div key={r.id} className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="font-bold text-sm text-foreground flex items-center gap-1.5">
                    <CheckCircle2 size={15} className={r.passed ? 'text-emerald-500' : 'text-amber-500'} />
                    {r.assessments?.title || 'Assessment'}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.assessments?.category} · Accuracy {r.accuracyPct}% · {formatDate(r.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-foreground">{r.percentage}%</span>
                  <Link
                    href="/copilot/interview-reports?tab=assessments"
                    className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    View Report
                  </Link>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          {initialData.attempts.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              No assessment attempts recorded yet.
            </div>
          ) : (
            initialData.attempts.map((att) => (
              <div key={att.id} className="premium-card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-bold text-sm text-foreground">
                    {att.assessments?.title || 'Assessment'}
                  </p>
                  <p className="text-muted-foreground">
                    Attempt {att.id.slice(0, 8)} · Status: {att.status.replace('_', ' ')} · Violations:{' '}
                    {att.violationCount}
                  </p>
                </div>
                {['preflight', 'in_progress', 'locked'].includes(att.status) ? (
                  <button
                    type="button"
                    onClick={() => launchUrl(`/exam/assessment/${att.id}`)}
                    className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground cursor-pointer"
                  >
                    Resume Window
                  </button>
                ) : (
                  <span className="font-bold text-foreground">
                    {att.percentage !== null ? `${att.percentage}%` : 'Submitted'}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
