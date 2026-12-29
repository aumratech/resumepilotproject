'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  CameraOff,
  Clock,
  CheckCircle2,
  Wifi,
  WifiOff,
  ShieldAlert,
  Maximize,
  AlertTriangle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Eraser,
  Send,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react'
import { toast } from 'sonner'
import { BrandLogo } from '@/components/brand-logo'
import { SystemCheckPanel } from '@/components/exam/system-check-panel'
import { useProctoringMonitor } from '@/components/exam/use-proctoring-monitor'
import { CodeEditorPanel } from '@/components/exam/code-editor-panel'
import type { SafeQuestion, SavedAnswerState } from '@/lib/assessment/types'
import { cn } from '@/lib/utils'

interface SessionPayload {
  attempt: {
    id: string
    status: string
    startedAt: string | null
    endsAt: string | null
    submittedAt: string | null
    violationCount: number
    maxViolations: number
    consentAccepted: boolean
    percentage: number | null
  }
  candidateName: string
  assessment: {
    id: string
    title: string
    description: string | null
    category: string
    difficulty: string
    durationMinutes: number
    passingPercentage: number
    negativeMarking: number
    maxViolations: number
  }
  sections: Array<{ id: string; title: string; orderIndex: number }>
  questions: SafeQuestion[]
  answers: SavedAnswerState[]
  serverTime: string
  judge0Configured: boolean
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function isAnswered(ans?: SavedAnswerState): boolean {
  if (!ans) return false
  if (ans.code && ans.code.trim().length > 0) return true
  if (ans.response === null || ans.response === undefined) return false
  if (Array.isArray(ans.response)) return ans.response.length > 0
  return String(ans.response).trim().length > 0
}

export function AssessmentWindowClient({ attemptId }: { attemptId: string }) {
  const [tabId] = useState(() =>
    typeof crypto !== 'undefined' ? crypto.randomUUID() : `tab-${Date.now()}`
  )
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [data, setData] = useState<SessionPayload | null>(null)
  const [phase, setPhase] = useState<'preflight' | 'live' | 'receipt'>('preflight')
  const [answersMap, setAnswersMap] = useState<Record<string, SavedAnswerState>>({})
  const [currentIdx, setCurrentIdx] = useState(0)
  const [sidebarOpen, setSidebarOpen] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
  )
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'offline' | 'reconnecting'>('saved')
  const [isOnline, setIsOnline] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(true)
  const [duplicateAlert, setDuplicateAlert] = useState(false)
  const [violationBanner, setViolationBanner] = useState<string | null>(null)
  const [violationCount, setViolationCount] = useState(0)
  const [lockedOverlay, setLockedOverlay] = useState(false)
  const [remainingMs, setRemainingMs] = useState(0)
  const [showSubmitModal, setShowSubmitModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<{
    attemptId: string
    assessmentTitle: string
    status: string
    submittedAt: string
    percentage?: number
  } | null>(null)

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const endsAtMsRef = useRef<number | null>(null)
  const serverOffsetMsRef = useRef<number>(0)
  const pendingQueueRef = useRef<Map<string, SavedAnswerState>>(new Map())
  const codeDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const submittingRef = useRef(false)

  const stopAllMedia = useCallback(() => {
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop())
    screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    cameraStreamRef.current = null
    screenStreamRef.current = null
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    }
  }, [])

  useEffect(() => {
    return () => {
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const submitAssessment = useCallback(
    async (reason: 'user_submit' | 'time_expired' | 'violation_limit' = 'user_submit') => {
      if (submittingRef.current) return
      submittingRef.current = true
      setSubmitting(true)
      try {
        // Flush any queued offline answers first
        for (const ans of pendingQueueRef.current.values()) {
          await fetch(`/api/assessments/${attemptId}/answer`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(ans),
          }).catch(() => {})
        }
        pendingQueueRef.current.clear()

        const res = await fetch(`/api/assessments/${attemptId}/submit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        })
        const json = await res.json()
        stopAllMedia()
        setShowSubmitModal(false)
        setReceipt({
          attemptId: json.attemptId || attemptId,
          assessmentTitle: json.assessmentTitle || data?.assessment.title || 'Assessment',
          status: json.status || 'submitted',
          submittedAt: json.submittedAt || new Date().toISOString(),
          percentage: json.percentage ?? json.report?.percentage,
        })
        setPhase('receipt')
      } catch {
        toast.error('Submission failed. Please retry while connected.')
        submittingRef.current = false
      } finally {
        setSubmitting(false)
      }
    },
    [attemptId, data, stopAllMedia]
  )

  const loadSession = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/assessments/${attemptId}/session`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Could not load assessment session.')
      const payload = json as SessionPayload
      setData(payload)
      setViolationCount(payload.attempt.violationCount ?? 0)

      serverOffsetMsRef.current = new Date(payload.serverTime).getTime() - Date.now()
      if (payload.attempt.endsAt) {
        endsAtMsRef.current = new Date(payload.attempt.endsAt).getTime()
        setRemainingMs(Math.max(0, endsAtMsRef.current - (Date.now() + serverOffsetMsRef.current)))
      }

      const map: Record<string, SavedAnswerState> = {}
      for (const a of payload.answers) map[a.questionId] = a
      setAnswersMap(map)

      if (['submitted', 'auto_submitted'].includes(payload.attempt.status)) {
        setReceipt({
          attemptId: payload.attempt.id,
          assessmentTitle: payload.assessment.title,
          status: payload.attempt.status,
          submittedAt: payload.attempt.submittedAt || new Date().toISOString(),
          percentage: payload.attempt.percentage ?? undefined,
        })
        setPhase('receipt')
      } else if (payload.attempt.status === 'expired') {
        void submitAssessment('time_expired')
      } else {
        // Require system check again on refresh/recovery
        setPhase('preflight')
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load assessment.')
    } finally {
      setLoading(false)
    }
  }, [attemptId, submitAssessment])

  useEffect(() => {
    const id = setTimeout(() => {
      void loadSession()
    }, 0)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId])

  const persistAnswer = useCallback(
    async (state: SavedAnswerState) => {
      pendingQueueRef.current.set(state.questionId, state)
      if (!navigator.onLine) {
        setSaveState('offline')
        return
      }
      setSaveState('saving')
      try {
        const res = await fetch(`/api/assessments/${attemptId}/answer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(state),
        })
        if (res.status === 409) {
          void submitAssessment('time_expired')
          return
        }
        if (res.ok) {
          pendingQueueRef.current.delete(state.questionId)
          setSaveState('saved')
        } else {
          setSaveState('offline')
        }
      } catch {
        setSaveState('offline')
      }
    },
    [attemptId, submitAssessment]
  )

  // Flush queued answers on reconnect
  useEffect(() => {
    if (isOnline && pendingQueueRef.current.size > 0 && phase === 'live') {
      const flush = async () => {
        setSaveState('reconnecting')
        for (const item of Array.from(pendingQueueRef.current.values())) {
          await persistAnswer(item)
        }
      }
      void flush()
    }
  }, [isOnline, phase, persistAnswer])

  // Server-synchronized countdown timer
  useEffect(() => {
    if (phase !== 'live' || !endsAtMsRef.current) return
    const timer = setInterval(() => {
      const nowServer = Date.now() + serverOffsetMsRef.current
      const rem = Math.max(0, (endsAtMsRef.current ?? nowServer) - nowServer)
      setRemainingMs(rem)
      if (rem <= 0) {
        clearInterval(timer)
        toast.error('Time expired — submitting your saved answers automatically.')
        void submitAssessment('time_expired')
      }
    }, 1000)
    return () => clearInterval(timer)
  }, [phase, submitAssessment])

  // Periodic server heartbeat (every 20s)
  useEffect(() => {
    if (phase !== 'live') return
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/assessments/${attemptId}/heartbeat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tabId }),
        })
        if (res.ok) {
          const hb = await res.json()
          serverOffsetMsRef.current = new Date(hb.serverTime).getTime() - Date.now()
          if (hb.endsAt) endsAtMsRef.current = new Date(hb.endsAt).getTime()
          if (hb.expired) void submitAssessment('time_expired')
          if (hb.duplicateTab) setDuplicateAlert(true)
        }
      } catch {
        setIsOnline(false)
      }
    }, 20_000)
    return () => clearInterval(id)
  }, [phase, attemptId, tabId, submitAssessment])

  const { cameraOk, screenOk } = useProctoringMonitor({
    enabled: phase === 'live',
    entityType: 'assessment',
    entityId: attemptId,
    tabId,
    cameraStream,
    screenStream,
    onFullscreenChange: setIsFullscreen,
    onConnectionChange: setIsOnline,
    onDuplicateSession: () => setDuplicateAlert(true),
    onViolation: ({ eventType, violationCount: count, maxViolations, action }) => {
      setViolationCount(count)
      if (action === 'auto_submit') {
        toast.error('Maximum violation threshold reached. Auto-submitting assessment.')
        void submitAssessment('violation_limit')
      } else if (action === 'final_lock') {
        setLockedOverlay(true)
        setViolationBanner(
          `Final warning (${count}/${maxViolations}): ${eventType.replace('_', ' ')} detected. Next violation will auto-submit.`
        )
      } else {
        setViolationBanner(
          `Warning (${count}/${maxViolations}): ${eventType.replace('_', ' ')} recorded.`
        )
      }
    },
  })

  useEffect(() => {
    if (phase === 'live' && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current
    }
  }, [phase])

  const handleReadyToStart = async (streams: {
    cameraStream: MediaStream | null
    screenStream: MediaStream | null
  }) => {
    cameraStreamRef.current = streams.cameraStream
    screenStreamRef.current = streams.screenStream
    setCameraStream(streams.cameraStream)
    setScreenStream(streams.screenStream)

    const res = await fetch(`/api/assessments/${attemptId}/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consentAccepted: true, tabId }),
    })
    const json = await res.json()
    if (!res.ok) {
      toast.error(json.error || 'Unable to start assessment.')
      return
    }
    serverOffsetMsRef.current = new Date(json.serverTime).getTime() - Date.now()
    endsAtMsRef.current = new Date(json.endsAt).getTime()
    setRemainingMs(Math.max(0, endsAtMsRef.current - (Date.now() + serverOffsetMsRef.current)))
    setIsFullscreen(Boolean(document.fullscreenElement))
    setPhase('live')
  }

  const questions = useMemo(() => data?.questions ?? [], [data?.questions])
  const currentQ = questions[currentIdx]
  const currentAns = currentQ ? answersMap[currentQ.id] : undefined

  const updateAnswer = (partial: Partial<SavedAnswerState>, debounce = false) => {
    if (!currentQ) return
    const prev = answersMap[currentQ.id] ?? {
      questionId: currentQ.id,
      response: null,
      code: null,
      codeLanguage: null,
      markedForReview: false,
      visited: true,
      timeSpentSeconds: 0,
    }
    const next: SavedAnswerState = { ...prev, ...partial, visited: true }
    setAnswersMap((m) => ({ ...m, [currentQ.id]: next }))

    if (debounce) {
      if (codeDebounceRef.current) clearTimeout(codeDebounceRef.current)
      codeDebounceRef.current = setTimeout(() => void persistAnswer(next), 900)
    } else {
      void persistAnswer(next)
    }
  }

  const stats = useMemo(() => {
    const answered = questions.filter((q) => isAnswered(answersMap[q.id])).length
    const review = questions.filter((q) => answersMap[q.id]?.markedForReview).length
    const unanswered = questions.length - answered
    return { total: questions.length, answered, unanswered, review }
  }, [questions, answersMap])

  const sectionSummary = useMemo(() => {
    const map = new Map<string, { title: string; total: number; answered: number }>()
    for (const q of questions) {
      const s = map.get(q.sectionTitle) ?? { title: q.sectionTitle, total: 0, answered: 0 }
      s.total += 1
      if (isAnswered(answersMap[q.id])) s.answered += 1
      map.set(q.sectionTitle, s)
    }
    return Array.from(map.values())
  }, [questions, answersMap])

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (loadError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-border bg-card p-6 text-center space-y-3">
          <AlertTriangle size={28} className="mx-auto text-destructive" />
          <p className="font-bold text-foreground">Unable to open assessment</p>
          <p className="text-xs text-muted-foreground">{loadError}</p>
          <button
            type="button"
            onClick={() => window.close()}
            className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer"
          >
            Close Window
          </button>
        </div>
      </div>
    )
  }

  if (phase === 'preflight') {
    return (
      <SystemCheckPanel
        entityType="assessment"
        entityId={attemptId}
        title={data.assessment.title}
        subtitle={`${data.assessment.category} · ${data.assessment.difficulty} · ${data.assessment.durationMinutes} min · ${questions.length} questions`}
        rules={[
          'Keep this window in fullscreen mode throughout the assessment.',
          'Do not switch tabs, open other applications, or disconnect camera/screen share.',
          'Answers auto-save continuously and the timer is controlled by the server.',
          'Do not copy/paste external solutions into assessment inputs.',
        ]}
        onReadyToStart={handleReadyToStart}
      />
    )
  }

  if (phase === 'receipt' && receipt) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center space-y-5 shadow-xl">
          <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground">Assessment Submitted</h1>
            <p className="text-xs text-muted-foreground">{receipt.assessmentTitle}</p>
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4 text-left text-xs space-y-1.5">
            <p>
              <span className="text-muted-foreground">Attempt ID: </span>
              <span className="font-mono font-semibold text-foreground">{receipt.attemptId}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Status: </span>
              <span className="font-semibold text-foreground capitalize">
                {receipt.status.replace('_', ' ')}
              </span>
            </p>
            <p>
              <span className="text-muted-foreground">Submitted: </span>
              <span className="font-semibold text-foreground">
                {new Date(receipt.submittedAt).toLocaleString()}
              </span>
            </p>
            {receipt.percentage !== undefined && (
              <p>
                <span className="text-muted-foreground">Score: </span>
                <span className="font-bold text-foreground">{receipt.percentage}%</span>
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                if (window.opener && !window.opener.closed) {
                  window.opener.location.href = '/copilot/interview-reports?tab=assessments'
                  window.close()
                } else {
                  window.location.href = '/copilot/interview-reports?tab=assessments'
                }
              }}
              className="w-full rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
            >
              View Full Report &amp; Close
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      {/* FULLSCREEN EXIT ENFORCEMENT OVERLAY */}
      {!isFullscreen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <AlertTriangle size={34} className="mx-auto text-amber-500" />
            <h2 className="text-lg font-bold text-foreground">Fullscreen Required</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Assessment questions are hidden while fullscreen mode is exited. This incident has
              been logged. The server timer continues running.
            </p>
            <button
              type="button"
              onClick={() => {
                document.documentElement
                  .requestFullscreen()
                  .then(() => setIsFullscreen(true))
                  .catch(() => toast.error('Browser blocked fullscreen. Try pressing F11 or clicking again.'))
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
            >
              <Maximize size={15} />
              <span>Return to Fullscreen</span>
            </button>
          </div>
        </div>
      )}

      {/* TEMPORARY LOCK ON 2nd VIOLATION */}
      {lockedOverlay && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-red-500/40 bg-card p-6 space-y-4">
            <ShieldAlert size={34} className="mx-auto text-red-500" />
            <h2 className="text-lg font-bold text-foreground">Final Proctoring Warning</h2>
            <p className="text-xs text-muted-foreground">
              {violationBanner || 'A proctoring violation occurred.'} One more confirmed violation
              will automatically submit your assessment.
            </p>
            <button
              type="button"
              onClick={() => setLockedOverlay(false)}
              className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground cursor-pointer"
            >
              Acknowledge &amp; Resume
            </button>
          </div>
        </div>
      )}

      {/* TOP HEADER */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo iconOnly className="h-8 w-8" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">{data.assessment.title}</p>
            <p className="text-[10px] text-muted-foreground truncate">
              {data.candidateName} · {currentQ?.sectionTitle ?? 'General'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          <span
            className={cn(
              'hidden md:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium',
              saveState === 'offline'
                ? 'border-red-500/40 bg-red-500/10 text-red-500'
                : 'border-border bg-muted/40 text-muted-foreground'
            )}
          >
            {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {saveState === 'saving'
              ? 'Saving...'
              : saveState === 'offline'
              ? 'Connection lost'
              : saveState === 'reconnecting'
              ? 'Reconnecting...'
              : 'All changes saved'}
          </span>

          <span
            className={cn(
              'hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium',
              violationCount > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-border bg-muted/40 text-muted-foreground'
            )}
          >
            <ShieldAlert size={12} />
            Violations: {violationCount}/{data.attempt.maxViolations}
          </span>

          <span
            className={cn(
              'hidden sm:inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium',
              cameraOk && screenOk
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                : 'border-red-500/40 bg-red-500/10 text-red-500'
            )}
          >
            {cameraOk ? <Camera size={12} /> : <CameraOff size={12} />}
            {cameraOk ? (screenOk ? 'Proctored' : 'Screen Off') : 'Cam Off'}
          </span>

          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold',
              remainingMs < 300_000
                ? 'border-red-500/40 bg-red-500/10 text-red-500'
                : 'border-border bg-background text-foreground'
            )}
          >
            <Clock size={13} />
            {formatClock(remainingMs)}
          </span>

          <button
            type="button"
            onClick={() => setShowSubmitModal(true)}
            className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
          >
            Submit Test
          </button>
        </div>
      </header>

      {/* Banners */}
      {(duplicateAlert || violationBanner) && (
        <div className="flex items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <span>
            {duplicateAlert
              ? 'Another tab opened this assessment session. Keep only one active window.'
              : violationBanner}
          </span>
          <button
            type="button"
            onClick={() => {
              setDuplicateAlert(false)
              setViolationBanner(null)
            }}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN BODY */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Mobile Backdrop for Question Palette Drawer */}
        {sidebarOpen && (
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 z-20 bg-black/50 lg:hidden"
          />
        )}

        {/* LEFT QUESTION PALETTE (Overlay drawer on < lg, docked sidebar on lg+) */}
        {sidebarOpen && (
          <aside className="fixed inset-y-0 left-0 z-30 w-64 shrink-0 border-r border-border bg-card overflow-y-auto p-4 space-y-4 shadow-2xl lg:static lg:z-auto lg:shadow-none">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Questions ({stats.answered}/{stats.total})
              </p>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                aria-label="Collapse question panel"
              >
                <PanelLeftClose size={14} />
              </button>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {questions.map((q, idx) => {
                const ans = answersMap[q.id]
                const answered = isAnswered(ans)
                const marked = Boolean(ans?.markedForReview)
                const visited = Boolean(ans?.visited) || idx === currentIdx
                const isCurrent = idx === currentIdx

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    aria-label={`Question ${idx + 1} (${
                      isCurrent
                        ? 'Current'
                        : marked
                        ? 'Marked for review'
                        : answered
                        ? 'Answered'
                        : visited
                        ? 'Unanswered'
                        : 'Not visited'
                    })`}
                    className={cn(
                      'h-8 rounded-lg border text-xs font-bold cursor-pointer transition-all',
                      isCurrent
                        ? 'border-blue-500 bg-blue-500 text-white'
                        : marked
                        ? 'border-purple-500 bg-purple-500/20 text-purple-700 dark:text-purple-300'
                        : answered
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                        : visited
                        ? 'border-red-500/60 bg-red-500/15 text-red-700 dark:text-red-300'
                        : 'border-border bg-muted text-muted-foreground'
                    )}
                  >
                    {idx + 1}
                  </button>
                )
              })}
            </div>

            <div className="space-y-1.5 border-t border-border pt-3 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Answered
                </span>
                <span className="font-semibold text-foreground">{stats.answered}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm bg-red-500" /> Unanswered
                </span>
                <span className="font-semibold text-foreground">{stats.unanswered}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm bg-purple-500" /> Marked for review
                </span>
                <span className="font-semibold text-foreground">{stats.review}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" /> Current
                </span>
                <span className="font-semibold text-foreground">Q{currentIdx + 1}</span>
              </div>
            </div>
          </aside>
        )}

        {/* MAIN QUESTION AREA */}
        <main className="relative flex-1 overflow-y-auto p-6 pb-28">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="mb-4 inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs text-foreground cursor-pointer"
            >
              <PanelLeftOpen size={13} />
              <span>Show Palette</span>
            </button>
          )}

          {currentQ && (
            <div className="mx-auto max-w-4xl space-y-5 select-text">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-primary px-2.5 py-0.5 text-xs font-bold text-primary-foreground">
                    Q{currentIdx + 1}
                  </span>
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {currentQ.difficulty}
                  </span>
                  <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                    {currentQ.format.replace('_', ' ')}
                  </span>
                  <span className="text-xs font-semibold text-foreground">
                    {currentQ.marks} mark(s)
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">{currentQ.topic}</span>
              </div>

              <div
                className={cn(
                  'text-sm sm:text-base font-medium text-foreground leading-relaxed whitespace-pre-wrap',
                  currentQ.format === 'coding' && 'hidden lg:block'
                )}
              >
                {currentQ.prompt}
              </div>

              {/* ANSWER INPUTS BY FORMAT */}
              {currentQ.format === 'single_choice' && (
                <div className="space-y-2">
                  {currentQ.options.map((opt, oi) => (
                    <label
                      key={oi}
                      className={cn(
                        'flex items-center gap-3 rounded-xl border p-3.5 text-sm cursor-pointer transition-colors',
                        currentAns?.response === oi
                          ? 'border-primary bg-primary/10 text-foreground font-medium'
                          : 'border-border bg-card text-foreground hover:bg-accent'
                      )}
                    >
                      <input
                        type="radio"
                        name={`q-${currentQ.id}`}
                        checked={currentAns?.response === oi}
                        onChange={() => updateAnswer({ response: oi })}
                        className="accent-primary"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              )}

              {currentQ.format === 'multiple_choice' && (
                <div className="space-y-2">
                  {currentQ.options.map((opt, oi) => {
                    const selectedArr = Array.isArray(currentAns?.response)
                      ? (currentAns.response as number[])
                      : []
                    const checked = selectedArr.includes(oi)
                    return (
                      <label
                        key={oi}
                        className={cn(
                          'flex items-center gap-3 rounded-xl border p-3.5 text-sm cursor-pointer',
                          checked
                            ? 'border-primary bg-primary/10 text-foreground font-medium'
                            : 'border-border bg-card text-foreground hover:bg-accent'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? selectedArr.filter((v) => v !== oi)
                              : [...selectedArr, oi]
                            updateAnswer({ response: next })
                          }}
                          className="accent-primary"
                        />
                        <span>{opt}</span>
                      </label>
                    )
                  })}
                </div>
              )}

              {(currentQ.format === 'numerical' || currentQ.format === 'fill_blank') && (
                <input
                  type={currentQ.format === 'numerical' ? 'number' : 'text'}
                  value={currentAns?.response !== undefined && currentAns?.response !== null ? String(currentAns.response) : ''}
                  onChange={(e) =>
                    updateAnswer({ response: e.target.value }, true)
                  }
                  placeholder={
                    currentQ.format === 'numerical'
                      ? 'Enter numerical answer...'
                      : 'Fill in the blank...'
                  }
                  className="w-full max-w-md rounded-xl border border-border bg-card px-4 py-2.5 text-sm text-foreground"
                />
              )}

              {(currentQ.format === 'descriptive' ||
                currentQ.format === 'case_study' ||
                currentQ.format === 'sql') && (
                <textarea
                  rows={6}
                  value={currentAns?.response ? String(currentAns.response) : ''}
                  onChange={(e) => updateAnswer({ response: e.target.value }, true)}
                  placeholder={
                    currentQ.format === 'sql'
                      ? 'Write your SQL query here...'
                      : 'Type your complete answer here...'
                  }
                  className={cn(
                    'w-full rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground',
                    currentQ.format === 'sql' && 'font-mono'
                  )}
                />
              )}

              {currentQ.format === 'coding' && (
                <CodeEditorPanel
                  attemptId={attemptId}
                  questionId={currentQ.id}
                  initialCode={currentAns?.code}
                  initialLanguage={currentAns?.codeLanguage}
                  starterCodeMap={currentQ.starterCode}
                  sampleTestCases={currentQ.sampleTestCases}
                  judge0Configured={data.judge0Configured}
                  problemContent={
                    <div className="text-sm font-medium text-foreground leading-relaxed whitespace-pre-wrap">
                      {currentQ.prompt}
                    </div>
                  }
                  onCodeChange={(code, lang) =>
                    updateAnswer({ code, codeLanguage: lang }, true)
                  }
                />
              )}
            </div>
          )}

          {/* Compact Floating Live Camera Preview */}
          <div className="fixed bottom-16 right-3 sm:right-4 z-10 h-16 w-24 sm:h-24 sm:w-36 overflow-hidden rounded-xl border border-border bg-black shadow-xl">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover -scale-x-100"
            />
            <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-semibold text-white">
              <span className={cn('h-1.5 w-1.5 rounded-full', cameraOk ? 'bg-red-500 animate-pulse' : 'bg-zinc-500')} />
              LIVE
            </span>
          </div>
        </main>
      </div>

      {/* BOTTOM CONTROLS */}
      <footer className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-t border-border bg-card px-3 sm:px-4 py-2 pb-safe">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={currentIdx === 0}
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground cursor-pointer disabled:opacity-40"
          >
            <ChevronLeft size={14} />
            Previous
          </button>
          <button
            type="button"
            onClick={() => updateAnswer({ response: null, code: null })}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <Eraser size={13} />
            <span className="hidden sm:inline">Clear Response</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              updateAnswer({ markedForReview: true })
              if (currentIdx < questions.length - 1) setCurrentIdx((i) => i + 1)
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-purple-500/40 bg-purple-500/10 px-3 py-1.5 text-xs font-semibold text-purple-700 dark:text-purple-300 cursor-pointer"
          >
            <Flag size={12} />
            <span className="hidden sm:inline">Mark &amp; Next</span>
          </button>
          {currentIdx < questions.length - 1 ? (
            <button
              type="button"
              onClick={() => {
                if (currentAns) void persistAnswer(currentAns)
                setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground cursor-pointer"
            >
              <span>Save &amp; Next</span>
              <ChevronRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              <Send size={12} />
              <span>Review &amp; Submit</span>
            </button>
          )}
        </div>
      </footer>

      {/* SUBMISSION CONFIRMATION MODAL */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-2xl">
            <h2 className="text-lg font-bold text-foreground">Confirm Final Submission</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Total Questions</p>
                <p className="text-xl font-bold text-foreground">{stats.total}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Answered</p>
                <p className="text-xl font-bold text-emerald-500">{stats.answered}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Unanswered</p>
                <p className="text-xl font-bold text-red-500">{stats.unanswered}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3">
                <p className="text-muted-foreground">Marked for Review</p>
                <p className="text-xl font-bold text-purple-500">{stats.review}</p>
              </div>
            </div>

            <div className="space-y-1 text-xs">
              {sectionSummary.map((s) => (
                <div key={s.title} className="flex items-center justify-between text-muted-foreground">
                  <span>{s.title}</span>
                  <span className="font-semibold text-foreground">
                    {s.answered}/{s.total} answered
                  </span>
                </div>
              ))}
              <p className="pt-2 font-mono text-muted-foreground">
                Remaining Time: <strong className="text-foreground">{formatClock(remainingMs)}</strong>
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground cursor-pointer"
              >
                Return to Assessment
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitAssessment('user_submit')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 size={13} className="animate-spin" />}
                <span>Confirm Final Submission</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
