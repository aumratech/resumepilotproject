'use client'

import { useRef, useState } from 'react'
import Link from 'next/link'
import {
  FileUp,
  Loader2,
  Sparkles,
  BookOpen,
  Briefcase,
  MapPin,
  Clock,
  GraduationCap,
  IndianRupee,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import {
  analyzeJdIntelligenceAction,
  type JdIntelligenceOutput,
} from '@/server/actions/copilot-phase1.actions'
import { extractDocumentText } from '@/lib/sarvam/voice-api'
import { cn } from '@/lib/utils'

interface JdIntelligenceClientProps {
  jds: CopilotJdOption[]
  initialJdId: string
  defaultLanguage: string
  recentAnalyses: Array<{
    id: string
    title?: string | null
    company?: string | null
    language?: string | null
    extractedData?: JdIntelligenceOutput | null
    createdAt?: string
  }>
}

function PillGroup({
  title,
  items,
  tone = 'neutral',
}: {
  title: string
  items: string[]
  tone?: 'neutral' | 'strong' | 'subtle'
}) {
  if (!items || items.length === 0) return null
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item}
            className={cn(
              'rounded-full border px-2.5 py-1 text-xs font-medium',
              tone === 'strong'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : tone === 'subtle'
                ? 'border-border bg-muted/60 text-muted-foreground'
                : 'border-border bg-card text-foreground'
            )}
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  )
}

