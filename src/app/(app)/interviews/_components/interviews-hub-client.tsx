'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Mic, Loader2, ShieldCheck, ExternalLink, AlertTriangle, Play } from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { createProctoredInterviewSessionAction } from '@/server/actions/proctored.actions'
import { cn, formatDate } from '@/lib/utils'

type Tab = 'start' | 'resume' | 'jd' | 'history'

function openInterviewWindow(url: string): boolean {
  const win = window.open(
    url,
    'padicv-proctored-interview',
    'width=1280,height=840,menubar=no,toolbar=no,location=no,status=no,resizable=yes,scrollbars=yes'
  )
  if (!win || win.closed || typeof win.closed === 'undefined') return false
  win.focus()
  return true
}

export function InterviewsHubClient({
  jds,
  resumes,
  defaultLanguage,
  history,
}: {
  jds: CopilotJdOption[]
  resumes: Array<{ id: string; title: string }>
  defaultLanguage: string
  history: Array<{
    id: string
    targetRole: string
    interviewType: string
    difficulty: string
    language: string
    overallScore: number | null
    completedAt: string | null
  }>
}) {
  const [tab, setTab] = useState<Tab>('start')
  const [language, setLanguage] = useState(defaultLanguage)
  const [selectedJdId, setSelectedJdId] = useState(jds[0]?.id ?? '')
  const [selectedResumeId, setSelectedResumeId] = useState(resumes[0]?.id ?? '')
  const [targetRole, setTargetRole] = useState(jds[0]?.title ?? 'Software Engineer')
  const [company, setCompany] = useState(jds[0]?.company ?? '')
  const [difficulty, setDifficulty] = useState('Intermediate')
  const [totalQuestions, setTotalQuestions] = useState(6)
  const [durationMinutes, setDurationMinutes] = useState(20)
  const [busy, setBusy] = useState(false)
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null)

  const handleLaunch = async (interviewType: string) => {
    setBusy(true)
    try {
      const res = await createProctoredInterviewSessionAction({
        interviewType,
        targetRole,
        company,
        jdId: selectedJdId || null,
        resumeId: selectedResumeId || null,
        language,
        difficulty,
        totalQuestions,
        durationMinutes,
      })
      const opened = openInterviewWindow(res.url)
      if (!opened) {
        setPopupBlockedUrl(res.url)
        toast.error('Popup blocked! Click the direct link below to launch your interview window.')
      } else {
        setPopupBlockedUrl(null)
        toast.success('Opened dedicated proctored interview window.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to launch interview.')
    } finally {
      setBusy(false)
    }
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'start', label: 'Start Interview' },
    { id: 'resume', label: 'Resume-Based' },
    { id: 'jd', label: 'JD-Based' },
    { id: 'history', label: `Practice History (${history.length})` },
  ]

  return (
    <CopilotPageShell
      title="Mock Interviews"
      description="Proctored multilingual AI voice interviews running in a dedicated fullscreen window powered by Sarvam Saaras, Bulbul, 105B, Mayura, and Prism."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={(id) => {
        setSelectedJdId(id)
        const found = jds.find((j) => j.id === id)
        if (found) {
          setTargetRole(found.title)
          setCompany(found.company ?? '')
        }
      }}
      actions={
        <Link
          href="/copilot/coach"
          className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
        >
          Native-to-English Coach
        </Link>
      }
    >
      {popupBlockedUrl && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-700 dark:text-amber-300">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} />
            <span>Popup blocked. Click below to open the dedicated interview window directly.</span>
          </div>
          <a
            href={popupBlockedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 font-semibold text-primary-foreground"
          >
            <ExternalLink size={12} />
            <span>Open Interview Window</span>
          </a>
        </div>
      )}

      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium cursor-pointer',
              tab === t.id ? 'bg-card text-foreground font-semibold shadow-xs' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab !== 'history' && (
        <div className="premium-card p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-foreground">
              {tab === 'resume'
                ? 'Resume-Based Proctored Interview'
                : tab === 'jd'
                ? 'Job Description-Based Proctored Interview'
                : 'Launch Fullscreen Voice Interview'}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <ShieldCheck size={12} className="text-emerald-500" />
              Mandatory Proctoring
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Company (optional)</label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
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
                <option>Adaptive</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Questions</label>
              <input
                type="number"
                min={3}
                max={10}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value) || 6)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={60}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 20)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            {resumes.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Selected Resume</label>
                <select
                  value={selectedResumeId}
                  onChange={(e) => setSelectedResumeId(e.target.value)}
                  className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
                >
                  {resumes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                handleLaunch(
                  tab === 'resume'
                    ? 'Resume-Based Interview'
                    : tab === 'jd'
                    ? 'JD-Based Interview'
                    : 'Mixed Interview'
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} />}
              <span>Start Interview (Fullscreen Window)</span>
            </button>
            <Link
              href="/copilot/mock-interview"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-3 text-sm font-medium text-foreground hover:bg-accent"
            >
              <Mic size={15} />
              <span>Practice Mode (Unproctored Sandbox)</span>
            </Link>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          {history.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              No completed interviews yet. Start a proctored interview above!
            </div>
          ) : (
            history.map((h) => (
              <div key={h.id} className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-sm text-foreground">{h.targetRole}</p>
                  <p className="text-xs text-muted-foreground">
                    {h.interviewType} · {h.difficulty} · {h.language} ·{' '}
                    {h.completedAt ? formatDate(h.completedAt) : 'Recent'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-bold text-foreground">{h.overallScore ?? 0}/100</span>
                  <Link
                    href="/copilot/interview-reports?tab=interviews"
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
    </CopilotPageShell>
  )
}
