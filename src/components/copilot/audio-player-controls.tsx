'use client'

import { useEffect, useRef, useState } from 'react'
import { Volume2, Square, RotateCcw, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { synthesizeSpeechAudio } from '@/lib/sarvam/voice-api'
import { cn } from '@/lib/utils'

interface AudioPlayerControlsProps {
  text: string
  languageCode?: string
  speaker?: string
  pace?: number
  label?: string
  compact?: boolean
  autoPlay?: boolean
  className?: string
}

export function AudioPlayerControls({
  text,
  languageCode = 'en-IN',
  speaker = 'shubh',
  pace = 1.0,
  label = 'Listen',
  compact = false,
  autoPlay = false,
  className,
}: AudioPlayerControlsProps) {
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'ended'>('idle')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const cleanupRef = useRef<(() => void) | null>(null)
  const urlRef = useRef<string | null>(null)
  const lastTextRef = useRef<string>('')
  const autoPlayedRef = useRef<string>('')

  const stop = () => {
    if (audioRef.current) {
      audioRef.current.pause()
      audioRef.current.currentTime = 0
    }
    setState((prev) => (prev === 'playing' ? 'ended' : prev))
  }

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause()
        audioRef.current = null
      }
      cleanupRef.current?.()
      cleanupRef.current = null
    }
  }, [])

  const play = async () => {
    const clean = text.trim()
    if (!clean) return

    try {
      // Replay cached audio if same text and language
      const cacheKey = `${languageCode}:${speaker}:${clean.slice(0, 200)}`
      if (urlRef.current && lastTextRef.current === cacheKey && audioRef.current) {
        audioRef.current.currentTime = 0
        await audioRef.current.play()
        setState('playing')
        return
      }

      setState('loading')
      cleanupRef.current?.()

      const { audioUrl, cleanup } = await synthesizeSpeechAudio({
        text: clean.slice(0, 2400),
        targetLanguageCode: languageCode,
        speaker,
        pace,
      })

      urlRef.current = audioUrl
      cleanupRef.current = cleanup
      lastTextRef.current = cacheKey

      const audio = new Audio(audioUrl)
      audioRef.current = audio
      audio.onended = () => setState('ended')
      audio.onerror = () => {
        setState('idle')
        toast.error('Audio playback failed.')
      }

      await audio.play()
      setState('playing')
    } catch (err) {
      setState('idle')
      toast.error(err instanceof Error ? err.message : 'Unable to generate speech.')
    }
  }

  useEffect(() => {
    if (autoPlay && text.trim() && autoPlayedRef.current !== text.slice(0, 120)) {
      autoPlayedRef.current = text.slice(0, 120)
      const id = setTimeout(() => {
        void play()
      }, 0)
      return () => clearTimeout(id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, text])

  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      {state === 'playing' ? (
        <button
          type="button"
          onClick={stop}
          className={cn(
            'inline-flex items-center gap-1 rounded-md border border-border bg-accent text-foreground transition-colors cursor-pointer',
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs font-medium'
          )}
          title="Stop speech"
        >
          <Square size={compact ? 11 : 12} className="fill-current" />
          <span>Stop</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={play}
          disabled={state === 'loading' || !text.trim()}
          className={cn(
            'inline-flex items-center gap-1 rounded-md border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer disabled:opacity-50',
            compact ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs font-medium'
          )}
          title={state === 'ended' ? 'Replay with Sarvam Bulbul' : 'Listen with Sarvam Bulbul'}
        >
          {state === 'loading' ? (
            <Loader2 size={compact ? 11 : 12} className="animate-spin" />
          ) : state === 'ended' ? (
            <RotateCcw size={compact ? 11 : 12} />
          ) : (
            <Volume2 size={compact ? 11 : 12} />
          )}
          <span>{state === 'loading' ? 'Audio...' : state === 'ended' ? 'Replay' : label}</span>
        </button>
      )}
    </div>
  )
}
