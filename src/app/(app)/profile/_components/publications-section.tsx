'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { BookOpen, Plus, Trash2, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { upsertPublication, deletePublication } from '@/server/actions/profile.actions'

const schema = z.object({
  id: z.string().optional().nullable(),
  title: z.string().min(1, 'Publication title is required'),
  journal: z.string().optional().nullable(),
  conference: z.string().optional().nullable(),
  date: z.string().optional().nullable(),
  authors: z.string().optional().nullable(),
  doi: z.string().optional().nullable(),
  url: z.string().optional().nullable(),
  order: z.number().optional(),
})

type FormData = z.infer<typeof schema>

function PublicationForm({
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
    defaultValues: { order: 0, ...defaultValues },
  })

  const onSubmit = (data: FormData) => {
    startTransition(async () => {
      try {
        const saved = await upsertPublication(data)
        toast.success('Publication saved!')
        router.refresh()
        onSave(saved as Record<string, unknown>)
      } catch {
        toast.error('Failed to save publication')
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
            Paper / Article Title <span className="text-destructive">*</span>
          </label>
          <input
            placeholder="Attention Is All You Need"
            {...register('title')}
            className={cn(
              'w-full rounded-xl border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all',
              errors.title ? 'border-destructive' : 'border-border'
            )}
          />
          {errors.title && <p className="mt-1 text-xs text-destructive">{errors.title.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Journal</label>
          <input
            placeholder="IEEE Transactions, Nature..."
            {...register('journal')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Conference</label>
          <input
            placeholder="NeurIPS, ICML, CVPR..."
            {...register('conference')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Authors</label>
          <input
            placeholder="J. Doe, A. Smith"
            {...register('authors')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Publication Date</label>
          <input
            type="month"
            {...register('date')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">DOI</label>
          <input
            placeholder="10.1109/..."
            {...register('doi')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Paper URL</label>
          <input
            type="url"
            placeholder="https://arxiv.org/abs/..."
            {...register('url')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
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

interface PublicationsSectionProps {
  data: Record<string, unknown>[]
}

export function PublicationsSection({ data }: PublicationsSectionProps) {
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
        await deletePublication(id)
        setItems((prev) => prev.filter((item) => (item.id as string) !== id))
        toast.success('Publication deleted')
        router.refresh()
      } catch {
        toast.error('Failed to delete publication')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-500/10">
          <BookOpen size={20} className="text-teal-500" />
        </div>
        <div>
          <h2 className="font-semibold text-foreground text-lg">Publications</h2>
          <p className="text-sm text-muted-foreground">Add research papers, articles, and conference talks</p>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((pub) => (
          <div key={pub.id as string} className="premium-card overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setExpandedId(expandedId === (pub.id as string) ? null : (pub.id as string))
              }
              className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
            >
              <div>
                <p className="font-medium text-foreground">{pub.title as string}</p>
                <p className="text-sm text-muted-foreground">
                  {[pub.journal as string, pub.conference as string].filter(Boolean).join(' • ') ||
                    (pub.authors as string) ||
                    'Research Publication'}
                </p>
              </div>
              {expandedId === (pub.id as string) ? (
                <ChevronUp size={16} className="text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-muted-foreground shrink-0" />
              )}
            </button>
            <AnimatePresence>
              {expandedId === (pub.id as string) && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-4">
                    <PublicationForm
                      defaultValues={{
                        id: pub.id as string,
                        title: pub.title as string,
                        journal: (pub.journal as string | null) ?? '',
                        conference: (pub.conference as string | null) ?? '',
                        authors: (pub.authors as string | null) ?? '',
                        doi: (pub.doi as string | null) ?? '',
                        url: (pub.url as string | null) ?? '',
                        date: pub.date
                          ? new Date(pub.date as string).toISOString().slice(0, 7)
                          : undefined,
                        order: (pub.order as number) ?? 0,
                      }}
                      onSave={handleSave}
                      onDelete={() => handleDelete(pub.id as string)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        {showNew && (
          <PublicationForm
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
          Add Publication
        </button>
      )}
    </div>
  )
}
