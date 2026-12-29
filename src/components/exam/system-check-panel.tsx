'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Camera,
  Mic,
  Monitor,
  Volume2,
  RefreshCw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Maximize,
} from 'lucide-react'
import { PROCTORING_DISCLOSURE } from '@/lib/assessment/types'
import { cn } from '@/lib/utils'

type CheckStatus = 'passed' | 'failed' | 'action' | 'pending'

interface SystemCheckState {
  browser: CheckStatus
  javascript: CheckStatus
  internet: CheckStatus
  cameraAvailable: CheckStatus
  micAvailable: CheckStatus
  micLevel: CheckStatus
  speaker: CheckStatus
  screenShareSupported: CheckStatus
  fullscreenSupport: CheckStatus
  cameraPermission: CheckStatus
  micPermission: CheckStatus
  screenSharePermission: CheckStatus
  activeSession: CheckStatus
}

const INITIAL_CHECKS: SystemCheckState = {
  browser: 'pending',
  javascript: 'passed',
  internet: 'pending',
  cameraAvailable: 'pending',
  micAvailable: 'pending',
  micLevel: 'pending',
  speaker: 'action',
  screenShareSupported: 'pending',
  fullscreenSupport: 'pending',
  cameraPermission: 'pending',
  micPermission: 'pending',
  screenSharePermission: 'action',
  activeSession: 'passed',
}

function StatusPill({ status }: { status: CheckStatus }) {
  if (status === 'passed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        <CheckCircle2 size={11} />
        Passed
      </span>
    )
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/10 border border-red-500/30 px-2 py-0.5 text-[10px] font-semibold text-red-700 dark:text-red-300">
        <XCircle size={11} />
        Failed
      </span>
    )
  }
  if (status === 'action') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
        <AlertTriangle size={11} />
        Action Required
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
      <Clock size={11} />
      Pending
    </span>
  )
}

interface SystemCheckPanelProps {
  entityType: 'assessment' | 'interview'
  entityId: string
  title: string
  subtitle: string
  rules: string[]
  requireScreenShare?: boolean
  onReadyToStart: (streams: {
    cameraStream: MediaStream | null
    screenStream: MediaStream | null
  }) => Promise<void>
}

