'use client'

import { useState, useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Award, Plus, Trash2, Save, Loader2, ChevronDown, ChevronUp } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { cn } from '@/lib/utils'
import { upsertCertification, deleteCertification } from '@/server/actions/profile.actions'

const schema = z.object({
  id: z.string().optional().nullable(),
  name: z.string().min(1, 'Certification name is required'),
  issuer: z.string().min(1, 'Issuer is required'),
  credentialId: z.string().optional().nullable(),
  credentialUrl: z.string().optional().nullable(),
  issueDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  neverExpires: z.boolean().optional(),
  order: z.number().optional(),
})

type FormData = z.infer<typeof schema>

function CertificationForm({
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
    defaultValues: { neverExpires: false, order: 0, ...defaultValues },
  })

  const neverExpires = watch('neverExpires')

  const onSubmit = (data: FormData) => {
    startTransition(async () => {
      try {
        const saved = await upsertCertification(data)
        toast.success('Certification saved!')
        router.refresh()
        onSave(saved as Record<string, unknown>)
      } catch {
        toast.error('Failed to save certification')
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
            Certification Name <span className="text-destructive">*</span>
          </label>
          <input
            placeholder="AWS Certified Solutions Architect"
            {...register('name')}
            className={cn(
              'w-full rounded-xl border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all',
              errors.name ? 'border-destructive' : 'border-border'
            )}
          />
          {errors.name && <p className="mt-1 text-xs text-destructive">{errors.name.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">
            Issuing Organization <span className="text-destructive">*</span>
          </label>
          <input
            placeholder="Amazon Web Services, Google, Coursera..."
            {...register('issuer')}
            className={cn(
              'w-full rounded-xl border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all',
              errors.issuer ? 'border-destructive' : 'border-border'
            )}
          />
          {errors.issuer && <p className="mt-1 text-xs text-destructive">{errors.issuer.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Credential ID</label>
          <input
            placeholder="e.g. AWS-ASA-12345"
            {...register('credentialId')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Credential URL</label>
          <input
            type="url"
            placeholder="https://www.credly.com/badges/..."
            {...register('credentialUrl')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Issue Date</label>
          <input
            type="month"
            {...register('issueDate')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-1.5">Expiry Date</label>
          <input
            type="month"
            disabled={neverExpires}
            {...register('expiryDate')}
            className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all disabled:opacity-50"
          />
          <label className="flex items-center gap-2 mt-2 cursor-pointer">
            <input type="checkbox" {...register('neverExpires')} className="rounded border-border text-primary" />
            <span className="text-xs text-muted-foreground">This credential does not expire</span>
          </label>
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

interface CertificationsSectionProps {
  data: Record<string, unknown>[]
}

export function CertificationsSection({ data }: CertificationsSectionProps) {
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
        await deleteCertification(id)
        setItems((prev) => prev.filter((item) => (item.id as string) !== id))
        toast.success('Certification deleted')
        router.refresh()
      } catch {
        toast.error('Failed to delete certification')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-500/10">
          <Award size={20} className="text-pink-500" />
        </div>
        <div>
          <h2 className="font-semibold text-foreground text-lg">Certifications</h2>
          <p className="text-sm text-muted-foreground">Add licenses, certificates, and credentials</p>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((cert) => (
          <div key={cert.id as string} className="premium-card overflow-hidden">
            <button
              type="button"
              onClick={() =>
                setExpandedId(expandedId === (cert.id as string) ? null : (cert.id as string))
              }
              className="w-full flex items-center justify-between p-4 text-left hover:bg-accent/30 transition-colors"
            >
              <div>
                <p className="font-medium text-foreground">{cert.name as string}</p>
                <p className="text-sm text-muted-foreground">
                  {cert.issuer as string}
                  {Boolean(cert.credentialId) && ` • ID: ${String(cert.credentialId)}`}
                </p>
              </div>
              {expandedId === (cert.id as string) ? (
                <ChevronUp size={16} className="text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown size={16} className="text-muted-foreground shrink-0" />
              )}
            </button>
            <AnimatePresence>
              {expandedId === (cert.id as string) && (
                <motion.div
                  initial={{ height: 0 }}
                  animate={{ height: 'auto' }}
                  exit={{ height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="px-4 pb-4">
                    <CertificationForm
                      defaultValues={{
                        id: cert.id as string,
                        name: cert.name as string,
                        issuer: cert.issuer as string,
                        credentialId: (cert.credentialId as string | null) ?? '',
                        credentialUrl: (cert.credentialUrl as string | null) ?? '',
                        issueDate: cert.issueDate
                          ? new Date(cert.issueDate as string).toISOString().slice(0, 7)
                          : undefined,
                        expiryDate: cert.expiryDate
                          ? new Date(cert.expiryDate as string).toISOString().slice(0, 7)
                          : undefined,
                        neverExpires: Boolean(cert.neverExpires),
                        order: (cert.order as number) ?? 0,
                      }}
                      onSave={handleSave}
                      onDelete={() => handleDelete(cert.id as string)}
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}

        {showNew && (
          <CertificationForm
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
          Add Certification
        </button>
      )}
    </div>
  )
}
