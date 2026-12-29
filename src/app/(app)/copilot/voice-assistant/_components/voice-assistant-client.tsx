'use client'

import { useEffect, useRef, useState } from 'react'
import { Send, Loader2, Volume2, Square, VolumeX } from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import { cn } from '@/lib/utils'

interface AssistantMsg {
  id: string
  role: 'user' | 'assistant'
  content: string
  language: string
}

const VOICE_COMMANDS = [
  'Explain this job description in Telugu.',
  'What skills am I missing?',
  'Prepare me for a Data Analyst interview.',
  'Generate a seven-day SQL learning plan.',
  'Improve my self-introduction.',
  'Explain my resume strengths.',
  'Suggest projects for this job.',
  'Teach me Power BI DAX.',
]

export function VoiceAssistantClient({
  jds,
  defaultLanguage,
}: {
  jds: CopilotJdOption[]
  defaultLanguage: string
}) {
  const [selectedJdId, setSelectedJdId] = useState(jds[0]?.id ?? '')
  const [language, setLanguage] = useState(defaultLanguage)
  const [input, setInput] = useState('')
  const [autoSpeak, setAutoSpeak] = useState(true)
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<AssistantMsg[]>([])
  const [isPlayingGlobal, setIsPlayingGlobal] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    return () => {
      audioRef.current?.pause()
      audioRef.current = null
    }
  }, [])

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
      audioRef.current = null
    }
    setIsPlayingGlobal(false)
  }

  const sendCommand = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim()
    if (!text || loading) return

    stopAudio()
    const userMsg: AssistantMsg = {
      id: crypto.randomUUID(),
      role: 'user',
      content: text,
      language,
    }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    if (!textOverride) setInput('')
    setLoading(true)

    try {
      const res = await fetch('/api/sarvam/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          jdId: selectedJdId || null,
          language,
          includeAudio: autoSpeak,
          history: messages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Assistant request failed.')

      const assistantMsg: AssistantMsg = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: data.reply,
        language,
      }
      setMessages((prev) => [...prev, assistantMsg])

      if (data.audioBase64 && autoSpeak) {
        const binary = atob(data.audioBase64)
        const bytes = new Uint8Array(binary.length)
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
        const url = URL.createObjectURL(
          new Blob([bytes], { type: data.audioMimeType || 'audio/mpeg' })
        )
        const audio = new Audio(url)
        audioRef.current = audio
        setIsPlayingGlobal(true)
        audio.onended = () => {
          setIsPlayingGlobal(false)
          URL.revokeObjectURL(url)
        }
        audio.onerror = () => {
          setIsPlayingGlobal(false)
          URL.revokeObjectURL(url)
        }
        audio.play().catch(() => setIsPlayingGlobal(false))
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reach assistant.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <CopilotPageShell
      title="AI Voice Career Assistant"
      description="Speak or type commands in your language. Connected to your PadiCV profile, resumes, selected JD, and learning progress."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={setSelectedJdId}
      actions={
        <div className="flex items-center gap-1.5">
          {isPlayingGlobal && (
            <button
              type="button"
              onClick={stopAudio}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-accent px-2.5 py-1.5 text-xs font-semibold text-foreground cursor-pointer"
            >
              <Square size={11} className="fill-current" />
              <span>Stop Audio</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (autoSpeak) stopAudio()
              setAutoSpeak((p) => !p)
            }}
            className={cn(
              'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer',
              autoSpeak
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground'
            )}
          >
            {autoSpeak ? <Volume2 size={13} /> : <VolumeX size={13} />}
            <span>{autoSpeak ? 'Voice On' : 'Muted'}</span>
          </button>
        </div>
      }
    >
      {/* Suggested Voice Commands */}
      {messages.length === 0 && (
        <div className="premium-card p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">Try saying or clicking:</h2>
            <p className="text-xs text-muted-foreground">
              The assistant reads your saved profile and selected JD, and will never modify your
              profile without explicit confirmation.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {VOICE_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => sendCommand(cmd)}
                className="rounded-xl border border-border bg-background p-3 text-left text-xs font-medium text-foreground hover:bg-accent transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Conversation */}
      {messages.length > 0 && (
        <div className="premium-card p-5 space-y-4 max-h-[55vh] overflow-y-auto">
          {messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'flex flex-col gap-1.5',
                m.role === 'user' ? 'items-end' : 'items-start'
              )}
            >
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap',
                  m.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'border border-border bg-muted/40 text-foreground'
                )}
              >
                {m.content}
              </div>
              {m.role === 'assistant' && (
                <AudioPlayerControls
                  text={m.content}
                  languageCode={m.language}
                  label="Read aloud"
                  compact
                />
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 size={14} className="animate-spin" />
              <span>Thinking with Sarvam 105B...</span>
            </div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {/* Input Composer */}
      <div className="premium-card p-4 space-y-3">
        <VoiceRecorder
          languageCode={language}
          mode="codemix"
          buttonLabel="Speak Command"
          onTranscriptConfirmed={(text) => sendCommand(text)}
        />

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void sendCommand()
              }
            }}
            placeholder="Ask about your JD, missing skills, interview prep, or study plan..."
            className="flex-1 rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="button"
            onClick={() => sendCommand()}
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>
    </CopilotPageShell>
  )
}
