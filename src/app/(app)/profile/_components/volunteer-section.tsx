'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Heart, Plus, Trash2, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { upsertVolunteerExperience, deleteVolunteerExperience } from '@/server/actions/profile.actions'

const schema = z.object({
  id: z.string().optional().nullable(),
  organization: z.string().min(1, 'Organization is required'),
  role: z.string().optional().nullable(),
  description: z.string().optional().nullable(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  isCurrent: z.boolean().optional(),
  order: z.number().optional(),
})

type FormData = z.infer<typeof schema>

function VolunteerForm({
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
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { isCurrent: false, order: 0, ...defaultValues },
  })

  const isCurrent = watch('isCurrent')

  const onSubmit = (data: FormData) => {
    startTransition(async () => {
      try {
        const saved = await upsertVolunteerExperience(data)
        toast.success('Volunteer experience saved!')
        router.refresh()
        onSave(saved as Record<string, unknown>)
      } catch {
        toast.error('Failed to save volunteer experience')
      }
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 p-5 bg-muted/30 rounded-xl border border-border">
      <input type="hidden" {...register('id')} />
      <input type="hidden" {...register('order')} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">
            Organization <span className="text-destructive">*</span>
          </label>
          <input
            placeholder="Red Cross, Code.org, IEEE Student Branch..."
            {...register('organization')}
            className={cn(
              'w-full rounded-xl border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all',
              errors.organization ? 'border-destructive' : 'border-border'
            )}
          />
          {errors.organization && (
            <p className="mt-1 text-xs text-destructive">{errors.organization.message}</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Role</label>
          <input
            placeholder="Technical Mentor, Event Lead..."
            {...register('role')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Start Date</label>
          <input
            type="month"
            {...register('startDate')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">End Date</label>
          <input
            type="month"
            disabled={isCurrent}
            {...register('endDate')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all disabled:opacity-50"
          />
          <label className="flex items-center gap-2 mt-2 cursor-pointer">
            <input type="checkbox" {...register('isCurrent')} className="rounded border-border text-primary" />
            <span className="text-xs text-muted-foreground">Currently volunteering here</span>
          </label>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-sm font-medium text-foreground mb-1.5">Description</label>
          <textarea
            rows={3}
            placeholder="Describe your contributions, community impact, and leadership..."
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

interface VolunteerSectionProps {
  data: Record<string, unknown>[]
}

export function VolunteerSection({ data }: VolunteerSectionProps) {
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
        await deleteVolunteerExperience(id)
        setItems((prev) => prev.filter((item) => (item.id as string) !== id))
        toast.success('Volunteer experience deleted')
        router.refresh()
      } catch {
        toast.error('Failed to delete volunteer experience')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-500/10">
          <Heart size={20} className="text-red-500" />
        </div>
        <div>
          <h2 className="font-semibold text-foreground text-lg">Volunteer Experience</h2>
          <p className="text-sm text-muted-foreground">Add community work, mentoring, and non-profit roles</p>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((vol) => (
          <div key={vol.id as string} className="premium-card overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setExpandedId(expandedId === (vol.id as string) ? null : (vol.id as string))
              }
              className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
            >
              <div>
                <p className="font-medium text-foreground">{vol.organization as string}</p>
                <p className="text-sm text-muted-foreground">
                  {(vol.role as string) || 'Volunteer'}
                </p>
              </div>
              {expandedId === (vol.id as string) ? (
                <ChevronUp size={16} className="text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-muted-foreground shrink-0" />
              )}
            </button>
            <AnimatePresence>
              {expandedId === (vol.id as string) && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-4">
                    <VolunteerForm
                      defaultValues={{
                        id: vol.id as string,
                        organization: vol.organization as string,
                        role: (vol.role as string | null) ?? '',
                        description: (vol.description as string | null) ?? '',
                        startDate: vol.startDate
                          ? new Date(vol.startDate as string).toISOString().slice(0, 7)
                          : undefined,
                        endDate: vol.endDate
                          ? new Date(vol.endDate as string).toISOString().slice(0, 7)
                          : undefined,
                        isCurrent: Boolean(vol.isCurrent),
                        order: (vol.order as number) ?? 0,
                      }}
                      onSave={handleSave}
                      onDelete={() => handleDelete(vol.id as string)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        {showNew && (
          <VolunteerForm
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
          Add Volunteer Experience
        </button>
      )}
    </div>
  )
}
