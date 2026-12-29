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
import { Download, Trash2, Play, FileBarChart2 } from 'lucide-react'
import { toast } from 'sonner'
import jsPDF from 'jspdf'
import { CopilotPageShell } from '@/components/copilot/copilot-page-shell'
import { deleteInterviewAction } from '@/server/actions/copilot-phase2.actions'
import { formatDate, cn } from '@/lib/utils'

interface ReportRecord {
  id: string
  targetRole: string
  company: string | null
  interviewType: string
  difficulty: string
  language: string
  completedAt: string | null
  overallScore: number | null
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
    recommendedImprovements: string[]
    summary: string
  } | null
  questions: Array<{
    id: string
    orderIndex: number
    question: string
    skipped: boolean
  }>
  answers: Array<{
    id: string
    questionId: string
    originalText: string
    editedTranscript: string | null
    technicalScore: number | null
    communicationScore: number | null
    overallScore: number | null
    improvedAnswer: string | null
    evaluation: {
      explanation?: string
      strengths?: string[]
      weaknesses?: string[]
    } | null
  }>
}

export function InterviewReportsClient({
  initialReports,
}: {
  initialReports: ReportRecord[]
}) {
  const [reports, setReports] = useState<ReportRecord[]>(initialReports)
  const [activeId, setActiveId] = useState<string>(initialReports[0]?.id ?? '')

  const active = reports.find((r) => r.id === activeId) ?? null

  const historyData = [...reports]
    .reverse()
    .map((r, i) => ({
      name: `#${i + 1}`,
      overall: r.report?.overallScore ?? r.overallScore ?? 0,
      technical: r.report?.technicalScore ?? 0,
      communication: r.report?.communicationScore ?? 0,
    }))

  const dimensionData = active?.report
    ? [
        { name: 'Technical', score: active.report.technicalScore },
        { name: 'Relevance', score: active.report.relevanceScore },
        { name: 'Comm.', score: active.report.communicationScore },
        { name: 'Complete', score: active.report.completenessScore },
        { name: 'Problem Solv.', score: active.report.problemSolvingScore },
      ]
    : []

  const questionData = active
    ? active.questions.map((q) => {
        const ans = active.answers.find((a) => a.questionId === q.id)
        return {
          name: `Q${q.orderIndex}`,
          score: ans?.overallScore ?? 0,
          tech: ans?.technicalScore ?? 0,
          comm: ans?.communicationScore ?? 0,
        }
      })
    : []

  const handleDownloadPdf = (rec: ReportRecord) => {
    const doc = new jsPDF()
    let y = 18
    doc.setFontSize(16)
    doc.text(`PadiCV Interview Report — ${rec.targetRole}`, 14, y)
    y += 8
    doc.setFontSize(10)
    doc.text(
      `Type: ${rec.interviewType} | Difficulty: ${rec.difficulty} | Language: ${rec.language}`,
      14,
      y
    )
    y += 8
    if (rec.report) {
      doc.setFontSize(12)
      doc.text(`Overall Score: ${rec.report.overallScore}/100`, 14, y)
      y += 6
      doc.setFontSize(10)
      doc.text(
        `Technical: ${rec.report.technicalScore} | Relevance: ${rec.report.relevanceScore} | Communication: ${rec.report.communicationScore} | Completeness: ${rec.report.completenessScore} | Problem Solving: ${rec.report.problemSolvingScore}`,
        14,
        y,
        { maxWidth: 180 }
      )
      y += 10
      const lines = doc.splitTextToSize(rec.report.summary || '', 180)
      doc.text(lines, 14, y)
      y += lines.length * 5 + 6

      if (rec.report.strengths.length > 0) {
        doc.setFontSize(11)
        doc.text('Strengths:', 14, y)
        y += 5
        doc.setFontSize(9)
        for (const s of rec.report.strengths) {
          const sl = doc.splitTextToSize(`- ${s}`, 178)
          doc.text(sl, 16, y)
          y += sl.length * 4.5
          if (y > 270) {
            doc.addPage()
            y = 18
          }
        }
        y += 4
      }
      if (rec.report.missingConcepts.length > 0) {
        doc.setFontSize(11)
        doc.text('Missing Concepts:', 14, y)
        y += 5
        doc.setFontSize(9)
        for (const mc of rec.report.missingConcepts) {
          const ml = doc.splitTextToSize(`- ${mc}`, 178)
          doc.text(ml, 16, y)
          y += ml.length * 4.5
          if (y > 270) {
            doc.addPage()
            y = 18
          }
        }
      }
    }

    doc.save(`padicv-interview-report-${rec.id.slice(0, 8)}.pdf`)
    toast.success('PDF report downloaded.')
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteInterviewAction(id)
      const next = reports.filter((r) => r.id !== id)
      setReports(next)
      setActiveId(next[0]?.id ?? '')
      toast.success('Interview report deleted.')
    } catch {
      toast.error('Failed to delete report.')
    }
  }

  return (
    <CopilotPageShell
      title="Interview Reports"
      description="Review detailed mock interview scores, track improvement over time, and export reports to PDF."
      actions={
        <Link
          href="/copilot/mock-interview"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          <Play size={13} />
          <span>New Mock Interview</span>
        </Link>
      }
    >
      {reports.length === 0 ? (
        <div className="premium-card p-10 text-center space-y-3">
          <FileBarChart2 size={28} className="mx-auto text-muted-foreground" />
          <h2 className="text-base font-bold text-foreground">No interview reports yet</h2>
          <p className="text-xs text-muted-foreground max-w-md mx-auto">
            Complete a mock interview to see technical vs communication breakdowns, score history
            charts, and downloadable PDF reports.
          </p>
          <Link
            href="/copilot/mock-interview"
            className="inline-flex rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground"
          >
            Start Your First Mock Interview
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Score History Chart */}
          {reports.length >= 2 && (
            <div className="premium-card p-5 space-y-3">
              <h2 className="text-sm font-bold text-foreground">
                Score History (Technical vs Communication)
              </h2>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={historyData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                    <Tooltip />
                    <Line type="monotone" dataKey="overall" stroke="#EA580C" strokeWidth={2} name="Overall" />
                    <Line type="monotone" dataKey="technical" stroke="#10B981" strokeWidth={2} name="Technical" />
                    <Line type="monotone" dataKey="communication" stroke="#6366F1" strokeWidth={2} name="Communication" />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Session Switcher */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {reports.map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => setActiveId(rec.id)}
                className={cn(
                  'shrink-0 rounded-xl border px-3.5 py-2 text-left text-xs cursor-pointer transition-colors',
                  activeId === rec.id
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-card text-foreground hover:bg-accent'
                )}
              >
                <p className="font-semibold max-w-[180px] truncate">{rec.targetRole}</p>
                <p className={cn('text-[10px]', activeId === rec.id ? 'opacity-80' : 'text-muted-foreground')}>
                  {rec.report?.overallScore ?? rec.overallScore ?? 0}/100 ·{' '}
                  {rec.completedAt ? formatDate(rec.completedAt) : 'Recent'}
                </p>
              </button>
            ))}
          </div>

          {/* Active Report Detail */}
          {active?.report && (
            <div className="space-y-5">
              <div className="premium-card p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-foreground">{active.targetRole}</h2>
                    <p className="text-xs text-muted-foreground">
                      {active.interviewType} · {active.difficulty} · {active.language}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(active)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer"
                    >
                      <Download size={13} />
                      <span>Download PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(active.id)}
                      className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                      title="Delete interview history"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-muted-foreground">{active.report.summary}</p>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-center">
                  {[
                    { label: 'Overall', val: active.report.overallScore },
                    { label: 'Technical', val: active.report.technicalScore },
                    { label: 'Relevance', val: active.report.relevanceScore },
                    { label: 'Comm.', val: active.report.communicationScore },
                    { label: 'Complete', val: active.report.completenessScore },
                    { label: 'Problem', val: active.report.problemSolvingScore },
                  ].map((s) => (
                    <div key={s.label} className="rounded-xl border border-border bg-muted/40 p-3">
                      <p className="text-[10px] text-muted-foreground">{s.label}</p>
                      <p className="text-xl font-bold text-foreground">{s.val}</p>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={dimensionData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="name" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <Tooltip />
                        <Bar dataKey="score" fill="#EA580C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={questionData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis dataKey="name" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                        <Tooltip />
                        <Bar dataKey="tech" fill="#10B981" name="Technical" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="comm" fill="#6366F1" name="Communication" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Per-Question Breakdown */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-foreground">Question-by-Question Review</h3>
                {active.questions.map((q) => {
                  const ans = active.answers.find((a) => a.questionId === q.id)
                  return (
                    <div key={q.id} className="premium-card p-5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-bold text-sm text-foreground">
                          Q{q.orderIndex}. {q.question}
                        </p>
                        {ans ? (
                          <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-semibold text-foreground">
                            {ans.overallScore}/100
                          </span>
                        ) : (
                          <span className="text-muted-foreground">Skipped</span>
                        )}
                      </div>
                      {ans && (
                        <>
                          <p className="text-muted-foreground">
                            <strong className="text-foreground">Your Answer: </strong>
                            {ans.editedTranscript || ans.originalText}
                          </p>
                          {ans.improvedAnswer && (
                            <p className="rounded-lg bg-muted/40 border border-border p-3 text-foreground">
                              <strong>Improved Answer: </strong>
                              {ans.improvedAnswer}
                            </p>
                          )}
                          {ans.evaluation?.explanation && (
                            <p className="text-muted-foreground">{ans.evaluation.explanation}</p>
                          )}
                        </>
                      )}
                      <div className="pt-1">
                        <Link
                          href="/copilot/coach"
                          className="font-semibold text-foreground hover:underline"
                        >
                          Practice Again in Coach →
                        </Link>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
