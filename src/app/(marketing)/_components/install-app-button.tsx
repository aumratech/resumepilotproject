'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { Download, Smartphone, Share2, MoreVertical, CheckCircle2, X } from 'lucide-react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === 'undefined') return () => {}
  const mq = window.matchMedia('(display-mode: standalone)')
  mq.addEventListener('change', callback)
  return () => mq.removeEventListener('change', callback)
}

function getStandaloneSnapshot() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function InstallAppButton() {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  )
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [showGuide, setShowGuide] = useState(false)
  const [isInstalling, setIsInstalling] = useState(false)

  useEffect(() => {
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault()
      setDeferredPrompt(e as BeforeInstallPromptEvent)
    }

    const handleAppInstalled = () => {
      setDeferredPrompt(null)
      setInstalled(true)
      setShowGuide(false)
    }

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
    }
  }, [])

  const isAppInstalled = isStandalone || installed

  const handleClick = async () => {
    if (isAppInstalled) return

    if (deferredPrompt) {
      setIsInstalling(true)
      try {
        await deferredPrompt.prompt()
        const choice = await deferredPrompt.userChoice
        if (choice.outcome === 'accepted') {
          setInstalled(true)
        }
        setDeferredPrompt(null)
      } finally {
        setIsInstalling(false)
      }
      return
    }

    setShowGuide(true)
  }

  if (isAppInstalled) {
    return (
      <span className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-5 py-4 text-sm font-semibold text-foreground">
        <CheckCircle2 size={17} className="text-emerald-500" />
        App Installed
      </span>
    )
  }

  return (
    <>
      <button
        type="button"
        id="hero-install-apk"
        onClick={handleClick}
        disabled={isInstalling}
        className="flex items-center gap-2 rounded-xl border border-border bg-card px-6 py-4 text-base font-semibold text-foreground hover:bg-accent transition-all cursor-pointer disabled:opacity-60"
      >
        <Download size={18} />
        <span>{isInstalling ? 'Installing...' : 'Download APK'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-card text-card-foreground p-6 shadow-2xl space-y-5 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <Image
                  src="/icons/icon-192.png"
                  alt="PadiCV App Icon"
                  width={44}
                  height={44}
                  className="h-11 w-11 rounded-xl border border-border shrink-0"
                />
                <div>
                  <h3 className="text-base font-bold text-foreground">Install PadiCV App</h3>
                  <p className="text-xs text-muted-foreground">
                    Install directly from Chrome as an Android app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-muted/50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Smartphone size={14} />
                  Android (Google Chrome)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tap the browser menu{' '}
                  <MoreVertical size={12} className="inline-block align-text-bottom" /> in the top
                  right, then choose <span className="font-semibold text-foreground">Install app</span>{' '}
                  or <span className="font-semibold text-foreground">Add to Home screen</span>.
                  Chrome builds and installs the PadiCV app automatically.
                </p>
              </div>

              <div className="rounded-xl border border-border bg-muted/50 p-3.5 space-y-1.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Share2 size={14} />
                  iPhone / iPad (Safari)
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Tap <span className="font-semibold text-foreground">Share</span> and select{' '}
                  <span className="font-semibold text-foreground">Add to Home Screen</span>.
                </p>
              </div>
            </div>

            <p className="text-[11px] text-muted-foreground leading-relaxed">
              One-tap Chrome WebAPK installation requires an <span className="font-medium text-foreground">HTTPS</span> URL (or{' '}
              <span className="font-medium text-foreground">localhost</span>). On a local HTTP IP,
              open the deployed HTTPS site for the automatic install prompt.
            </p>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
