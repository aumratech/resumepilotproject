'use client'

import { useState } from 'react'
import Link from 'next/link'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { Download, ShieldAlert, CheckCircle2, XCircle, FileBarChart2 } from 'lucide-react'
import jsPDF from 'jspdf'
import { toast } from 'sonner'
import { CopilotPageShell } from '@/components/copilot/copilot-page-shell'
import { cn, formatDate } from '@/lib/utils'

type Tab =
  | 'overview'
  | 'assessments'
  | 'interviews'
  | 'skills'
  | 'proctoring'
  | 'history'

interface AssessmentReportRow {
  id: string
  attemptId: string
  overallScore: number
  maxScore: number
  percentage: number
  accuracyPct: number
  attemptedCount: number
  correctCount: number
  incorrectCount: number
  totalQuestions: number
  passed: boolean
  sectionBreakdown: Array<{ section: string; score: number; maxScore: number; percentage: number }>
  topicStrengths: string[]
  weakAreas: string[]
  recommendedPlan: string[]
  createdAt: string
  assessments?: { title?: string; category?: string; difficulty?: string } | null
}

interface InterviewRow {
  id: string
  targetRole: string
  interviewType: string
  difficulty: string
  language: string
  overallScore: number | null
  completedAt: string | null
  report: {
    overallScore: number
    technicalScore: number
    relevanceScore: number
    communicationScore: number
    completenessScore: number
    problemSolvingScore: number
    strengths: string[]
    weaknesses: string[]
    missingConcepts: string[]
    summary: string
  } | null
}

interface ProctoringSessionRow {
  id: string
  entityType: string
  entityId: string
  violationCount: number
  status: string
  startedAt: string
  endedAt: string | null
}

interface ProctoringEventRow {
  id: string
  proctoringSessionId: string
  eventType: string
  severity: string
  counted: boolean
  reviewStatus: string
  occurredAt: string
}

