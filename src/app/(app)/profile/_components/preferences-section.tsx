'use client'

import { useTransition } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { FileText, Save, Loader2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { upsertResumePreferences } from '@/server/actions/profile.actions'

const TEMPLATES = [
  { value: 'MODERN', label: 'Modern' },
  { value: 'PROFESSIONAL', label: 'Professional' },
  { value: 'MINIMAL', label: 'Minimal' },
  { value: 'ATS', label: 'ATS Classic' },
  { value: 'EXECUTIVE', label: 'Executive' },
  { value: 'CREATIVE', label: 'Creative' },
  { value: 'ACADEMIC', label: 'Academic' },
] as const

const COUNTRY_FORMATS = [
  { value: 'US', label: 'United States (Letter, no photo)' },
  { value: 'INDIA', label: 'India (A4)' },
  { value: 'EUROPE', label: 'Europe (A4 / Europass style)' },
  { value: 'CANADA', label: 'Canada (Letter)' },
] as const

const FONTS = ['Inter', 'Outfit', 'Roboto', 'Georgia', 'Merriweather']

const schema = z.object({
  preferredTemplate: z.enum(['MODERN', 'PROFESSIONAL', 'MINIMAL', 'ATS', 'EXECUTIVE', 'CREATIVE', 'ACADEMIC']),
  font: z.string().min(1),
  accentColor: z.string().min(1),
  pageCount: z.coerce.number().int().min(1).max(3),
  countryFormat: z.enum(['US', 'INDIA', 'EUROPE', 'CANADA']),
})

type FormData = z.infer<typeof schema>

interface PreferencesSectionProps {
  data?: Record<string, unknown> | null
}

export function PreferencesSection({ data }: PreferencesSectionProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const { register, handleSubmit } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      preferredTemplate: (data?.preferredTemplate as FormData['preferredTemplate']) ?? 'MODERN',
      font: (data?.font as string) ?? 'Inter',
      accentColor: (data?.accentColor as string) ?? '#6366f1',
      pageCount: Number(data?.pageCount ?? 1),
      countryFormat: (data?.countryFormat as FormData['countryFormat']) ?? 'US',
    },
  })

  const onSubmit = (formData: FormData) => {
    startTransition(async () => {
      try {
        await upsertResumePreferences(formData)
        toast.success('Resume preferences saved!')
        router.refresh()
      } catch {
        toast.error('Failed to save preferences')
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-500/10">
          <FileText size={20} className="text-slate-500" />
        </div>
        <div>
          <h2 className="font-semibold text-foreground text-lg">Resume Preferences</h2>
          <p className="text-sm text-muted-foreground">Set default template, typography, page length, and regional format</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="premium-card p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Default Template</label>
            <select
              {...register('preferredTemplate')}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
            >
              {TEMPLATES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Country / Format</label>
            <select
              {...register('countryFormat')}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
            >
              {COUNTRY_FORMATS.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Font Family</label>
            <select
              {...register('font')}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
            >
              {FONTS.map((font) => (
                <option key={font} value={font}>
                  {font}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Target Page Count</label>
            <select
              {...register('pageCount')}
              className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring transition-all"
            >
              <option value={1}>1 Page (Recommended)</option>
              <option value={2}>2 Pages</option>
              <option value={3}>3 Pages (Academic / CV)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">Accent Color</label>
            <input
              type="color"
              {...register('accentColor')}
              className="h-11 w-full rounded-xl border border-border bg-background p-1.5 cursor-pointer"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all disabled:opacity-60"
          >
            {isPending ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            Save Preferences
          </button>
        </div>
      </form>
    </div>
  )
}
