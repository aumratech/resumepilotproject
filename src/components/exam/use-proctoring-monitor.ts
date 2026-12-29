'use client'

import { useEffect, useRef, useState } from 'react'

interface ProctoringMonitorOptions {
  enabled: boolean
  entityType: 'assessment' | 'interview'
  entityId: string
  tabId: string
  cameraStream: MediaStream | null
  screenStream: MediaStream | null
  onViolation: (payload: {
    eventType: string
    violationCount: number
    maxViolations: number
    action: 'none' | 'warning' | 'final_lock' | 'auto_submit'
  }) => void
  onFullscreenChange: (isFullscreen: boolean) => void
  onConnectionChange: (online: boolean) => void
  onDuplicateSession: () => void
}

export function useProctoringMonitor(opts: ProctoringMonitorOptions) {
  const [cameraOk, setCameraOk] = useState(true)
  const [micOk, setMicOk] = useState(true)
  const [screenOk, setScreenOk] = useState(true)
  const lastEventTimeRef = useRef<Record<string, number>>({})

  const logEvent = async (
    eventType: string,
    details?: Record<string, unknown>
  ) => {
    const now = Date.now()
    // Prevent rapid burst duplicate triggers from one single user action
    if (now - (lastEventTimeRef.current[eventType] ?? 0) < 3500) return
    lastEventTimeRef.current[eventType] = now

    try {
      const res = await fetch('/api/proctoring/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType: opts.entityType,
          entityId: opts.entityId,
          eventType,
          dedupeKey: `${eventType}:${Math.floor(now / 4000)}`,
          details,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        if (data.counted) {
          opts.onViolation({
            eventType,
            violationCount: data.violationCount,
            maxViolations: data.maxViolations,
            action: data.action,
          })
        }
      }
    } catch {
      // Offline events are handled gracefully
    }
  }

  useEffect(() => {
    if (!opts.enabled) return

    const handleFullscreen = () => {
      const isFs = Boolean(document.fullscreenElement)
      opts.onFullscreenChange(isFs)
      if (!isFs) {
        void logEvent('fullscreen_exit')
      }
    }

    const handleVisibility = () => {
      if (document.hidden) {
        void logEvent('visibility_hidden')
      }
    }

    const handleBlur = () => {
      // Avoid double-counting when visibilitychange already fired
      setTimeout(() => {
        if (!document.hidden && !document.hasFocus()) {
          void logEvent('focus_loss')
        }
      }, 200)
    }

    const handleOnline = () => opts.onConnectionChange(true)
    const handleOffline = () => {
      opts.onConnectionChange(false)
      void logEvent('network_offline')
    }

    const handleCopy = () => {
      void logEvent('clipboard_event', { action: 'copy' })
    }
    const handlePaste = () => {
      void logEvent('clipboard_event', { action: 'paste' })
    }

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      void navigator.sendBeacon?.(
        '/api/proctoring/event',
        new Blob(
          [
            JSON.stringify({
              entityType: opts.entityType,
              entityId: opts.entityId,
              eventType: 'window_close',
            }),
          ],
          { type: 'application/json' }
        )
      )
    }

    document.addEventListener('fullscreenchange', handleFullscreen)
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('blur', handleBlur)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    document.addEventListener('copy', handleCopy)
    document.addEventListener('paste', handlePaste)
    window.addEventListener('beforeunload', handleBeforeUnload)

    // BroadcastChannel duplicate-tab check
    let bc: BroadcastChannel | null = null
    if (typeof BroadcastChannel !== 'undefined') {
      bc = new BroadcastChannel(`padicv-exam-${opts.entityId}`)
      bc.postMessage({ type: 'claim', tabId: opts.tabId })
      bc.onmessage = (ev) => {
        if (ev.data?.type === 'claim' && ev.data?.tabId !== opts.tabId) {
          opts.onDuplicateSession()
          void logEvent('duplicate_session')
        }
      }
    }

    // Monitor camera, mic & screen-share tracks
    const camTrack = opts.cameraStream?.getVideoTracks()[0]
    const micTrack = opts.cameraStream?.getAudioTracks()[0]
    const scrTrack = opts.screenStream?.getVideoTracks()[0]

    const onCamEnded = () => {
      setCameraOk(false)
      void logEvent('camera_disconnect')
    }
    const onMicEnded = () => {
      setMicOk(false)
      void logEvent('mic_disconnect')
    }
    const onScrEnded = () => {
      setScreenOk(false)
      void logEvent('screen_share_end')
    }

    camTrack?.addEventListener('ended', onCamEnded)
    micTrack?.addEventListener('ended', onMicEnded)
    scrTrack?.addEventListener('ended', onScrEnded)

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreen)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      document.removeEventListener('copy', handleCopy)
      document.removeEventListener('paste', handlePaste)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      camTrack?.removeEventListener('ended', onCamEnded)
      micTrack?.removeEventListener('ended', onMicEnded)
      scrTrack?.removeEventListener('ended', onScrEnded)
      bc?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.enabled, opts.entityId, opts.tabId, opts.cameraStream, opts.screenStream])

  return { cameraOk, micOk, screenOk, logEvent }
}
