'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Play,
  Pause,
  SkipForward,
  StopCircle,
  Loader2,
  Languages,
  Clock,
  CheckCircle2,
  Mic,
  Keyboard,
  Send,
} from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import { translateTextClient } from '@/lib/sarvam/voice-api'
import {
  startMockInterviewAction,
  submitInterviewAnswerAction,
  skipInterviewQuestionAction,
  finishMockInterviewAction,
} from '@/server/actions/copilot-phase2.actions'
import { cn } from '@/lib/utils'

const INTERVIEW_TYPES = [
  'Resume-Based Interview',
  'JD-Based Interview',
  'Technical Interview',
  'HR Interview',
  'Behavioural Interview',
  'Project-Based Interview',
  'Communication Interview',
  'Skill-Specific Interview',
  'Mixed Interview',
]

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced', 'Adaptive']

interface ActiveQuestion {
  id: string
  orderIndex: number
  question: string
  category: string
  difficulty: string
  isFollowUp: boolean
}

interface EvaluationResult {
  technicalScore: number
  communicationScore: number
  relevanceScore: number
  completenessScore: number
  problemSolvingScore: number
  overallScore: number
  strengths: string[]
  weaknesses: string[]
  missingConcepts: string[]
  improvedAnswer: string
  explanation: string
}

