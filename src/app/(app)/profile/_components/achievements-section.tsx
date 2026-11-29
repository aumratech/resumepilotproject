'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Trophy, Plus, Trash2, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { upsertAchievement, deleteAchievement } from '@/server/actions/profile.actions'

const ACHIEVEMENT_TYPES = [
  { value: 'AWARD', label: 'Award' },
  { value: 'HACKATHON', label: 'Hackathon' },
  { value: 'SCHOLARSHIP', label: 'Scholarship' },
  { value: 'PATENT', label: 'Patent' },
  { value: 'RESEARCH', label: 'Research' },
  { value: 'COMPETITION', label: 'Competition' },
  { value: 'OTHER', label: 'Other' },
] as const

const schema = z.object({
  id: z.string().optional().nullable(),
  title: z.string().min(1, 'Title is required'),
  type: z.enum(['AWARD', 'HACKATHON', 'SCHOLARSHIP', 'PATENT', 'RESEARCH', 'COMPETITION', 'OTHER']).optional(),
  date: z.string().optional().nullable(),
  link: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  order: z.number().optional(),
})

type FormData = z.infer<typeof schema>

function AchievementForm({
  defaultValues,
  onSave,
  onDelete,
  onCancel,
}: {
  defaultValues?: Partial<FormData>
  onSave: (saved?: Record<string, unknown>) => void
  onDelete?: () => void
  onCancel?: () => void
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { type: 'AWARD', order: 0, ...defaultValues },
  })

  const onSubmit = (data: FormData) => {
    startTransition(async () => {
      try {
        const saved = await upsertAchievement(data)
        toast.success('Achievement saved!')
        router.refresh()
        onSave(saved as Record<string, unknown>)
      } catch {
        toast.error('Failed to save achievement')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-5 bg-muted/30 rounded-xl border border-border">
      <input type="hidden" {...register('id')} />
      <input type="hidden" {...register('order')} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-foreground mb-1.5">
            Title <span className="text-destructive">*</span>
          </label>
          <input
            placeholder="1st Place at Smart India Hackathon"
            {...register('title')}
            className={cn(
              'w-full rounded-xl border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all',
              errors.title ? 'border-destructive' : 'border-border'
            )}
          />
          {errors.title && <p className="mt-1 text-xs text-destructive">{errors.title.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Category</label>
          <select
            {...register('type')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          >
            {ACHIEVEMENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Date</label>
          <input
            type="month"
            {...register('date')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-foreground mb-1.5">Reference Link</label>
          <input
            type="url"
            placeholder="https://devpost.com/software/..."
            {...register('link')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-foreground mb-1.5">Description</label>
          <textarea
            rows={3}
            placeholder="Describe the achievement, competition scale, or impact..."
            {...register('description')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all resize-none"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-2">
        {onDelete ? (
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-1.5 text-sm text-destructive hover:underline"
          >
            <Trash2 size={14} />
            Delete
          </button>
        ) : (
          <div />
        )}
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-accent transition-colors"
            >
              Cancel
            </button>
          )}
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all disabled:opacity-60"
          >
            {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save
          </button>
        </div>
      </div>
    </form>
  )
}

interface AchievementsSectionProps {
  data: Record<string, unknown>[]
}

export function AchievementsSection({ data }: AchievementsSectionProps) {
  const router = useRouter()
  const [items, setItems] = useState(data)
  const [prevData, setPrevData] = useState(data)
  if (data !== prevData) {
    setPrevData(data)
    setItems(data)
  }
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [showNew, setShowNew] = useState(items.length === 0)
  const [, startTransition] = useTransition()

  const handleSave = (saved?: Record<string, unknown>) => {
    setExpandedId(null)
    setShowNew(false)
    if (saved && saved.id) {
      setItems((prev) => {
        const idx = prev.findIndex((i) => (i.id as string) === (saved.id as string))
        if (idx >= 0) {
          const next = [...prev]
          next[idx] = saved
          return next
        }
        return [...prev, saved]
      })
    }
    router.refresh()
  }

  const handleDelete = (id: string) => {
    startTransition(async () => {
      try {
        await deleteAchievement(id)
        setItems((prev) => prev.filter((item) => (item.id as string) !== id))
        toast.success('Achievement deleted')
        router.refresh()
      } catch {
        toast.error('Failed to delete achievement')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10">
          <Trophy size={20} className="text-amber-500" />
        </div>
        <div>
          <h2 className="font-semibold text-foreground text-lg">Achievements & Awards</h2>
          <p className="text-sm text-muted-foreground">Highlight hackathons, scholarships, patents, and honors</p>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((item) => (
          <div key={item.id as string} className="premium-card overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setExpandedId(expandedId === (item.id as string) ? null : (item.id as string))
              }
              className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
            >
              <div>
                <p className="font-medium text-foreground">{item.title as string}</p>
                <p className="text-sm text-muted-foreground">
                  {ACHIEVEMENT_TYPES.find((t) => t.value === item.type)?.label || 'Award'}
                  {Boolean(item.description) && ` • ${String(item.description).slice(0, 60)}`}
                </p>
              </div>
              {expandedId === (item.id as string) ? (
                <ChevronUp size={16} className="text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-muted-foreground shrink-0" />
              )}
            </button>
            <AnimatePresence>
              {expandedId === (item.id as string) && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-4">
                    <AchievementForm
                      defaultValues={{
                        id: item.id as string,
                        title: item.title as string,
                        type: (item.type as FormData['type']) ?? 'AWARD',
                        date: item.date
                          ? new Date(item.date as string).toISOString().slice(0, 7)
                          : undefined,
                        link: (item.link as string | null) ?? '',
                        description: (item.description as string | null) ?? '',
                        order: (item.order as number) ?? 0,
                      }}
                      onSave={handleSave}
                      onDelete={() => handleDelete(item.id as string)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        {showNew && (
          <AchievementForm
            onSave={handleSave}
            onCancel={items.length > 0 ? () => setShowNew(false) : undefined}
          />
        )}
      </div>

      {!showNew && (
        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-4 text-sm font-medium text-muted-foreground hover:border-primary/40 hover:text-primary transition-all"
        >
          <Plus size={18} />
          Add Achievement
        </button>
      )}
    </div>
  )
}