export function UnifiedReportsClient({
  data,
  initialTab,
}: {
  data: {
    assessmentReports: AssessmentReportRow[]
    interviews: InterviewRow[]
    proctoringSessions: ProctoringSessionRow[]
    proctoringEvents: ProctoringEventRow[]
    progressRows: Array<{
      activityDate: string
      tasksCompleted: number
      interviewsCount: number
      assessmentsCount: number
      practiceMinutes: number
    }>
  }
  initialTab: string
}) {
  const validTabs: Tab[] = [
    'overview',
    'assessments',
    'interviews',
    'skills',
    'proctoring',
    'history',
  ]
  const [tab, setTab] = useState<Tab>(
    validTabs.includes(initialTab as Tab) ? (initialTab as Tab) : 'overview'
  )

  const avgAssessment =
    data.assessmentReports.length > 0
      ? Math.round(
          data.assessmentReports.reduce((s, r) => s + r.percentage, 0) /
            data.assessmentReports.length
        )
      : 0
  const avgInterview =
    data.interviews.length > 0
      ? Math.round(
          data.interviews.reduce((s, r) => s + (r.report?.overallScore ?? r.overallScore ?? 0), 0) /
            data.interviews.length
        )
      : 0
  const totalIncidents = data.proctoringEvents.filter((e) => e.counted).length

  const trendData = data.progressRows.map((p) => ({
    date: String(p.activityDate).slice(5),
    minutes: p.practiceMinutes ?? 0,
    tasks: p.tasksCompleted ?? 0,
  }))

  const downloadAssessmentPdf = (r: AssessmentReportRow) => {
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.text(`PadiCV Assessment Report`, 14, 18)
    doc.setFontSize(11)
    doc.text(`${r.assessments?.title ?? 'Assessment'} (${r.assessments?.category ?? ''})`, 14, 26)
    doc.setFontSize(10)
    doc.text(
      `Score: ${r.overallScore}/${r.maxScore} (${r.percentage}%) | Accuracy: ${r.accuracyPct}% | Status: ${r.passed ? 'Passed' : 'Needs Improvement'}`,
      14,
      36
    )
    doc.text(
      `Attempted: ${r.attemptedCount}/${r.totalQuestions} | Correct: ${r.correctCount} | Incorrect: ${r.incorrectCount}`,
      14,
      44
    )
    let y = 56
    for (const s of r.sectionBreakdown ?? []) {
      doc.text(`- ${s.section}: ${s.score}/${s.maxScore} (${s.percentage}%)`, 14, y)
      y += 6
    }
    if (r.weakAreas?.length > 0) {
      y += 6
      doc.text(`Weak Areas: ${r.weakAreas.join(', ')}`, 14, y, { maxWidth: 180 })
    }
    doc.save(`padicv-assessment-${r.attemptId.slice(0, 8)}.pdf`)
    toast.success('Assessment PDF downloaded.')
  }

  const downloadInterviewPdf = (inv: InterviewRow) => {
    const doc = new jsPDF()
    doc.setFontSize(16)
    doc.text(`PadiCV Interview Report`, 14, 18)
    doc.setFontSize(11)
    doc.text(`${inv.targetRole} — ${inv.interviewType}`, 14, 26)
    if (inv.report) {
      doc.setFontSize(10)
      doc.text(
        `Overall: ${inv.report.overallScore}/100 | Technical: ${inv.report.technicalScore} | Communication: ${inv.report.communicationScore} | Relevance: ${inv.report.relevanceScore}`,
        14,
        36,
        { maxWidth: 180 }
      )
      doc.text(doc.splitTextToSize(inv.report.summary || '', 180), 14, 48)
    }
    doc.save(`padicv-interview-${inv.id.slice(0, 8)}.pdf`)
    toast.success('Interview PDF downloaded.')
  }

  const tabs: Array<{ id: Tab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'assessments', label: `Assessment Results (${data.assessmentReports.length})` },
    { id: 'interviews', label: `Interview Reports (${data.interviews.length})` },
    { id: 'skills', label: 'Skill Analytics' },
    { id: 'proctoring', label: `Proctoring Summary (${totalIncidents})` },
    { id: 'history', label: 'Progress History' },
  ]

  // Aggregate real topic strengths & weak areas from completed assessments
  const strengthSet = Array.from(
    new Set(data.assessmentReports.flatMap((r) => r.topicStrengths ?? []))
  )
  const weakSet = Array.from(
    new Set(data.assessmentReports.flatMap((r) => r.weakAreas ?? []))
  )

  return (
    <CopilotPageShell
      title="Reports & Analytics"
      description="Unified assessment results, mock interview reports, skill analytics, and transparent proctoring event logs (kept strictly separate from performance scores)."
      actions={
        <div className="flex gap-2">
          <Link
            href="/assessments"
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
          >
            New Assessment
          </Link>
          <Link
            href="/interviews"
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            New Interview
          </Link>
        </div>
      }
    >
      <div className="flex items-center gap-1 overflow-x-auto rounded-xl border border-border bg-muted/50 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'shrink-0 rounded-lg px-3.5 py-2 text-xs font-medium cursor-pointer',
              tab === t.id
                ? 'bg-card text-foreground font-semibold shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="premium-card p-4 space-y-1">
              <p className="text-xs text-muted-foreground">Assessments Completed</p>
              <p className="text-2xl font-bold text-foreground">{data.assessmentReports.length}</p>
            </div>
            <div className="premium-card p-4 space-y-1">
              <p className="text-xs text-muted-foreground">Avg Assessment Score</p>
              <p className="text-2xl font-bold text-foreground">{avgAssessment}%</p>
            </div>
            <div className="premium-card p-4 space-y-1">
              <p className="text-xs text-muted-foreground">Interviews Completed</p>
              <p className="text-2xl font-bold text-foreground">{data.interviews.length}</p>
            </div>
            <div className="premium-card p-4 space-y-1">
              <p className="text-xs text-muted-foreground">Avg Interview Score</p>
              <p className="text-2xl font-bold text-foreground">{avgInterview}/100</p>
            </div>
          </div>

          {data.assessmentReports.length === 0 && data.interviews.length === 0 ? (
            <div className="premium-card p-10 text-center space-y-2">
              <FileBarChart2 size={28} className="mx-auto text-muted-foreground" />
              <p className="text-sm font-bold text-foreground">No reports generated yet</p>
              <p className="text-xs text-muted-foreground">
                Complete a proctored Assessment or Mock Interview to see detailed analytics here.
              </p>
            </div>
          ) : (
            <div className="premium-card p-5 space-y-3">
              <h2 className="text-sm font-bold text-foreground">Practice Activity Over Time</h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="date" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip />
                    <Line type="monotone" dataKey="minutes" stroke="#EA580C" strokeWidth={2} name="Minutes" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'assessments' && (
        <div className="space-y-4">
          {data.assessmentReports.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              No assessment reports yet.
            </div>
          ) : (
            data.assessmentReports.map((r) => (
              <div key={r.id} className="premium-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                      {r.passed ? (
                        <CheckCircle2 size={16} className="text-emerald-500" />
                      ) : (
                        <XCircle size={16} className="text-amber-500" />
                      )}
                      {r.assessments?.title || 'Assessment'}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {r.assessments?.category} · {r.assessments?.difficulty} · {formatDate(r.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadAssessmentPdf(r)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                  >
                    <Download size={13} />
                    <span>PDF</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs text-center">
                  <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Score</p>
                    <p className="text-lg font-bold text-foreground">{r.percentage}%</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Accuracy</p>
                    <p className="text-lg font-bold text-foreground">{r.accuracyPct}%</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Attempted</p>
                    <p className="text-lg font-bold text-foreground">
                      {r.attemptedCount}/{r.totalQuestions}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Correct</p>
                    <p className="text-lg font-bold text-emerald-500">{r.correctCount}</p>
                  </div>
                  <div className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-muted-foreground">Incorrect</p>
                    <p className="text-lg font-bold text-red-500">{r.incorrectCount}</p>
                  </div>
                </div>

                {r.sectionBreakdown?.length > 0 && (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={r.sectionBreakdown}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="section" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <Tooltip />
                        <Bar dataKey="percentage" fill="#EA580C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'interviews' && (
        <div className="space-y-4">
          {data.interviews.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              No completed interview reports yet.
            </div>
          ) : (
            data.interviews.map((inv) => (
              <div key={inv.id} className="premium-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-foreground">{inv.targetRole}</h3>
                    <p className="text-xs text-muted-foreground">
                      {inv.interviewType} · {inv.difficulty} · {inv.language} ·{' '}
                      {inv.completedAt ? formatDate(inv.completedAt) : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadInterviewPdf(inv)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                  >
                    <Download size={13} />
                    <span>PDF</span>
                  </button>
                </div>
                {inv.report && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs text-center">
                      {[
                        { label: 'Overall', val: inv.report.overallScore },
                        { label: 'Technical', val: inv.report.technicalScore },
                        { label: 'Communication', val: inv.report.communicationScore },
                        { label: 'Relevance', val: inv.report.relevanceScore },
                        { label: 'Problem Solv.', val: inv.report.problemSolvingScore },
                      ].map((s) => (
                        <div key={s.label} className="rounded-xl border border-border bg-muted/40 p-2.5">
                          <p className="text-muted-foreground">{s.label}</p>
                          <p className="text-lg font-bold text-foreground">{s.val}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground">{inv.report.summary}</p>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'skills' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="premium-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
              Topic Strengths
            </h3>
            {strengthSet.length === 0 ? (
              <p className="text-xs text-muted-foreground">Complete assessments to detect strengths.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {strengthSet.map((s) => (
                  <span key={s} className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="premium-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-red-600 dark:text-red-400">Weak Areas</h3>
            {weakSet.length === 0 ? (
              <p className="text-xs text-muted-foreground">No weak areas recorded yet.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {weakSet.map((s) => (
                  <span key={s} className="rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-0.5 text-xs font-medium text-red-700 dark:text-red-300">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'proctoring' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground flex items-start gap-2">
            <ShieldAlert size={15} className="shrink-0 mt-0.5 text-foreground" />
            <span>
              Proctoring event metadata is displayed strictly for transparent review and is kept
              separate from your academic/skill scores. No cheating probability score is generated.
            </span>
          </div>

          {data.proctoringEvents.length === 0 ? (
            <div className="premium-card p-10 text-center text-sm text-muted-foreground">
              No proctoring events logged.
            </div>
          ) : (
            <div className="premium-card overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Timestamp</th>
                    <th className="px-4 py-2.5 font-semibold">Event</th>
                    <th className="px-4 py-2.5 font-semibold">Severity</th>
                    <th className="px-4 py-2.5 font-semibold">Counted</th>
                    <th className="px-4 py-2.5 font-semibold">Review Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.proctoringEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {new Date(ev.occurredAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 font-medium text-foreground capitalize">
                        {ev.eventType.replace(/_/g, ' ')}
                      </td>
                      <td className="px-4 py-2.5 capitalize">{ev.severity}</td>
                      <td className="px-4 py-2.5">{ev.counted ? 'Yes' : 'Info only'}</td>
                      <td className="px-4 py-2.5 capitalize text-muted-foreground">
                        {ev.reviewStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="premium-card overflow-x-auto">
          {data.progressRows.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              No progress history recorded yet.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="border-b border-border bg-muted/40 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Tasks</th>
                  <th className="px-4 py-2.5 font-semibold">Interviews</th>
                  <th className="px-4 py-2.5 font-semibold">Assessments</th>
                  <th className="px-4 py-2.5 font-semibold">Practice Mins</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...data.progressRows].reverse().map((row) => (
                  <tr key={String(row.activityDate)}>
                    <td className="px-4 py-2.5 font-medium text-foreground">
                      {String(row.activityDate).slice(0, 10)}
                    </td>
                    <td className="px-4 py-2.5">{row.tasksCompleted}</td>
                    <td className="px-4 py-2.5">{row.interviewsCount}</td>
                    <td className="px-4 py-2.5">{row.assessmentsCount}</td>
                    <td className="px-4 py-2.5">{row.practiceMinutes}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