function formatTimer(secs: number): string {
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function MockInterviewClient({
  jds,
  resumes,
  initialJdId,
  initialSkill,
  defaultLanguage,
  defaultSpeaker,
}: {
  jds: CopilotJdOption[]
  resumes: Array<{ id: string; title: string }>
  initialJdId: string
  initialSkill: string
  defaultLanguage: string
  defaultSpeaker: string
}) {
  const router = useRouter()
  const [selectedJdId, setSelectedJdId] = useState(initialJdId)
  const [selectedResumeId, setSelectedResumeId] = useState(resumes[0]?.id ?? '')
  const [interviewType, setInterviewType] = useState(
    initialSkill ? 'Skill-Specific Interview' : 'JD-Based Interview'
  )
  const [targetRole, setTargetRole] = useState(
    () => jds.find((j) => j.id === initialJdId)?.title ?? 'Software Engineer'
  )
  const [company, setCompany] = useState(
    () => jds.find((j) => j.id === initialJdId)?.company ?? ''
  )
  const [language, setLanguage] = useState(defaultLanguage)
  const [difficulty, setDifficulty] = useState('Intermediate')
  const [mode, setMode] = useState<'voice' | 'text'>('voice')
  const [totalQuestions, setTotalQuestions] = useState(5)
  const [durationMinutes, setDurationMinutes] = useState(20)
  const [focusSkill, setFocusSkill] = useState(initialSkill)

  // Session state
  const [interviewId, setInterviewId] = useState<string | null>(null)
  const [currentQ, setCurrentQ] = useState<ActiveQuestion | null>(null)
  const [translatedQ, setTranslatedQ] = useState<string | null>(null)
  const [answerText, setAnswerText] = useState('')
  const [answerOrigin, setAnswerOrigin] = useState<'voice' | 'text'>('text')
  const [lastEval, setLastEval] = useState<EvaluationResult | null>(null)
  const [pendingNextQ, setPendingNextQ] = useState<ActiveQuestion | null>(null)
  const [isFinal, setIsFinal] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(false)
  const [translating, setTranslating] = useState(false)

  useEffect(() => {
    if (!interviewId || paused) return
    const timer = setInterval(() => setElapsed((prev) => prev + 1), 1000)
    return () => clearInterval(timer)
  }, [interviewId, paused])

  const handleSelectJd = (id: string) => {
    setSelectedJdId(id)
    const found = jds.find((j) => j.id === id)
    if (found) {
      setTargetRole(found.title)
      setCompany(found.company ?? '')
    }
  }

  const handleStart = async () => {
    setBusy(true)
    try {
      const res = await startMockInterviewAction({
        interviewType,
        targetRole,
        company,
        jdId: selectedJdId || null,
        resumeId: selectedResumeId || null,
        language,
        difficulty,
        mode,
        totalQuestions,
        durationMinutes,
        focusSkill: focusSkill.trim() || undefined,
      })
      setInterviewId(res.interviewId)
      setCurrentQ(res.currentQuestion)
      setTranslatedQ(null)
      setLastEval(null)
      setPendingNextQ(null)
      setIsFinal(false)
      setElapsed(0)
      setPaused(false)
      setAnswerText('')
      toast.success('Mock interview started!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start interview.')
    } finally {
      setBusy(false)
    }
  }

  const handleTranslateQ = async () => {
    if (!currentQ) return
    setTranslating(true)
    try {
      const target = language === 'en-IN' ? 'te-IN' : 'en-IN'
      const t = await translateTextClient({
        input: currentQ.question,
        sourceLanguageCode: 'auto',
        targetLanguageCode: target,
      })
      setTranslatedQ(t)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Translation failed.')
    } finally {
      setTranslating(false)
    }
  }

  const handleSubmitAnswer = async () => {
    if (!interviewId || !currentQ || !answerText.trim()) {
      toast.error('Please speak or type your answer first.')
      return
    }
    setBusy(true)
    try {
      const res = await submitInterviewAnswerAction({
        interviewId,
        questionId: currentQ.id,
        answerText: answerText.trim(),
        originalText: answerText.trim(),
        inputMode: answerOrigin,
        elapsedSeconds: elapsed,
      })
      setLastEval(res.evaluation)
      setPendingNextQ(res.nextQuestion)
      setIsFinal(res.isFinalQuestion)
      toast.success(`Answer scored: ${res.evaluation.overallScore}/100`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not evaluate answer.')
    } finally {
      setBusy(false)
    }
  }

  const handleNext = () => {
    if (!pendingNextQ) return
    setCurrentQ(pendingNextQ)
    setPendingNextQ(null)
    setLastEval(null)
    setTranslatedQ(null)
    setAnswerText('')
    setAnswerOrigin('text')
  }

  const handleSkip = async () => {
    if (!interviewId || !currentQ) return
    setBusy(true)
    try {
      const res = await skipInterviewQuestionAction({
        interviewId,
        questionId: currentQ.id,
      })
      if (res.isFinalQuestion || !res.nextQuestion) {
        await handleEnd()
      } else {
        setCurrentQ(res.nextQuestion)
        setTranslatedQ(null)
        setLastEval(null)
        setAnswerText('')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not skip question.')
    } finally {
      setBusy(false)
    }
  }

  const handleEnd = async () => {
    if (!interviewId) return
    setBusy(true)
    try {
      await finishMockInterviewAction({ interviewId, elapsedSeconds: elapsed })
      toast.success('Interview completed! Opening your report...')
      router.push('/copilot/interview-reports')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not finalize report.')
      setBusy(false)
    }
  }

  return (
    <CopilotPageShell
      title="AI Mock Interview"
      description="Practice multilingual voice or text interviews with adaptive follow-up questions, Bulbul voice playback, and fair technical vs communication scoring."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={handleSelectJd}
    >
      {!interviewId || !currentQ ? (
        <div className="premium-card p-6 space-y-5">
          <h2 className="text-base font-bold text-foreground">Configure Your Interview</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Interview Type</label>
              <select
                value={interviewType}
                onChange={(e) => setInterviewType(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                {INTERVIEW_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Target Role</label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Data Analyst"
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Company (optional)</label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="e.g. Infosys"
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
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Questions</label>
              <input
                type="number"
                min={2}
                max={12}
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value) || 5)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Duration (mins)</label>
              <input
                type="number"
                min={5}
                max={90}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 20)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Focus Skill (optional)</label>
              <input
                type="text"
                value={focusSkill}
                onChange={(e) => setFocusSkill(e.target.value)}
                placeholder="e.g. SQL Joins"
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

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('voice')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold cursor-pointer',
                    mode === 'voice'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-accent'
                  )}
                >
                  <Mic size={14} />
                  Voice
                </button>
                <button
                  type="button"
                  onClick={() => setMode('text')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold cursor-pointer',
                    mode === 'text'
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-accent'
                  )}
                >
                  <Keyboard size={14} />
                  Text
                </button>
              </div>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Technical accuracy and English communication are scored independently. No confidence,
            emotion, or accent scoring is performed.
          </p>

          <button
            type="button"
            onClick={handleStart}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
            <span>{busy ? 'Preparing Question...' : 'Start Interview'}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Status & Controls Bar */}
          <div className="premium-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <span className="font-bold text-foreground">
                Question {currentQ.orderIndex} / {totalQuestions}
              </span>
              <span className="flex items-center gap-1 font-mono text-muted-foreground">
                <Clock size={13} />
                {formatTimer(elapsed)} / {durationMinutes}:00
              </span>
              <span className="hidden sm:inline rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {currentQ.isFollowUp ? 'Follow-up' : currentQ.category}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
              >
                {paused ? <Play size={12} /> : <Pause size={12} />}
                <span>{paused ? 'Resume' : 'Pause'}</span>
              </button>
              <button
                type="button"
                onClick={handleTranslateQ}
                disabled={translating}
                className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
              >
                <Languages size={12} />
                <span>{translating ? 'Translating...' : 'Translate'}</span>
              </button>
              {!lastEval && (
                <button
                  type="button"
                  onClick={handleSkip}
                  disabled={busy}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
                >
                  <SkipForward size={12} />
                  <span>Skip</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleEnd}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs font-semibold text-destructive hover:bg-destructive/20 cursor-pointer"
              >
                <StopCircle size={12} />
                <span>End Interview</span>
              </button>
            </div>
          </div>

          {/* Progress Bar */}
          <div className="h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{
                width: `${Math.round((currentQ.orderIndex / Math.max(1, totalQuestions)) * 100)}%`,
              }}
            />
          </div>

          {/* Question Card */}
          <div className="premium-card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <p className="text-lg font-semibold text-foreground leading-relaxed flex-1">
                {currentQ.question}
              </p>
              <AudioPlayerControls
                text={currentQ.question}
                languageCode={language}
                speaker={defaultSpeaker}
                label="Repeat Question"
                autoPlay={mode === 'voice'}
              />
            </div>

            {translatedQ && (
              <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm text-foreground">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                  Translation
                </p>
                {translatedQ}
              </div>
            )}
          </div>

          {/* Answer Input */}
          {!lastEval && !paused && (
            <div className="premium-card p-5 space-y-4">
              <VoiceRecorder
                languageCode={language}
                mode="codemix"
                buttonLabel="Speak Answer (Saaras STT)"
                onTranscriptConfirmed={(text) => {
                  setAnswerText((prev) => (prev ? `${prev} ${text}` : text))
                  setAnswerOrigin('voice')
                }}
              />

              <textarea
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                rows={4}
                placeholder="Type your answer or review & edit your voice transcription here..."
                className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  disabled={busy || !answerText.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                  <span>{busy ? 'Evaluating Answer...' : 'Submit Answer'}</span>
                </button>
              </div>
            </div>
          )}

          {/* Evaluation Feedback */}
          {lastEval && (
            <div className="premium-card p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-emerald-500" />
                  <h3 className="text-base font-bold text-foreground">
                    Answer Evaluation — {lastEval.overallScore}/100
                  </h3>
                </div>
                <AudioPlayerControls
                  text={lastEval.explanation || lastEval.improvedAnswer}
                  languageCode={language}
                  label="Listen Feedback"
                  compact
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
                {[
                  { label: 'Technical', val: lastEval.technicalScore },
                  { label: 'Communication', val: lastEval.communicationScore },
                  { label: 'Relevance', val: lastEval.relevanceScore },
                  { label: 'Completeness', val: lastEval.completenessScore },
                  { label: 'Problem Solving', val: lastEval.problemSolvingScore },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-border bg-muted/40 p-2.5">
                    <p className="text-[10px] text-muted-foreground">{s.label}</p>
                    <p className="text-lg font-bold text-foreground">{s.val}</p>
                  </div>
                ))}
              </div>

              {lastEval.improvedAnswer && (
                <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1">
                  <p className="text-xs font-semibold text-foreground">Suggested Improved Answer</p>
                  <p className="text-sm text-foreground leading-relaxed">{lastEval.improvedAnswer}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                {lastEval.strengths.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-emerald-600 dark:text-emerald-400">Strengths</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                      {lastEval.strengths.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {lastEval.missingConcepts.length > 0 && (
                  <div className="space-y-1">
                    <p className="font-semibold text-amber-600 dark:text-amber-400">Missing Concepts</p>
                    <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                      {lastEval.missingConcepts.map((mc, i) => (
                        <li key={i}>{mc}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                {isFinal || !pendingNextQ ? (
                  <button
                    type="button"
                    onClick={handleEnd}
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
                  >
                    {busy && <Loader2 size={14} className="animate-spin" />}
                    <span>View Final Interview Report</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleNext}
                    className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground cursor-pointer"
                  >
                    <span>Next Question</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
