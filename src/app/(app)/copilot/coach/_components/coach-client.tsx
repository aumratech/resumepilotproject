'use client'

import { useState } from 'react'
import { Loader2, Sparkles, RotateCcw, ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell } from '@/components/copilot/copilot-page-shell'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import { analyzeNativeToEnglishAction } from '@/server/actions/copilot-phase2.actions'

interface CoachAttempt {
  id: string
  sessionGroupId: string
  attemptNumber: number
  question: string
  nativeLanguage: string
  originalTranscript: string
  englishTranslation: string | null
  correctedEnglish: string | null
  professionalAnswer: string | null
  technicalVocabulary: Array<{ term: string; usage: string }>
  missingDetails: string[]
  followUpQuestion: string | null
  technicalScore: number | null
  communicationScore: number | null
  feedback: string | null
}

const SAMPLE_QUESTIONS = [
  'Tell me about your data analytics project.',
  'Explain a challenging technical problem you solved recently.',
  'Why should we hire you for this role?',
  'Walk me through your final year project.',
]

export function CoachClient({
  defaultNativeLanguage,
  defaultSpeaker,
  initialHistory,
}: {
  defaultNativeLanguage: string
  defaultSpeaker: string
  initialHistory: CoachAttempt[]
}) {
  const [language, setLanguage] = useState(defaultNativeLanguage || 'te-IN')
  const [question, setQuestion] = useState(SAMPLE_QUESTIONS[0])
  const [transcript, setTranscript] = useState('')
  const [loading, setLoading] = useState(false)
  const [attempt1, setAttempt1] = useState<CoachAttempt | null>(null)
  const [attempt2, setAttempt2] = useState<CoachAttempt | null>(null)
  const [sessionGroupId, setSessionGroupId] = useState<string | undefined>()
  const [history, setHistory] = useState<CoachAttempt[]>(initialHistory)

  const latest = attempt2 ?? attempt1

  const handleAnalyze = async (isRetry = false) => {
    if (transcript.trim().length < 5) {
      toast.error('Please speak or type your answer first.')
      return
    }
    setLoading(true)
    try {
      const res = (await analyzeNativeToEnglishAction({
        question,
        nativeLanguage: language,
        originalTranscript: transcript.trim(),
        sessionGroupId: isRetry ? sessionGroupId : undefined,
        attemptNumber: isRetry ? 2 : 1,
      })) as CoachAttempt

      if (isRetry) {
        setAttempt2(res)
        toast.success('Second attempt analyzed — compare your progress below!')
      } else {
        setAttempt1(res)
        setAttempt2(null)
        setSessionGroupId(res.sessionGroupId)
        toast.success('Professional English coaching generated!')
      }
      setHistory((prev) => [res, ...prev].slice(0, 20))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to analyze response.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <CopilotPageShell
      title="Communication Coach"
      description="Speak in Telugu, Hindi, Tamil, or mixed native-English. Get accurate translation, grammar correction, and a polished interview answer without changing your meaning or penalizing technical scores."
      language={language}
      onLanguageChange={setLanguage}
    >
      <div className="premium-card p-5 space-y-4">
        <div className="space-y-2">
          <label className="text-xs font-semibold text-foreground">Interview Question</label>
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground"
          />
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setQuestion(q)}
                className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-foreground">
              Your Response (Native / Mixed Speech or Text)
            </label>
            <VoiceRecorder
              languageCode={language}
              mode="codemix"
              compact
              buttonLabel="Speak Answer"
              onTranscriptConfirmed={(text) =>
                setTranscript((prev) => (prev ? `${prev} ${text}` : text))
              }
            />
          </div>
          <textarea
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            rows={4}
            placeholder="Example: Nenu Python use chesi data cleaning chesanu, taruvatha Power BI lo dashboard create chesanu."
            className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm text-foreground"
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {attempt1 && (
            <button
              type="button"
              onClick={() => handleAnalyze(true)}
              disabled={loading || transcript.trim().length < 5}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-50"
            >
              <RotateCcw size={14} />
              <span>Analyze as Attempt 2</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => handleAnalyze(false)}
            disabled={loading || transcript.trim().length < 5}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            <span>{loading ? 'Coaching...' : 'Coach My Answer'}</span>
          </button>
        </div>
      </div>

      {/* Side-by-Side Attempt Comparison */}
      {attempt1 && attempt2 && (
        <div className="premium-card p-5 space-y-3">
          <h2 className="text-sm font-bold text-foreground">Attempt 1 vs Attempt 2 Comparison</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2">
              <p className="font-bold text-foreground">Attempt 1</p>
              <p className="text-muted-foreground">{attempt1.originalTranscript}</p>
              <div className="flex gap-4 font-semibold text-foreground">
                <span>Tech: {attempt1.technicalScore}/100</span>
                <span>English: {attempt1.communicationScore}/100</span>
              </div>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
              <p className="font-bold text-emerald-700 dark:text-emerald-300">Attempt 2</p>
              <p className="text-foreground">{attempt2.originalTranscript}</p>
              <div className="flex gap-4 font-semibold text-foreground">
                <span>
                  Tech: {attempt2.technicalScore}/100{' '}
                  <ArrowRight size={10} className="inline" /> (
                  {(attempt2.technicalScore ?? 0) - (attempt1.technicalScore ?? 0) >= 0 ? '+' : ''}
                  {(attempt2.technicalScore ?? 0) - (attempt1.technicalScore ?? 0)})
                </span>
                <span>
                  English: {attempt2.communicationScore}/100 (
                  {(attempt2.communicationScore ?? 0) - (attempt1.communicationScore ?? 0) >= 0
                    ? '+'
                    : ''}
                  {(attempt2.communicationScore ?? 0) - (attempt1.communicationScore ?? 0)})
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Structured 9-Part Output */}
      {latest && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="premium-card p-5 space-y-1">
              <p className="text-xs text-muted-foreground">Technical Knowledge (evaluated independently)</p>
              <p className="text-3xl font-bold text-foreground">{latest.technicalScore}/100</p>
            </div>
            <div className="premium-card p-5 space-y-1">
              <p className="text-xs text-muted-foreground">English Communication Clarity</p>
              <p className="text-3xl font-bold text-foreground">{latest.communicationScore}/100</p>
            </div>
          </div>

          <div className="premium-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-foreground">
                Professional Interview Answer
              </h2>
              <AudioPlayerControls
                text={latest.professionalAnswer || ''}
                languageCode="en-IN"
                speaker={defaultSpeaker}
                label="Listen Improved Answer"
              />
            </div>
            <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-base font-medium text-foreground leading-relaxed">
              &ldquo;{latest.professionalAnswer}&rdquo;
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
                <p className="font-semibold text-foreground">1. Original Transcription</p>
                <p className="text-muted-foreground">{latest.originalTranscript}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
                <p className="font-semibold text-foreground">2. English Translation</p>
                <p className="text-muted-foreground">{latest.englishTranslation}</p>
              </div>
              <div className="rounded-xl border border-border bg-muted/40 p-3.5 space-y-1">
                <p className="font-semibold text-foreground">3. Grammatically Corrected</p>
                <p className="text-muted-foreground">{latest.correctedEnglish}</p>
              </div>
            </div>

            {latest.technicalVocabulary.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Suggested Technical Vocabulary
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {latest.technicalVocabulary.map((v, i) => (
                    <div key={i} className="rounded-lg border border-border bg-card px-3 py-2 text-xs">
                      <span className="font-semibold text-foreground">{v.term}: </span>
                      <span className="text-muted-foreground">{v.usage}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {latest.missingDetails.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">Missing Details (add only if true)</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                    {latest.missingDetails.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
              {latest.followUpQuestion && (
                <div className="space-y-1">
                  <p className="font-semibold text-foreground">Suggested Follow-up Question</p>
                  <p className="text-muted-foreground">{latest.followUpQuestion}</p>
                </div>
              )}
            </div>

            {latest.feedback && (
              <p className="text-xs text-muted-foreground border-t border-border pt-3">
                {latest.feedback}
              </p>
            )}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recent Coaching Sessions
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {history.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setAttempt1(item)
                  setAttempt2(null)
                  setSessionGroupId(item.sessionGroupId)
                  setQuestion(item.question)
                  setTranscript(item.originalTranscript)
                }}
                className="premium-card p-3.5 text-left space-y-1 hover:bg-accent cursor-pointer"
              >
                <p className="text-xs font-semibold text-foreground truncate">{item.question}</p>
                <p className="text-[11px] text-muted-foreground line-clamp-1">
                  {item.professionalAnswer || item.originalTranscript}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  Attempt {item.attemptNumber} · Tech {item.technicalScore ?? '-'}/100 · English{' '}
                  {item.communicationScore ?? '-'}/100
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </CopilotPageShell>
  )
}