export function JdIntelligenceClient({
  jds,
  initialJdId,
  defaultLanguage,
  recentAnalyses,
}: JdIntelligenceClientProps) {
  const [selectedJdId, setSelectedJdId] = useState(initialJdId)
  const [jdText, setJdText] = useState(
    () => jds.find((j) => j.id === initialJdId)?.rawText ?? ''
  )
  const [language, setLanguage] = useState(defaultLanguage)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [showBeginner, setShowBeginner] = useState(false)
  const [result, setResult] = useState<JdIntelligenceOutput | null>(
    () => recentAnalyses[0]?.extractedData ?? null
  )
  const fileRef = useRef<HTMLInputElement>(null)

  const handleSelectJd = (id: string) => {
    setSelectedJdId(id)
    const found = jds.find((j) => j.id === id)
    if (found) setJdText(found.rawText)
  }

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setUploading(true)
    try {
      const res = await extractDocumentText(file, language)
      setJdText(res.text)
      setSelectedJdId('')
      toast.success(
        res.source === 'sarvam_doc_ai'
          ? 'Extracted job description using Sarvam Document AI.'
          : 'Loaded text from file.'
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to extract document text.')
    } finally {
      setUploading(false)
    }
  }

  const handleAnalyze = async () => {
    if (jdText.trim().length < 30) {
      toast.error('Paste or select a fuller job description first (at least 30 characters).')
      return
    }
    setLoading(true)
    setShowBeginner(false)
    try {
      const res = await analyzeJdIntelligenceAction({
        jdText,
        jdId: selectedJdId || null,
        language,
      })
      setResult(res.data)
      toast.success('JD analysis complete!')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'JD analysis failed.')
    } finally {
      setLoading(false)
    }
  }

  const metaItems = result
    ? [
        { icon: Briefcase, label: 'Experience', value: result.requiredExperience },
        { icon: GraduationCap, label: 'Education', value: result.requiredEducation },
        { icon: MapPin, label: 'Location', value: result.workLocation },
        { icon: Clock, label: 'Employment', value: result.employmentType },
        { icon: IndianRupee, label: 'Compensation', value: result.salary },
      ].filter((m) => m.value)
    : []

  return (
    <CopilotPageShell
      title="JD Intelligence"
      description="Understand any job description in plain language, extract verified requirements without hallucination, and break down every required skill."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={handleSelectJd}
    >
      {/* Input Card */}
      <div className="premium-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">
            Job Description Input
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.txt,.md,.png,.jpg,.jpeg"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent cursor-pointer disabled:opacity-50"
            >
              {uploading ? <Loader2 size={13} className="animate-spin" /> : <FileUp size={13} />}
              <span>{uploading ? 'Extracting...' : 'Upload PDF / Text'}</span>
            </button>

            <VoiceRecorder
              languageCode={language}
              dictate
              compact
              buttonLabel="Dictate JD"
              onTranscriptConfirmed={(text) => {
                setJdText((prev) => (prev ? `${prev}\n${text}` : text))
                toast.success('Voice dictation added.')
              }}
            />
          </div>
        </div>

        <textarea
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          rows={7}
          placeholder="Paste a job description here, select a Saved JD above, upload a PDF/TXT, or dictate requirements using voice..."
          className="w-full rounded-xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-y"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-muted-foreground">
            {jdText.trim() ? `${jdText.trim().split(/\s+/).length} words` : 'Never invents missing salary, location, or company details.'}
          </span>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={loading || jdText.trim().length < 30}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            <span>{loading ? 'Analyzing with Sarvam 105B...' : 'Analyse Job Description'}</span>
          </button>
        </div>
      </div>

      {/* Analysis Result */}
      {result && (
        <div className="space-y-6">
          {/* Header & Metadata */}
          <div className="premium-card p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-1">
                <h2 className="text-xl font-bold text-foreground">
                  {result.jobTitle || 'Role Title Not Specified'}
                </h2>
                <p className="text-sm text-muted-foreground">
                  {result.companyName || 'Company not mentioned in JD'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBeginner((p) => !p)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors',
                    showBeginner
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background text-foreground hover:bg-accent'
                  )}
                >
                  <BookOpen size={13} />
                  <span>Explain Like a Beginner</span>
                </button>
                <AudioPlayerControls
                  text={showBeginner ? result.beginnerExplanation : result.simpleExplanation}
                  languageCode={language}
                  label="Listen"
                />
                <Link
                  href={selectedJdId ? `/copilot/skill-gap?jdId=${selectedJdId}` : '/copilot/skill-gap'}
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                >
                  <span>Check Skill Match</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            </div>

            {metaItems.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {metaItems.map((m) => (
                  <div
                    key={m.label}
                    className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5"
                  >
                    <m.icon size={15} className="text-muted-foreground shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {m.label}
                      </p>
                      <p className="text-xs font-semibold text-foreground truncate">{m.value}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Simple / Beginner Explanation */}
            <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {showBeginner ? 'Beginner-Friendly Explanation' : 'Simplified Explanation'}
              </p>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                {showBeginner
                  ? result.beginnerExplanation || result.simpleExplanation
                  : result.simpleExplanation}
              </p>
            </div>

            {/* Skill & Keyword Groups */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <PillGroup
                title="Mandatory Technical Skills"
                items={result.mandatoryTechnicalSkills}
                tone="strong"
              />
              <PillGroup title="Preferred Technical Skills" items={result.preferredTechnicalSkills} />
              <PillGroup title="Tools & Technologies" items={result.toolsAndTechnologies} />
              <PillGroup title="Soft Skills" items={result.softSkills} tone="subtle" />
              <div className="md:col-span-2">
                <PillGroup title="Important Keywords" items={result.importantKeywords} tone="subtle" />
              </div>
            </div>

            {/* Responsibilities */}
            {result.responsibilities.length > 0 && (
              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Key Responsibilities
                </p>
                <ul className="space-y-1.5">
                  {result.responsibilities.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-foreground">
                      <CheckCircle2 size={14} className="text-muted-foreground shrink-0 mt-1" />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Skill-by-Skill Breakdown */}
          {result.skillBreakdowns.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-foreground">
                Required Skill Breakdowns ({result.skillBreakdowns.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.skillBreakdowns.map((sb) => (
                  <div key={sb.skill} className="premium-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-bold text-foreground text-sm">{sb.skill}</h4>
                      <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                        {sb.expectedProficiency}
                      </span>
                    </div>
                    <div className="space-y-2 text-xs text-muted-foreground leading-relaxed">
                      <p>
                        <span className="font-semibold text-foreground">What it means: </span>
                        {sb.meaning}
                      </p>
                      <p>
                        <span className="font-semibold text-foreground">Why required: </span>
                        {sb.whyRequired}
                      </p>
                      <p>
                        <span className="font-semibold text-foreground">Real project use: </span>
                        {sb.realWorldUsage}
                      </p>
                    </div>
                    {sb.learningActivities.length > 0 && (
                      <div className="border-t border-border pt-2.5 space-y-1">
                        <p className="text-[11px] font-semibold text-foreground">
                          Suggested Learning Activities
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-xs text-muted-foreground">
                          {sb.learningActivities.map((act, idx) => (
                            <li key={idx}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="flex items-center gap-2 pt-1">
                      <Link
                        href={`/copilot/roadmap?skill=${encodeURIComponent(sb.skill)}${
                          selectedJdId ? `&jdId=${selectedJdId}` : ''
                        }`}
                        className="text-[11px] font-semibold text-foreground hover:underline"
                      >
                        Add to Roadmap →
                      </Link>
                      <Link
                        href={`/copilot/assessments?skill=${encodeURIComponent(sb.skill)}`}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground hover:underline"
                      >
                        Take Skill Test →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Saved Analyses */}
      {recentAnalyses.length > 1 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Recent JD Analyses
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentAnalyses.slice(0, 6).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => item.extractedData && setResult(item.extractedData)}
                className="premium-card p-3.5 text-left hover:bg-accent transition-colors cursor-pointer"
              >
                <p className="text-xs font-semibold text-foreground truncate">
                  {item.title || 'Job Analysis'}
                </p>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {item.company || 'Company not specified'}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}
    </CopilotPageShell>
  )
}
