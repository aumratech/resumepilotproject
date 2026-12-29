'use client'

import { Globe } from 'lucide-react'
import { SARVAM_LANGUAGES } from '@/lib/sarvam/config'
import { cn } from '@/lib/utils'

interface LanguageSelectorProps {
  value: string
  onChange: (code: string) => void
  includeAuto?: boolean
  className?: string
  compact?: boolean
  ariaLabel?: string
}

export function LanguageSelector({
  value,
  onChange,
  includeAuto = false,
  className,
  compact = false,
  ariaLabel = 'Select language',
}: LanguageSelectorProps) {
  return (
    <div className={cn('relative inline-flex items-center', className)}>
      <Globe
        size={compact ? 13 : 14}
        className="pointer-events-none absolute left-2.5 text-muted-foreground"
      />
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className={cn(
          'appearance-none rounded-lg border border-border bg-card text-foreground font-medium cursor-pointer transition-colors hover:bg-accent focus:outline-none focus:ring-2 focus:ring-ring',
          compact ? 'pl-7 pr-6 py-1 text-[11px]' : 'pl-8 pr-7 py-1.5 text-xs'
        )}
      >
        {includeAuto && <option value="auto">Auto Detect</option>}
        {SARVAM_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {compact ? lang.label : `${lang.label} (${lang.nativeLabel})`}
          </option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-2 text-[9px] text-muted-foreground">
        ▾
      </span>
    </div>
  )
}
