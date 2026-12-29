import { cn } from '@/lib/utils'

export function SarvamBadge({
  className,
  label = 'Powered by Sarvam AI',
}: {
  className?: string
  label?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground whitespace-nowrap',
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-orange-500" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}