export function SystemCheckPanel({
  entityType,
  entityId,
  title,
  subtitle,
  rules,
  requireScreenShare = true,
  onReadyToStart,
}: SystemCheckPanelProps) {
  const [checks, setChecks] = useState<SystemCheckState>(INITIAL_CHECKS)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [selectedCam, setSelectedCam] = useState('')
  const [selectedMic, setSelectedMic] = useState('')
  const [micLevelPct, setMicLevelPct] = useState(0)
  const [consent, setConsent] = useState(false)
  const [rulesAck, setRulesAck] = useState(false)
  const [starting, setStarting] = useState(false)
  const [checking, setChecking] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const screenStreamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number | null>(null)

  const stopAudioMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }

  const runChecks = async (camId?: string, micId?: string) => {
    setChecking(true)
    setDeviceError(null)
    stopAudioMeter()

    const ua = navigator.userAgent
    const supportedBrowser = /Chrome|Edg|Firefox|Safari/i.test(ua)
    const hasFullscreen = Boolean(document.documentElement.requestFullscreen)
    const hasScreenShare = Boolean(navigator.mediaDevices?.getDisplayMedia)
    const online = navigator.onLine

    const next: SystemCheckState = {
      ...checks,
      browser: supportedBrowser ? 'passed' : 'failed',
      javascript: 'passed',
      internet: online ? 'passed' : 'failed',
      fullscreenSupport: hasFullscreen ? 'passed' : 'failed',
      screenShareSupported: hasScreenShare ? 'passed' : 'failed',
      activeSession: 'passed',
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      next.cameraAvailable = 'failed'
      next.micAvailable = 'failed'
      next.cameraPermission = 'failed'
      next.micPermission = 'failed'
      next.micLevel = 'failed'
      setDeviceError(
        'Camera and microphone APIs require HTTPS or localhost in a modern desktop browser.'
      )
      setChecks(next)
      setChecking(false)
      return
    }

    // Stop previous camera stream before requesting new device
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop())

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: camId ? { deviceId: { exact: camId } } : true,
        audio: micId ? { deviceId: { exact: micId } } : true,
      })
      cameraStreamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
      }

      next.cameraAvailable = stream.getVideoTracks().length > 0 ? 'passed' : 'failed'
      next.micAvailable = stream.getAudioTracks().length > 0 ? 'passed' : 'failed'
      next.cameraPermission = 'passed'
      next.micPermission = 'passed'

      // Enumerate available cameras & mics
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoInputs = devices.filter((d) => d.kind === 'videoinput')
      const audioInputs = devices.filter((d) => d.kind === 'audioinput')
      setCameras(videoInputs)
      setMics(audioInputs)
      if (!camId && videoInputs[0]) setSelectedCam(videoInputs[0].deviceId)
      if (!micId && audioInputs[0]) setSelectedMic(audioInputs[0].deviceId)

      // Live mic level meter
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (AudioCtx && stream.getAudioTracks().length > 0) {
        const ctx = new AudioCtx()
        audioCtxRef.current = ctx
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 128
        src.connect(analyser)
        const buf = new Uint8Array(analyser.frequencyBinCount)
        let peakSeen = false

        const loop = () => {
          analyser.getByteFrequencyData(buf)
          const avg = buf.reduce((s, n) => s + n, 0) / Math.max(1, buf.length)
          const pct = Math.min(100, Math.round((avg / 90) * 100))
          setMicLevelPct(pct)
          if (pct > 10 && !peakSeen) {
            peakSeen = true
            setChecks((prev) => ({ ...prev, micLevel: 'passed' }))
          }
          rafRef.current = requestAnimationFrame(loop)
        }
        next.micLevel = 'action'
        rafRef.current = requestAnimationFrame(loop)
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotReadableError') {
        setDeviceError(
          'Camera or microphone is currently in use by another application. Close other video apps and click Run Checks Again.'
        )
      } else if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setDeviceError(
          'Camera/microphone permission was denied. Allow access in browser site settings and retry.'
        )
      } else {
        setDeviceError('Unable to access camera or microphone. Check device connections.')
      }
      next.cameraAvailable = 'failed'
      next.micAvailable = 'failed'
      next.cameraPermission = 'failed'
      next.micPermission = 'failed'
      next.micLevel = 'failed'
    }

    setChecks(next)
    setChecking(false)
  }

  useEffect(() => {
    const id = setTimeout(() => {
      void runChecks()
    }, 0)
    return () => {
      clearTimeout(id)
      stopAudioMeter()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handlePlaySampleAudio = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      const ctx = new AudioCtx()
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = 523.25 // C5 gentle chime
      gain.gain.value = 0.12
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start()
      setTimeout(() => {
        osc.stop()
        ctx.close().catch(() => {})
      }, 450)
      setChecks((prev) => ({ ...prev, speaker: 'passed' }))
    } catch {
      setChecks((prev) => ({ ...prev, speaker: 'failed' }))
    }
  }

  const handleRequestScreenShare = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      })
      screenStreamRef.current?.getTracks().forEach((t) => t.stop())
      screenStreamRef.current = stream
      setChecks((prev) => ({ ...prev, screenSharePermission: 'passed' }))
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        screenStreamRef.current = null
        setChecks((prev) => ({ ...prev, screenSharePermission: 'action' }))
      })
    } catch {
      setChecks((prev) => ({ ...prev, screenSharePermission: 'failed' }))
    }
  }

  const mandatoryPassed =
    checks.browser === 'passed' &&
    checks.internet === 'passed' &&
    checks.cameraPermission === 'passed' &&
    checks.micPermission === 'passed' &&
    checks.fullscreenSupport === 'passed' &&
    (!requireScreenShare || checks.screenSharePermission === 'passed')

  const canStart = mandatoryPassed && consent && rulesAck && !starting

  const handleStart = async () => {
    if (!canStart) return
    setStarting(true)
    try {
      // Persist pre-flight system check result on server
      await fetch('/api/proctoring/system-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entityType,
          entityId,
          checks,
          allMandatoryPassed: mandatoryPassed,
        }),
      })

      // Request fullscreen directly inside the user click handler
      if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        await document.documentElement.requestFullscreen().catch(() => {})
      }

      stopAudioMeter()
      await onReadyToStart({
        cameraStream: cameraStreamRef.current,
        screenStream: screenStreamRef.current,
      })
    } finally {
      setStarting(false)
    }
  }

  const rows: Array<{ label: string; status: CheckStatus }> = [
    { label: 'Supported Browser', status: checks.browser },
    { label: 'JavaScript Enabled', status: checks.javascript },
    { label: 'Internet Connectivity', status: checks.internet },
    { label: 'Camera Available', status: checks.cameraAvailable },
    { label: 'Camera Permission', status: checks.cameraPermission },
    { label: 'Microphone Available', status: checks.micAvailable },
    { label: 'Microphone Permission', status: checks.micPermission },
    { label: 'Microphone Audio Level', status: checks.micLevel },
    { label: 'Speaker Test', status: checks.speaker },
    { label: 'Fullscreen Support', status: checks.fullscreenSupport },
    { label: 'Screen-Share Support', status: checks.screenShareSupported },
    {
      label: requireScreenShare ? 'Screen-Share Permission (Required)' : 'Screen-Share (Optional)',
      status: checks.screenSharePermission,
    },
    { label: 'Active Session Valid', status: checks.activeSession },
  ]

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            <ShieldCheck size={12} className="text-emerald-500" />
            Proctored System Check
          </div>
          <h1 className="heading-display text-2xl font-bold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => runChecks(selectedCam || undefined, selectedMic || undefined)}
          disabled={checking}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-50"
        >
          <RefreshCw size={13} className={cn(checking && 'animate-spin')} />
          <span>Run Checks Again</span>
        </button>
      </div>

      {deviceError && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-700 dark:text-red-300 space-y-1">
          <p className="font-semibold">Hardware Access Issue</p>
          <p>{deviceError}</p>
        </div>
      )}

      {(checks.fullscreenSupport === 'failed' ||
        (requireScreenShare && checks.screenShareSupported === 'failed')) && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 space-y-1">
          <p className="font-semibold">Desktop Browser Recommended</p>
          <p>
            This browser does not support mandatory proctoring capabilities (
            {[
              checks.fullscreenSupport === 'failed' ? 'Fullscreen API' : null,
              requireScreenShare && checks.screenShareSupported === 'failed'
                ? 'Screen Sharing'
                : null,
            ]
              .filter(Boolean)
              .join(' & ')}
            ). Mandatory security checks are never bypassed. Please open this session on a recent
            desktop version of Chrome, Edge, or Firefox before starting.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Live Camera & Audio Tests */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <Camera size={13} />
              Live Camera Preview
            </p>
            <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black border border-border">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover -scale-x-100"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <select
                value={selectedCam}
                onChange={(e) => {
                  setSelectedCam(e.target.value)
                  void runChecks(e.target.value, selectedMic || undefined)
                }}
                aria-label="Select camera"
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                {cameras.length === 0 && <option value="">No camera detected</option>}
                {cameras.map((c, idx) => (
                  <option key={c.deviceId} value={c.deviceId}>
                    {c.label || `Camera ${idx + 1}`}
                  </option>
                ))}
              </select>

              <select
                value={selectedMic}
                onChange={(e) => {
                  setSelectedMic(e.target.value)
                  void runChecks(selectedCam || undefined, e.target.value)
                }}
                aria-label="Select microphone"
                className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-foreground"
              >
                {mics.length === 0 && <option value="">No microphone detected</option>}
                {mics.map((m, idx) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || `Microphone ${idx + 1}`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-foreground">
                <Mic size={13} />
                Microphone Level (speak to test)
              </span>
              <span className="font-mono text-muted-foreground">{micLevelPct}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full bg-emerald-500 transition-[width] duration-75"
                style={{ width: `${micLevelPct}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handlePlaySampleAudio}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent cursor-pointer"
              >
                <Volume2 size={13} />
                <span>Play Sample Audio</span>
              </button>
              <button
                type="button"
                onClick={handleRequestScreenShare}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer',
                  checks.screenSharePermission === 'passed'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-background text-foreground hover:bg-accent'
                )}
              >
                <Monitor size={13} />
                <span>
                  {checks.screenSharePermission === 'passed'
                    ? 'Screen Shared'
                    : 'Enable Screen Share'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Status Checklist */}
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground pb-1">
            Compatibility Verification
          </p>
          <div className="divide-y divide-border">
            {rows.map((r) => (
              <div key={r.label} className="flex items-center justify-between py-2 text-xs">
                <span className="text-foreground font-medium">{r.label}</span>
                <StatusPill status={r.status} />
              </div>
            ))}
          </div>
          <p className="text-[11px] text-muted-foreground pt-2">
            Note: Browser JavaScript cannot fully block OS shortcuts, external devices, or
            screenshots. Proctoring events are logged transparently for review.
          </p>
        </div>
      </div>

      {/* Proctoring Consent & Rules */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-1.5">
            <p className="font-bold text-foreground">What Is Monitored</p>
            <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
              {PROCTORING_DISCLOSURE.monitored.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-1.5">
            <p className="font-bold text-foreground">Privacy &amp; Violation Policy</p>
            <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
              {PROCTORING_DISCLOSURE.notCollected.map((m) => (
                <li key={m}>{m}</li>
              ))}
              {PROCTORING_DISCLOSURE.policy.map((m) => (
                <li key={m}>{m}</li>
              ))}
              <li>Event metadata retained for up to {PROCTORING_DISCLOSURE.retentionDays} days.</li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border pt-3 space-y-1.5 text-xs">
          <p className="font-bold text-foreground">Assessment Rules</p>
          <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
            {rules.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-2 border-t border-border pt-3 text-xs">
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 accent-primary"
            />
            <span className="text-foreground">
              I have read the monitoring disclosure and explicitly consent to proctored monitoring
              for this session.
            </span>
          </label>
          <label className="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={rulesAck}
              onChange={(e) => setRulesAck(e.target.checked)}
              className="mt-0.5 accent-primary"
            />
            <span className="text-foreground">
              I verify that I am the registered candidate and agree to follow all session rules in
              fullscreen mode.
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <span className="text-xs text-muted-foreground">
            {mandatoryPassed
              ? 'All mandatory checks passed. Click below to enter fullscreen and begin.'
              : 'Complete all mandatory checks above (camera, mic, and screen share) to enable Start.'}
          </span>
          <button
            type="button"
            onClick={handleStart}
            disabled={!canStart}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Maximize size={15} />
            <span>
              {starting
                ? 'Entering Fullscreen...'
                : entityType === 'interview'
                ? 'Start Proctored Interview'
                : 'Start Proctored Test'}
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}
