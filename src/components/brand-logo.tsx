'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'

interface BrandLogoProps {
  /** Render only the square icon mark (e.g. for collapsed sidebars). */
  iconOnly?: boolean
  className?: string
}

export function BrandLogo({ iconOnly = false, className }: BrandLogoProps) {
  const rawId = useId()
  const id = rawId.replace(/[^a-zA-Z0-9_-]/g, '')
  const orangeId = `aumraOrange-${id}`
  const peachId = `peachBg-${id}`

  if (iconOnly) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="10 10 90 90"
        role="img"
        aria-label="Padi CV by Aumra Corp logo"
        className={cn('h-9 w-9 shrink-0', className)}
      >
        <defs>
          <linearGradient id={orangeId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#EA580C" />
            <stop offset="100%" stopColor="#FB923C" />
          </linearGradient>
          <linearGradient id={peachId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF7ED" />
            <stop offset="100%" stopColor="#FFEDD5" />
          </linearGradient>
        </defs>

        <g transform="translate(10, 10)">
          <rect
            x="0"
            y="0"
            width="90"
            height="90"
            rx="22"
            fill={`url(#${peachId})`}
            stroke="#FDBA74"
            strokeWidth="1.5"
          />
          <circle
            cx="45"
            cy="45"
            r="34"
            fill="none"
            stroke="#FED7AA"
            strokeWidth="1.5"
            strokeDasharray="6 4"
            opacity="0.9"
          />
          <rect x="22" y="59" width="20" height="11" rx="3.5" fill="#FDBA74" />
          <rect x="22" y="42" width="34" height="11" rx="3.5" fill="#FB923C" />
          <rect x="22" y="25" width="46" height="11" rx="3.5" fill={`url(#${orangeId})`} />
          <rect x="22" y="25" width="11" height="45" rx="3.5" fill={`url(#${orangeId})`} />
          <circle cx="63" cy="59" r="5" fill="#EA580C" />
        </g>
      </svg>
    )
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 420 110"
      role="img"
      aria-label="Padi CV by Aumra Corp logo"
      className={cn('h-10 w-auto shrink-0', className)}
    >
      <defs>
        <linearGradient id={orangeId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#EA580C" />
          <stop offset="100%" stopColor="#FB923C" />
        </linearGradient>
        <linearGradient id={peachId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFF7ED" />
          <stop offset="100%" stopColor="#FFEDD5" />
        </linearGradient>
      </defs>

      <g transform="translate(10, 10)">
        <rect
          x="0"
          y="0"
          width="90"
          height="90"
          rx="22"
          fill={`url(#${peachId})`}
          stroke="#FDBA74"
          strokeWidth="1.5"
        />
        <circle
          cx="45"
          cy="45"
          r="34"
          fill="none"
          stroke="#FED7AA"
          strokeWidth="1.5"
          strokeDasharray="6 4"
          opacity="0.9"
        />
        <rect x="22" y="59" width="20" height="11" rx="3.5" fill="#FDBA74" />
        <rect x="22" y="42" width="34" height="11" rx="3.5" fill="#FB923C" />
        <rect x="22" y="25" width="46" height="11" rx="3.5" fill={`url(#${orangeId})`} />
        <rect x="22" y="25" width="11" height="45" rx="3.5" fill={`url(#${orangeId})`} />
        <circle cx="63" cy="59" r="5" fill="#EA580C" />
      </g>

      <g transform="translate(120, 56)">
        <text
          x="0"
          y="0"
          fontFamily="Inter, 'Segoe UI', system-ui, -apple-system, sans-serif"
          fontSize="42"
          fontWeight="800"
          letterSpacing="-1.2"
          fill="#0F172A"
          className="dark:fill-white"
        >
          Padi
          <tspan fill="#EA580C" fontWeight="700" dx="6">
            CV
          </tspan>
        </text>

        <text
          x="2"
          y="26"
          fontFamily="Inter, 'Segoe UI', system-ui, -apple-system, sans-serif"
          fontSize="13.5"
          fontWeight="600"
          letterSpacing="1.4"
          fill="#64748B"
          className="dark:fill-neutral-400"
        >
          BY{' '}
          <tspan fill="#0F172A" fontWeight="700" className="dark:fill-white">
            AUMRA
          </tspan>{' '}
          <tspan fill="#94A3B8" className="dark:fill-neutral-500">
            CORP
          </tspan>
        </text>
      </g>
    </svg>
  )
}
