'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  CameraOff,
  Clock,
  Wifi,
  WifiOff,
  ShieldAlert,
  Maximize,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Volume2,
  Mic,
  StopCircle,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { BrandLogo } from '@/components/brand-logo'
import { SystemCheckPanel } from '@/components/exam/system-check-panel'
import { useProctoringMonitor } from '@/components/exam/use-proctoring-monitor'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import { INTERVIEW_STAGES } from '@/lib/assessment/types'
import {
  startMockInterviewAction,
  submitInterviewAnswerAction,
  finishMockInterviewAction,
} from '@/server/actions/copilot-phase2.actions'

interface InterviewMeta {
  id: string
  targetRole: string
  company: string | null
  interviewType: string
  difficulty: string
  language: string
  totalQuestions: number
  durationMinutes: number
  status: string
  violationCount: number
  jdId: string | null
  resumeId: string | null
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function InterviewWindowClient({ sessionId }: { sessionId: string }) {
  const [tabId] = useState(() =>
    typeof crypto !== 'undefined' ? crypto.randomUUID() : `int-${Date.now()}`
  )
  const [loading, setLoading] = useState(true)
  const [meta, setMeta] = useState<InterviewMeta | null>(null)
  const [candidateName, setCandidateName] = useState('Candidate')
  const [phase, setPhase] = useState<'preflight' | 'live' | 'receipt'>('preflight')
  const [activeInterviewId, setActiveInterviewId] = useState<string>(sessionId)
  const [currentQ, setCurrentQ] = useState<{
    id: string
    orderIndex: number
    question: string
    category: string
  } | null>(null)
  const [answerText, setAnswerText] = useState('')
  const [answerMode, setAnswerMode] = useState<'voice' | 'text'>('voice')
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(true)
  const [isOnline, setIsOnline] = useState(true)
  const [violationCount, setViolationCount] = useState(0)
  const [violationBanner, setViolationBanner] = useState<string | null>(null)
  const [receiptScore, setReceiptScore] = useState<number | null>(null)

  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null)
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)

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

  useEffect(() => {
    fetch(`/api/interviews/${sessionId}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.interview) {
          setMeta(json.interview)
          setCandidateName(json.candidateName || 'Candidate')
          setViolationCount(json.interview.violationCount ?? 0)
          if (json.interview.status === 'completed') {
            setReceiptScore(json.interview.overallScore ?? null)
            setPhase('receipt')
          } else if (Array.isArray(json.questions) && json.questions.length > 0) {
            const last = json.questions[json.questions.length - 1]
            setCurrentQ({
              id: last.id,
              orderIndex: last.orderIndex,
              question: last.question,
              category: last.category || 'Interview',
            })
          }
        }
      })
      .finally(() => setLoading(false))
  }, [sessionId])

  useEffect(() => {
    if (phase !== 'live') return
    const t = setInterval(() => setElapsed((prev) => prev + 1), 1000)
    return () => clearInterval(t)
  }, [phase])

  useEffect(() => {
    if (phase === 'live' && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current
    }
  }, [phase])

  const finalizeInterview = useCallback(async () => {
    setBusy(true)
    try {
      const res = await finishMockInterviewAction({
        interviewId: activeInterviewId,
        elapsedSeconds: elapsed,
      })
      stopAllMedia()
      setReceiptScore(res.overallScore)
      setPhase('receipt')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to finish interview.')
    } finally {
      setBusy(false)
    }
  }, [activeInterviewId, elapsed, stopAllMedia])

  const { cameraOk, screenOk } = useProctoringMonitor({
    enabled: phase === 'live',
    entityType: 'interview',
    entityId: activeInterviewId,
    tabId,
    cameraStream,
    screenStream,
    onFullscreenChange: setIsFullscreen,
    onConnectionChange: setIsOnline,
    onDuplicateSession: () =>
      setViolationBanner('Duplicate interview window detected. Keep only one active window.'),
    onViolation: ({ eventType, violationCount: count, maxViolations, action }) => {
      setViolationCount(count)
      if (action === 'auto_submit') {
        void finalizeInterview()
      } else {
        setViolationBanner(
          `Proctoring notice (${count}/${maxViolations}): ${eventType.replace('_', ' ')} logged.`
        )
      }
    },
  })

  const handleStart = async (streams: {
    cameraStream: MediaStream | null
    screenStream: MediaStream | null
  }) => {
    cameraStreamRef.current = streams.cameraStream
    screenStreamRef.current = streams.screenStream
    setCameraStream(streams.cameraStream)
    setScreenStream(streams.screenStream)
    setIsFullscreen(Boolean(document.fullscreenElement))

    if (!currentQ && meta) {
      setBusy(true)
      try {
        const started = await startMockInterviewAction({
          interviewType: meta.interviewType,
          targetRole: meta.targetRole,
          company: meta.company ?? undefined,
          jdId: meta.jdId,
          resumeId: meta.resumeId,
          language: meta.language,
          difficulty: meta.difficulty,
          mode: 'voice',
          totalQuestions: meta.totalQuestions,
          durationMinutes: meta.durationMinutes,
        })
        setActiveInterviewId(started.interviewId)
        setCurrentQ(started.currentQuestion)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not start AI interviewer.')
        setBusy(false)
        return
      } finally {
        setBusy(false)
      }
    }

    setPhase('live')
  }

  // Formal interview: submits answer silently and moves straight to next question without showing hints/answers!
  const handleSubmitResponse = async () => {
    if (!currentQ || !answerText.trim() || busy) return
    setBusy(true)
    try {
      const res = await submitInterviewAnswerAction({
        interviewId: activeInterviewId,
        questionId: currentQ.id,
        answerText: answerText.trim(),
        originalText: answerText.trim(),
        inputMode: answerMode,
        elapsedSeconds: elapsed,
      })
      setAnswerText('')
      if (res.isFinalQuestion || !res.nextQuestion) {
        await finalizeInterview()
      } else {
        setCurrentQ(res.nextQuestion)
        toast.success('Response recorded. Next question ready.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not record response.')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 size={28} className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (!meta) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-2xl border border-border bg-card p-6 text-center space-y-3">
          <AlertTriangle size={28} className="mx-auto text-destructive" />
          <p className="font-bold text-foreground">Interview session not found</p>
        </div>
      </div>
    )
  }

  if (phase === 'preflight') {
    return (
      <SystemCheckPanel
        entityType="interview"
        entityId={sessionId}
        title={`Mock Interview — ${meta.targetRole}`}
        subtitle={`${meta.interviewType} · ${meta.difficulty} · ${meta.language} · ${meta.totalQuestions} questions`}
        requireScreenShare={false}
        rules={[
          'Speak naturally in English or your selected regional/mixed language.',
          'Stay in fullscreen mode with your camera enabled throughout the interview.',
          'Coaching hints and model answers are hidden during formal interviews.',
          'Full technical vs communication feedback is generated after you finish.',
        ]}
        onReadyToStart={handleStart}
      />
    )
  }

  if (phase === 'receipt') {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 text-center space-y-5 shadow-xl">
          <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-foreground">Interview Completed</h1>
            <p className="text-xs text-muted-foreground">{meta.targetRole}</p>
          </div>
          {receiptScore !== null && (
            <p className="text-3xl font-bold text-foreground">{receiptScore}/100</p>
          )}
          <p className="text-xs text-muted-foreground">
            Your detailed feedback, transcripts, and suggested improved answers are ready in
            Unified Reports.
          </p>
          <button
            type="button"
            onClick={() => {
              if (window.opener && !window.opener.closed) {
                window.opener.location.href = '/copilot/interview-reports?tab=interviews'
                window.close()
              } else {
                window.location.href = '/copilot/interview-reports?tab=interviews'
              }
            }}
            className="w-full rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
          >
            Open Interview Report &amp; Close
          </button>
        </div>
      </div>
    )
  }

  const stageLabel =
    INTERVIEW_STAGES[Math.min(INTERVIEW_STAGES.length - 1, (currentQ?.orderIndex ?? 1) - 1)]

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      {/* FULLSCREEN OVERLAY */}
      {!isFullscreen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-border bg-card p-6 space-y-4">
            <AlertTriangle size={34} className="mx-auto text-amber-500" />
            <h2 className="text-lg font-bold text-foreground">Fullscreen Required</h2>
            <p className="text-xs text-muted-foreground">
              The interview is paused while fullscreen mode is exited. Click below to return.
            </p>
            <button
              type="button"
              onClick={() => {
                document.documentElement
                  .requestFullscreen()
                  .then(() => setIsFullscreen(true))
                  .catch(() => {})
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
            >
              <Maximize size={15} />
              <span>Return to Fullscreen</span>
            </button>
          </div>
        </div>
      )}

      {/* HEADER */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo iconOnly className="h-8 w-8" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-foreground truncate">
              {meta.targetRole} — {meta.interviewType}
            </p>
            <p className="text-[10px] text-muted-foreground truncate">
              {candidateName} · Stage: {stageLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs shrink-0">
          <span className="hidden md:inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
            {isOnline ? <Wifi size={12} /> : <WifiOff size={12} />}
            {isOnline ? 'Connected' : 'Offline'}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
            <ShieldAlert size={12} />
            Alerts: {violationCount}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-2 py-1 text-[11px] text-muted-foreground">
            {cameraOk ? <Camera size={12} /> : <CameraOff size={12} />}
            {cameraOk && screenOk ? 'Monitored' : 'Check Cam'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1 font-mono font-bold text-foreground">
            <Clock size={13} />
            {formatTimer(elapsed)}
          </span>
          <button
            type="button"
            onClick={finalizeInterview}
            disabled={busy}
            className="inline-flex items-center gap-1 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-600 dark:text-red-300 cursor-pointer"
          >
            <StopCircle size={12} />
            <span>End Interview</span>
          </button>
        </div>
      </header>

      {violationBanner && (
        <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs text-amber-700 dark:text-amber-300">
          <span>{violationBanner}</span>
          <button
            type="button"
            onClick={() => setViolationBanner(null)}
            className="font-semibold hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MAIN INTERVIEW ROOM */}
      <main className="flex-1 overflow-y-auto p-4 sm:p-6 pb-safe">
        <div className="mx-auto max-w-5xl grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          {/* AI Interviewer + Candidate Camera (side-by-side on phones to keep question visible) */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-border bg-card p-3 sm:p-6 flex flex-col items-center justify-center text-center space-y-2 sm:space-y-3">
              <div className="relative flex h-14 w-14 sm:h-24 sm:w-24 items-center justify-center rounded-full border-2 border-orange-500/50 bg-muted">
                <Volume2 className="h-6 w-6 sm:h-8 sm:w-8 text-orange-500" />
                <span className="absolute -bottom-1 rounded-full bg-emerald-600 px-1.5 sm:px-2 py-0.5 text-[8px] sm:text-[9px] font-bold uppercase text-white">
                  AI Host
                </span>
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-foreground">PadiCV Interviewer</p>
                <p className="text-[10px] sm:text-[11px] text-muted-foreground">Powered by Sarvam AI</p>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-border bg-black aspect-video lg:aspect-video relative">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover -scale-x-100"
              />
              <span className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 sm:px-2 py-0.5 text-[9px] sm:text-[10px] font-semibold text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                Camera
              </span>
            </div>
          </div>

          {/* Question & Response Panel */}
          <div className="lg:col-span-2 space-y-5">
            {currentQ && (
              <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-muted-foreground uppercase tracking-wider">
                    Question {currentQ.orderIndex} of {meta.totalQuestions}
                  </span>
                  <AudioPlayerControls
                    text={currentQ.question}
                    languageCode={meta.language}
                    label="Play Question"
                    autoPlay
                  />
                </div>
                <p className="text-lg font-semibold text-foreground leading-relaxed">
                  {currentQ.question}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  No hints or model answers are displayed during formal interviews. Detailed
                  evaluation will appear in your final report.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                <Mic size={14} className="text-orange-500" />
                <span>Your Response (Voice or Text)</span>
              </div>

              <VoiceRecorder
                languageCode={meta.language}
                mode="codemix"
                buttonLabel="Record Voice Answer"
                onTranscriptConfirmed={(text) => {
                  setAnswerText((prev) => (prev ? `${prev} ${text}` : text))
                  setAnswerMode('voice')
                }}
              />

              <textarea
                rows={4}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="Your transcribed speech appears here for quick review, or type your response..."
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitResponse}
                  disabled={busy || !answerText.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  <span>{busy ? 'Recording & Advancing...' : 'Submit & Next Question'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
