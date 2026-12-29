'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, Square, X, Loader2, Check, RotateCcw, AlertCircle } from 'lucide-react'
import { transcribeAudioBlob } from '@/lib/sarvam/voice-api'
import { cn } from '@/lib/utils'

interface VoiceRecorderProps {
  languageCode: string
  mode?: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix'
  dictate?: boolean
  onTranscriptConfirmed: (text: string, detectedLanguage?: string) => void
  onCancel?: () => void
  compact?: boolean
  allowEditBeforeSend?: boolean
  autoStart?: boolean
  className?: string
  buttonLabel?: string
}

function formatDuration(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function VoiceRecorder({
  languageCode,
  mode = 'codemix',
  dictate = false,
  onTranscriptConfirmed,
  onCancel,
  compact = false,
  allowEditBeforeSend = true,
  autoStart = false,
  className,
  buttonLabel = 'Record Voice',
}: VoiceRecorderProps) {
  const [status, setStatus] = useState<'idle' | 'recording' | 'transcribing' | 'review' | 'error'>(
    'idle'
  )
  const [duration, setDuration] = useState(0)
  const [transcript, setTranscript] = useState('')
  const [detectedLang, setDetectedLang] = useState<string | undefined>()
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [levels, setLevels] = useState<number[]>(() => Array(20).fill(0.15))

  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)
  const cancelledRef = useRef(false)
  const startedOnceRef = useRef(false)

  const cleanupResources = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    mediaRecorderRef.current = null
  }

  useEffect(() => {
    return () => {
      cleanupResources()
    }
  }, [])

  const startRecording = async () => {
    setErrorMsg(null)
    cancelledRef.current = false
    chunksRef.current = []

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording is not supported in this browser (or requires HTTPS / localhost).')
      setStatus('error')
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      // Live Web Audio API waveform
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx) {
        const audioCtx = new AudioCtx()
        audioCtxRef.current = audioCtx
        const source = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 64
        source.connect(analyser)
        const data = new Uint8Array(analyser.frequencyBinCount)

        const tick = () => {
          analyser.getByteFrequencyData(data)
          const next = Array.from({ length: 20 }, (_, i) => {
            const val = data[i % data.length] ?? 0
            return Math.max(0.12, Math.min(1, val / 220))
          })
          setLevels(next)
          rafRef.current = requestAnimationFrame(tick)
        }
        rafRef.current = requestAnimationFrame(tick)
      }

      const preferredMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : ''

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data)
      }

      recorder.onstop = async () => {
        const mimeType = recorder.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type: mimeType })
        cleanupResources()

        if (cancelledRef.current) {
          setStatus('idle')
          setDuration(0)
          onCancel?.()
          return
        }

        if (blob.size < 200) {
          setErrorMsg('No audio detected. Please speak closer to the microphone and try again.')
          setStatus('error')
          return
        }

        setStatus('transcribing')
        try {
          const ext = mimeType.includes('mp4') ? 'm4a' : 'webm'
          const res = await transcribeAudioBlob({
            blob,
            fileName: `voice.${ext}`,
            languageCode,
            mode,
            dictate,
          })
          if (!res.transcript) {
            setErrorMsg('Could not detect speech in the recording. Please try again.')
            setStatus('error')
            return
          }
          setDetectedLang(res.languageCode)
          if (allowEditBeforeSend) {
            setTranscript(res.transcript)
            setStatus('review')
          } else {
            onTranscriptConfirmed(res.transcript, res.languageCode)
            setStatus('idle')
            setDuration(0)
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Transcription failed.')
          setStatus('error')
        }
      }

      recorder.start(250)
      setDuration(0)
      setStatus('recording')
      timerRef.current = setInterval(() => {
        setDuration((prev) => {
          // Sarvam REST STT supports short clips <= 30s best
          if (prev >= 29) {
            if (mediaRecorderRef.current?.state === 'recording') {
              mediaRecorderRef.current.stop()
            }
            return 30
          }
          return prev + 1
        })
      }, 1000)
    } catch (err) {
      cleanupResources()
      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in your browser settings and try again.'
          : err instanceof DOMException && err.name === 'NotFoundError'
          ? 'No microphone device found.'
          : 'Unable to start microphone recording.'
      setErrorMsg(msg)
      setStatus('error')
    }
  }

  useEffect(() => {
    if (autoStart && !startedOnceRef.current) {
      startedOnceRef.current = true
      const id = setTimeout(() => {
        void startRecording()
      }, 0)
      return () => clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart])

  const stopRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop()
    }
  }

  const cancelRecording = () => {
    cancelledRef.current = true
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop()
    } else {
      cleanupResources()
      setStatus('idle')
      setTranscript('')
      setDuration(0)
      onCancel?.()
    }
  }

  const handleConfirm = () => {
    const cleaned = transcript.trim()
    if (!cleaned) return
    onTranscriptConfirmed(cleaned, detectedLang)
    setTranscript('')
    setDuration(0)
    setStatus('idle')
  }

  if (status === 'idle') {
    return (
      <button
        type="button"
        onClick={startRecording}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border border-border bg-card text-foreground hover:bg-accent transition-colors cursor-pointer',
          compact ? 'h-8 px-2.5 text-xs' : 'px-4 py-2 text-sm font-medium',
          className
        )}
        title="Record voice with Sarvam Saaras"
        aria-label={buttonLabel}
      >
        <Mic size={compact ? 14 : 16} />
        {!compact && <span>{buttonLabel}</span>}
      </button>
    )
  }

  if (status === 'recording') {
    return (
      <div
        className={cn(
          'flex items-center gap-3 rounded-2xl border border-border bg-card px-3 py-2 shadow-sm',
          className
        )}
      >
        <span className="h-2.5 w-2.5 rounded-full bg-red-500 animate-pulse shrink-0" />
        <span className="text-xs font-mono font-semibold text-foreground shrink-0">
          {formatDuration(duration)} / 00:30
        </span>
        <div className="flex flex-1 items-center justify-center gap-0.5 h-6 min-w-[80px]" aria-hidden="true">
          {levels.map((lvl, idx) => (
            <span
              key={idx}
              className="w-1 rounded-full bg-orange-500 transition-[height] duration-75"
              style={{ height: `${Math.round(lvl * 22)}px` }}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={stopRecording}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer shrink-0"
          title="Stop recording and transcribe"
        >
          <Square size={11} className="fill-current" />
          <span>Stop</span>
        </button>
        <button
          type="button"
          onClick={cancelRecording}
          className="rounded-lg p-1 text-muted-foreground hover:text-foreground hover:bg-accent cursor-pointer shrink-0"
          title="Cancel recording"
          aria-label="Cancel recording"
        >
          <X size={14} />
        </button>
      </div>
    )
  }

  if (status === 'transcribing') {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2 text-xs text-muted-foreground',
          className
        )}
      >
        <Loader2 size={14} className="animate-spin text-foreground" />
        <span>Transcribing with Sarvam Saaras...</span>
      </div>
    )
  }

  if (status === 'review') {
    return (
      <div
        className={cn(
          'rounded-2xl border border-border bg-card p-3 space-y-2 shadow-sm',
          className
        )}
      >
        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            Review &amp; edit transcription{detectedLang ? ` (${detectedLang})` : ''}
          </span>
          <button
            type="button"
            onClick={cancelRecording}
            className="hover:text-foreground cursor-pointer"
          >
            Discard
          </button>
        </div>
        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={2}
          className="w-full resize-none rounded-xl border border-border bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={startRecording}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>Re-record</span>
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer"
          >
            <Check size={12} />
            <span>Use Text</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-2 rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive',
        className
      )}
    >
      <div className="flex items-center gap-2 min-w-0">
        <AlertCircle size={14} className="shrink-0" />
        <span className="truncate">{errorMsg}</span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={startRecording}
          className="rounded-lg border border-destructive/30 px-2 py-0.5 font-medium hover:bg-destructive/10 cursor-pointer"
        >
          Retry
        </button>
        <button
          type="button"
          onClick={cancelRecording}
          className="rounded-lg p-1 hover:bg-destructive/10 cursor-pointer"
          aria-label="Dismiss error"
        >
          <X size={12} />
        </button>
      </div>
    </div>
  )
}
