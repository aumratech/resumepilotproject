import { useId } from 'react'
import { cn } from '@/lib/utils'

interface AnimatedLogoLoaderProps {
  size?: number
  className?: string
  label?: string
}

export function AnimatedLogoLoader({
  size = 64,
  className,
  label = 'Loading PadiCV',
}: AnimatedLogoLoaderProps) {
  const rawId = useId()
  const gradId = `padicvLoaderGrad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      width={size}
      height={size}
      role="status"
      aria-label={label}
      className={cn('shrink-0 drop-shadow-lg', className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#EA580C" />
          <stop offset="100%" stopColor="#FB923C" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="28" fill="#0F172A" />
      <circle
        cx="60"
        cy="60"
        r="46"
        fill="none"
        stroke="#334155"
        strokeWidth="1.5"
        strokeDasharray="10 6"
        className="padicv-loader-ring"
      />
      <rect
        x="30"
        y="76"
        width="26"
        height="14"
        rx="4.5"
        fill="#FDBA74"
        className="padicv-loader-bar-1"
      />
      <rect
        x="30"
        y="54"
        width="44"
        height="14"
        rx="4.5"
        fill="#FB923C"
        className="padicv-loader-bar-2"
      />
      <rect
        x="30"
        y="32"
        width="60"
        height="14"
        rx="4.5"
        fill={`url(#${gradId})`}
        className="padicv-loader-bar-3"
      />
      <rect x="30" y="32" width="14" height="58" rx="4.5" fill={`url(#${gradId})`} />
      <circle cx="83" cy="76" r="6.5" fill="#EA580C" className="padicv-loader-dot" />
    </svg>
  )
}
