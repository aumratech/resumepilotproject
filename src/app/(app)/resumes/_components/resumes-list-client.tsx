'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Trash2,
  FileText,
  Loader2,
  Sparkles,
  Pencil,
  Check,
  X,
  Search,
  Copy,
  MessageSquare,
  ArrowUpRight,
} from 'lucide-react'
import { toast } from 'sonner'
import { deleteResumeAction, updateResumeTitleAction } from '@/server/actions/resume.actions'

interface Resume {
  id: string
  title?: string | null
  version: number
  atsScore?: number | null
  jdId?: string | null
  updatedAt: Date | string
  jd?: {
    title?: string | null
  } | null
}

interface ResumesListClientProps {
  initialResumes: Resume[]
  isVerified?: boolean
}

export function ResumesListClient({ initialResumes, isVerified = true }: ResumesListClientProps) {
  const [resumes, setResumes] = useState<Resume[]>(initialResumes)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [savingId, setSavingId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<'newest' | 'ats' | 'title'>('newest')

  const stats = useMemo(() => {
    const scored = resumes.filter((r) => typeof r.atsScore === 'number' && r.atsScore > 0)
    const avg =
      scored.length > 0
        ? Math.round(scored.reduce((acc, r) => acc + Number(r.atsScore), 0) / scored.length)
        : 0
    const best =
      scored.length > 0 ? Math.max(...scored.map((r) => Number(r.atsScore))) : 0
    return { total: resumes.length, avg, best }
  }, [resumes])

  const filteredResumes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = q
      ? resumes.filter(
          (r) =>
            (r.title || '').toLowerCase().includes(q) ||
            (r.jd?.title || '').toLowerCase().includes(q)
        )
      : [...resumes]

    if (sortBy === 'ats') {
      list.sort((a, b) => Number(b.atsScore ?? 0) - Number(a.atsScore ?? 0))
    } else if (sortBy === 'title') {
      list.sort((a, b) => (a.title || '').localeCompare(b.title || ''))
    } else {
      list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    }
    return list
  }, [resumes, searchQuery, sortBy])

  async function handleRename(id: string) {
    const trimmed = editingTitle.trim() || 'Untitled Resume'
    const previousResumes = resumes
    setResumes((prev) => prev.map((r) => (r.id === id ? { ...r, title: trimmed } : r)))
    setEditingId(null)
    setSavingId(id)
    try {
      await updateResumeTitleAction(id, trimmed)
      toast.success('Resume renamed')
    } catch (err: unknown) {
      setResumes(previousResumes)
      toast.error(err instanceof Error ? err.message : 'Failed to rename resume')
    } finally {
      setSavingId(null)
    }
  }

  async function handleDelete(e: React.MouseEvent, id: string, title?: string | null) {
    e.preventDefault()
    e.stopPropagation()

    if (!confirm(`Are you sure you want to delete "${title || 'this resume'}"?`)) {
      return
    }

    const previousResumes = resumes
    setDeletingId(id)
    setResumes((prev) => prev.filter((r) => r.id !== id))
    try {
      await deleteResumeAction(id)
      toast.success('Resume deleted')
    } catch (err: unknown) {
      setResumes(previousResumes)
      toast.error(err instanceof Error ? err.message : 'Failed to delete resume')
    } finally {
      setDeletingId(null)
    }
  }

  function handleCopyLink(id: string) {
    const url = `${window.location.origin}/r/${id}`
    navigator.clipboard.writeText(url).catch(() => {})
    toast.success('Public link copied (enable sharing inside resume to make it live)')
  }

  if (resumes.length === 0) {
    return (
      <div className="premium-card flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center mb-4 text-primary">
          <FileText className="h-7 w-7" />
        </div>
        <h3 className="font-semibold text-foreground text-lg mb-2">
          {!isVerified ? 'Email Verification Pending' : 'No resumes created yet'}
        </h3>
        <p className="text-muted-foreground text-sm mb-6 max-w-md">
          {!isVerified
            ? 'Please verify your email address using the link sent to your inbox to unlock resume creation.'
            : 'Start an AI chat, paste a job description, and generate your first ATS-tailored resume.'}
        </p>

        {isVerified ? (
          <Link
            href="/chat"
            className="flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all"
          >
            <Sparkles size={16} />
            <span>Create with AI Chat</span>
          </Link>
        ) : (
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-2.5 text-xs text-primary font-medium">
            Resume creation unlocks right after email verification
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Compact Productivity Summary */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        <div className="premium-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Total Resumes</p>
          <p className="text-2xl font-bold font-display text-foreground mt-1">{stats.total}</p>
        </div>
        <div className="premium-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Average ATS</p>
          <p className="text-2xl font-bold font-display text-foreground mt-1">
            {stats.avg > 0 ? `${stats.avg}%` : '—'}
          </p>
        </div>
        <div className="premium-card p-4">
          <p className="text-[11px] font-medium text-muted-foreground">Best Match</p>
          <p className="text-2xl font-bold font-display text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.best > 0 ? `${stats.best}%` : '—'}
          </p>
        </div>
      </div>

      {/* Search & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search resumes or target role..."
            className="w-full rounded-xl border border-border bg-card pl-9 pr-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'ats' | 'title')}
            className="rounded-xl border border-border bg-card px-3 py-2 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25"
          >
            <option value="newest">Sort: Most Recent</option>
            <option value="ats">Sort: Highest ATS</option>
            <option value="title">Sort: Title (A–Z)</option>
          </select>

          <Link
            href="/chat"
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all shrink-0"
          >
            <Sparkles size={13} />
            <span>New Tailored Resume</span>
          </Link>
        </div>
      </div>

      {/* Resumes Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredResumes.map((resume) => (
          <div
            key={resume.id}
            className="premium-card p-5 space-y-4 flex flex-col justify-between group relative"
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <FileText className="h-4 w-4" />
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] rounded-full bg-muted px-2 py-0.5 text-muted-foreground font-mono mr-1">
                    v{resume.version}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleCopyLink(resume.id)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all cursor-pointer"
                    title="Copy share link"
                  >
                    <Copy size={13} />
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, resume.id, resume.title)}
                    disabled={deletingId === resume.id}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-all cursor-pointer"
                    title="Delete Resume"
                  >
                    {deletingId === resume.id ? (
                      <Loader2 size={14} className="animate-spin text-destructive" />
                    ) : (
                      <Trash2 size={14} />
                    )}
                  </button>
                </div>
              </div>

              <div>
                {editingId === resume.id ? (
                  <div className="flex items-center gap-1.5 my-1">
                    <input
                      type="text"
                      value={editingTitle}
                      onChange={(e) => setEditingTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename(resume.id)
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      autoFocus
                      className="flex-1 rounded-lg border border-primary bg-background px-2 py-1 text-xs font-semibold text-foreground focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRename(resume.id)}
                      disabled={savingId === resume.id}
                      className="p-1 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-all disabled:opacity-50"
                      title="Save"
                    >
                      {savingId === resume.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="p-1 rounded-lg border border-border text-muted-foreground hover:bg-accent transition-all"
                      title="Cancel"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 group/title">
                    <Link
                      href={`/resumes/${resume.id}`}
                      className="font-semibold text-foreground hover:text-primary transition-colors truncate text-sm"
                    >
                      {resume.title ?? 'Untitled Resume'}
                    </Link>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        setEditingId(resume.id)
                        setEditingTitle(resume.title || 'Untitled Resume')
                      }}
                      className="p-1 rounded text-muted-foreground hover:text-foreground opacity-50 group-hover/title:opacity-100 transition-all shrink-0 cursor-pointer"
                      title="Rename Resume"
                    >
                      <Pencil size={12} />
                    </button>
                  </div>
                )}

                {resume.jd?.title && (
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    Target: {resume.jd.title}
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground mt-1">
                  Updated{' '}
                  {new Date(resume.updatedAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </p>
              </div>

              {typeof resume.atsScore === 'number' && resume.atsScore > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground font-medium">ATS Match</span>
                    <span className="font-semibold text-foreground">{resume.atsScore}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, resume.atsScore)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-border">
              <Link
                href={`/resumes/${resume.id}`}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <span>Open Resume</span>
                <ArrowUpRight size={13} />
              </Link>
              <Link
                href={resume.jdId ? `/chat?jdId=${resume.jdId}` : '/chat'}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-accent transition-colors"
                title="Tailor in AI Chat"
              >
                <MessageSquare size={13} />
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
