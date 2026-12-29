'use client'

import React, { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowUp,
  ArrowDown,
  Square,
  Plus,
  MessageSquare,
  Sparkles,
  Loader2,
  Trash2,
  Pencil,
  Check,
  X,
  Copy,
  RotateCcw,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  BookmarkCheck,
  Briefcase,
  FileSearch,
  Target,
  Wand2,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  SquarePen,
  Mic,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { createTailoredResumeAction } from '@/server/actions/resume.actions'
import type { ChatMode } from '@/lib/ai/openai'
import { LanguageSelector } from '@/components/copilot/language-selector'
import { VoiceRecorder } from '@/components/copilot/voice-recorder'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import { getLanguageLabel } from '@/lib/sarvam/config'
import { useNavigation } from '@/components/layout/navigation-provider'

export interface Message {
  id: string
  chatId?: string
  role: 'USER' | 'ASSISTANT' | 'SYSTEM'
  content: string
  createdAt: Date | string
  jdLabel?: string
}

export interface Chat {
  id: string
  userId: string
  title: string
  createdAt: Date | string
  updatedAt: Date | string
  messages?: Message[]
}

export interface SavedJdOption {
  id: string
  title: string
  company?: string | null
  rawText: string
  createdAt: string
}

export interface ChatInterfaceProps {
  userId: string
  chats: Chat[]
  savedJds?: SavedJdOption[]
  initialJdId?: string | null
  profileSummary?: string
  profileComplete?: boolean
  profileStats?: {
    skillsCount: number
    projectsCount: number
    experiencesCount: number
  }
}

interface AttachedJd {
  id?: string
  title: string
  company?: string | null
  rawText: string
}

interface ResumeProposalData {
  targetRole: string
  selectedProjects?: string[]
  selectedSkills?: string[]
  atsScore?: number
}

const MODE_OPTIONS: Array<{ id: ChatMode; label: string; placeholder: string }> = [
  { id: 'auto', label: 'Auto', placeholder: 'Ask anything, paste a job description, or describe your target role...' },
  { id: 'analyze_jd', label: 'Analyze JD', placeholder: 'Paste the job description to match against your profile...' },
  { id: 'rewrite_bullets', label: 'Bullets', placeholder: 'Paste a resume bullet point to make it stronger & ATS-ready...' },
  { id: 'cover_letter', label: 'Cover Letter', placeholder: 'Add any highlights you want emphasized in your cover letter...' },
  { id: 'interview_prep', label: 'Interview', placeholder: 'Specify the interview round or topic you want to practice...' },
]

const STARTER_CARDS = [
  {
    title: 'Analyze a Job Description',
    desc: 'Paste a JD to get requirements & match score',
    prompt: 'Analyze the job description I paste next and tell me how well my profile fits, including matched skills, missing skills, and top projects to include.',
    mode: 'analyze_jd' as ChatMode,
    icon: FileSearch,
  },
  {
    title: 'Find My Skill Gaps',
    desc: 'See what keywords or skills to emphasize',
    prompt: 'What skills and ATS keywords am I missing for a Senior Full Stack Engineer role based on my saved profile?',
    mode: 'auto' as ChatMode,
    icon: Target,
  },
  {
    title: 'Rewrite Resume Bullets',
    desc: 'Turn plain bullets into quantified impact',
    prompt: 'Help me rewrite my resume bullet points to be stronger, quantified, and ATS-friendly.',
    mode: 'rewrite_bullets' as ChatMode,
    icon: Wand2,
  },
  {
    title: 'Build a Tailored Resume',
    desc: 'Select best projects & skills from profile',
    prompt: 'Review my saved profile and recommend the best projects, skills, and experiences to build a tailored Software Engineer resume.',
    mode: 'auto' as ChatMode,
    icon: Sparkles,
  },
]

function formatInline(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g)
  return tokens.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[12px] text-primary border border-border/70"
        >
          {part.slice(1, -1)}
        </code>
      )
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/)
    if (linkMatch) {
      return (
        <a
          key={i}
          href={linkMatch[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-primary underline underline-offset-2 hover:opacity-80"
        >
          {linkMatch[1]}
        </a>
      )
    }
    return part
  })
}

function parseProposalPayload(raw: string): ResumeProposalData {
  const trimmed = raw.trim()
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<ResumeProposalData>
      return {
        targetRole: parsed.targetRole?.trim() || 'Software Engineer',
        selectedProjects: Array.isArray(parsed.selectedProjects)
          ? parsed.selectedProjects.map(String)
          : undefined,
        selectedSkills: Array.isArray(parsed.selectedSkills)
          ? parsed.selectedSkills.map(String)
          : undefined,
        atsScore: typeof parsed.atsScore === 'number' ? parsed.atsScore : undefined,
      }
    } catch {
      // Fallback to plain string role
    }
  }
  return { targetRole: trimmed || 'Software Engineer' }
}

function ResumeApprovalCard({
  proposal,
  jdText,
}: {
  proposal: ResumeProposalData
  jdText?: string
}) {
  const [isCreating, setIsCreating] = useState(false)
  const [createdId, setCreatedId] = useState<string | null>(null)
  const router = useRouter()

  const handleApprove = async () => {
    setIsCreating(true)
    try {
      const res = await createTailoredResumeAction({
        targetRole: proposal.targetRole,
        title: `${proposal.targetRole} Resume`,
        selectedProjects: proposal.selectedProjects,
        selectedSkills: proposal.selectedSkills,
        jdText: jdText || undefined,
      })
      if (res.success && res.resumeId) {
        setCreatedId(res.resumeId)
        toast.success(`Tailored resume for ${proposal.targetRole} created!`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create resume.')
    } finally {
      setIsCreating(false)
    }
  }

  return (
    <div className="my-4 rounded-2xl border border-primary/25 bg-primary/[0.04] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-primary font-semibold text-sm">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/15">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="leading-tight">Ready to Generate Resume</p>
            <p className="text-[11px] font-normal text-muted-foreground">
              Tailored for <strong className="text-foreground">{proposal.targetRole}</strong>
            </p>
          </div>
        </div>
        {typeof proposal.atsScore === 'number' && (
          <span className="rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
            {proposal.atsScore}% ATS
          </span>
        )}
      </div>

      {(proposal.selectedProjects?.length || proposal.selectedSkills?.length) ? (
        <div className="space-y-1.5 text-xs">
          {proposal.selectedProjects && proposal.selectedProjects.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground font-medium">Projects:</span>
              {proposal.selectedProjects.slice(0, 4).map((p) => (
                <span key={p} className="rounded-md bg-card border border-border px-2 py-0.5 text-[11px] text-foreground">
                  {p}
                </span>
              ))}
            </div>
          )}
          {proposal.selectedSkills && proposal.selectedSkills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground font-medium">Skills:</span>
              {proposal.selectedSkills.slice(0, 8).map((s) => (
                <span key={s} className="rounded-md bg-muted px-2 py-0.5 text-[11px] text-foreground">
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          Uses your saved profile details tailored for <strong>{proposal.targetRole}</strong>.
        </p>
      )}

      {createdId ? (
        <div className="pt-1 flex flex-col sm:flex-row gap-2 items-center justify-between">
          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
            <CheckCircle2 size={15} /> Resume created successfully
          </span>
          <button
            type="button"
            onClick={() => router.push(`/resumes/${createdId}`)}
            className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all cursor-pointer"
          >
            <span>Open &amp; Export Resume</span>
            <ArrowRight size={14} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleApprove}
          disabled={isCreating}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary py-2.5 text-xs font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all disabled:opacity-50 cursor-pointer"
        >
          {isCreating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating Tailored Resume...</span>
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              <span>Approve &amp; Create Tailored Resume</span>
            </>
          )}
        </button>
      )}
    </div>
  )
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = () => {
    navigator.clipboard.writeText(code).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  return (
    <div className="my-3 rounded-xl border border-border bg-muted/60 overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border bg-muted/80 text-[11px] text-muted-foreground">
        <span className="font-mono uppercase">{language || 'text'}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-foreground transition-colors cursor-pointer"
        >
          {copied ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-xs font-mono leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  )
}

function MarkdownMessage({ content, jdText }: { content: string; jdText?: string }) {
  const lines = content.split('\n')
  const elements: React.ReactNode[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    // Proposal block
    if (trimmed.startsWith('```create_resume_proposal:')) {
      const payloadRaw = trimmed.slice('```create_resume_proposal:'.length)
      elements.push(
        <ResumeApprovalCard
          key={`prop-${i}`}
          proposal={parseProposalPayload(payloadRaw)}
          jdText={jdText}
        />
      )
      i++
      while (i < lines.length && lines[i].trim() !== '```' && !lines[i].trim().startsWith('```')) {
        i++
      }
      if (i < lines.length && lines[i].trim() === '```') i++
      continue
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      elements.push(<CodeBlock key={`code-${i}`} language={lang} code={codeLines.join('\n')} />)
      continue
    }

    // Markdown table
    if (trimmed.startsWith('|') && i + 1 < lines.length && /^\|[\s|:-]+\|$/.test(lines[i + 1].trim())) {
      const parseRow = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => cell.trim())

      const headers = parseRow(lines[i])
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]))
        i++
      }

      elements.push(
        <div key={`tbl-${i}`} className="my-3 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/70 border-b border-border">
              <tr>
                {headers.map((h, idx) => (
                  <th key={idx} className="px-3 py-2 font-semibold text-foreground">
                    {formatInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 bg-card/50">
              {rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-2 text-foreground/90 align-top">
                      {formatInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    if (trimmed === '---' || trimmed === '***') {
      elements.push(<hr key={`hr-${i}`} className="my-4 border-border/70" />)
      i++
      continue
    }

    if (trimmed.startsWith('> ')) {
      elements.push(
        <blockquote
          key={`bq-${i}`}
          className="my-2 border-l-2 border-primary/50 pl-3 py-0.5 text-muted-foreground italic"
        >
          {formatInline(trimmed.slice(2))}
        </blockquote>
      )
      i++
      continue
    }

    if (line.startsWith('#### ')) {
      elements.push(
        <h4 key={i} className="text-[13px] font-semibold text-foreground mt-4 mb-1.5">
          {formatInline(line.slice(5))}
        </h4>
      )
      i++
      continue
    }
    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={i} className="text-sm font-bold text-foreground mt-4 mb-1.5">
          {formatInline(line.slice(4))}
        </h3>
      )
      i++
      continue
    }
    if (line.startsWith('## ')) {
      elements.push(
        <h2 key={i} className="text-base font-bold text-foreground mt-5 mb-2">
          {formatInline(line.slice(3))}
        </h2>
      )
      i++
      continue
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h1 key={i} className="text-lg font-extrabold text-foreground mt-5 mb-2">
          {formatInline(line.slice(2))}
        </h1>
      )
      i++
      continue
    }

    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      elements.push(
        <div key={i} className="flex items-start gap-2.5 ml-1 my-1">
          <span className="text-primary font-bold select-none mt-[1px]">•</span>
          <span className="flex-1 text-foreground/95">{formatInline(trimmed.slice(2))}</span>
        </div>
      )
      i++
      continue
    }

    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/)
    if (numMatch) {
      elements.push(
        <div key={i} className="flex items-start gap-2.5 ml-1 my-1">
          <span className="text-primary font-semibold font-mono text-xs select-none mt-[2px]">
            {numMatch[1]}.
          </span>
          <span className="flex-1 text-foreground/95">{formatInline(numMatch[2])}</span>
        </div>
      )
      i++
      continue
    }

    if (!trimmed) {
      elements.push(<div key={i} className="h-1.5" />)
      i++
      continue
    }

    elements.push(
      <p key={i} className="text-foreground/95 leading-7">
        {formatInline(line)}
      </p>
    )
    i++
  }

  return <div className="space-y-1 text-[14.5px] leading-relaxed">{elements}</div>
}

function getDateGroup(dateValue: Date | string): string {
  const date = new Date(dateValue)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000
  const startOfWeek = startOfToday - 7 * 24 * 60 * 60 * 1000
  const ts = date.getTime()

  if (ts >= startOfToday) return 'Today'
  if (ts >= startOfYesterday) return 'Yesterday'
  if (ts >= startOfWeek) return 'Previous 7 Days'
  return 'Older'
}

export function ChatInterface({
  userId,
  chats: initialChats,
  savedJds = [],
  initialJdId = null,
  profileSummary,
  profileComplete,
  profileStats,
}: ChatInterfaceProps) {
  const [chats, setChats] = useState<Chat[]>(initialChats)
  const [activeChatId, setActiveChatId] = useState<string | null>(
    initialJdId ? null : initialChats[0]?.id ?? null
  )
  const [messages, setMessages] = useState<Message[]>(
    initialJdId ? [] : initialChats[0]?.messages ?? []
  )
  const [input, setInput] = useState('')
  const [mode, setMode] = useState<ChatMode>('auto')
  const [attachedJd, setAttachedJd] = useState<AttachedJd | null>(() => {
    if (!initialJdId) return null
    const found = savedJds.find((j) => j.id === initialJdId)
    return found
      ? { id: found.id, title: found.title, company: found.company, rawText: found.rawText }
      : null
  })
  const [lastActiveJdText, setLastActiveJdText] = useState<string>(() => {
    if (!initialJdId) return ''
    return savedJds.find((j) => j.id === initialJdId)?.rawText ?? ''
  })

  const [isStreaming, setIsStreaming] = useState(false)
  const [streamingContent, setStreamingContent] = useState('')
  const [chatError, setChatError] = useState<string | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [jdPickerOpen, setJdPickerOpen] = useState(false)
  const [editingChatId, setEditingChatId] = useState<string | null>(null)
  const [editingTitle, setEditingTitle] = useState('')
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [showScrollBottom, setShowScrollBottom] = useState(false)
  const [voiceLang, setVoiceLang] = useState('en-IN')
  const [voiceRecorderOpen, setVoiceRecorderOpen] = useState(false)
  const { isKeyboardOpen } = useNavigation()

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const jdPickerRef = useRef<HTMLDivElement>(null)
  const [activeController, setActiveController] = useState<AbortController | null>(null)

  const activeChat = chats.find((c) => c.id === activeChatId) ?? null
  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode) ?? MODE_OPTIONS[0]

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (jdPickerRef.current && !jdPickerRef.current.contains(e.target as Node)) {
        setJdPickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  useEffect(() => {
    if (!showScrollBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' })
    }
  }, [messages, streamingContent, isStreaming, showScrollBottom])

  const handleScroll = () => {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBottom(distanceFromBottom > 160)
  }

  const scrollToBottom = () => {
    setShowScrollBottom(false)
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const groupedChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = q
      ? chats.filter((c) => (c.title || '').toLowerCase().includes(q))
      : chats

    const groups: Record<string, Chat[]> = {
      Today: [],
      Yesterday: [],
      'Previous 7 Days': [],
      Older: [],
    }
    for (const chat of filtered) {
      const bucket = getDateGroup(chat.updatedAt || chat.createdAt)
      groups[bucket].push(chat)
    }
    return Object.entries(groups).filter(([, list]) => list.length > 0)
  }, [chats, searchQuery])

  const handleNewChatClick = () => {
    activeController?.abort()
    setActiveController(null)
    setIsStreaming(false)
    setStreamingContent('')
    setChatError(null)
    setActiveChatId(null)
    setMessages([])
    setMobileDrawerOpen(false)
    textareaRef.current?.focus()
  }

  const createNewChat = async (): Promise<Chat | null> => {
    try {
      const res = await fetch('/api/chats', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })
      if (res.ok) {
        const chat = (await res.json()) as Chat
        const fullChat: Chat = { ...chat, messages: [] }
        setChats((prev) => [fullChat, ...prev])
        setActiveChatId(chat.id)
        return fullChat
      }
      const errBody = await res.json().catch(() => null)
      toast.error(errBody?.error || 'Failed to create new chat')
    } catch {
      toast.error('Network error while creating chat')
    }
    return null
  }

  const loadChat = async (chatId: string) => {
    activeController?.abort()
    setActiveController(null)
    setIsStreaming(false)
    setStreamingContent('')
    setChatError(null)
    setActiveChatId(chatId)
    setMobileDrawerOpen(false)

    const existing = chats.find((c) => c.id === chatId)
    if (existing?.messages && existing.messages.length > 0) {
      setMessages(existing.messages)
      return
    }

    try {
      const res = await fetch(`/api/chats/${chatId}/messages`)
      if (res.ok) {
        const data = await res.json()
        const loaded: Message[] = data.messages ?? []
        setMessages(loaded)
        setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, messages: loaded } : c)))
      }
    } catch {
      toast.error('Failed to load chat history')
    }
  }

  const handleRenameSubmit = async (chatId: string) => {
    const trimmed = editingTitle.trim()
    setEditingChatId(null)
    if (!trimmed) return
    const prevChats = chats
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, title: trimmed } : c)))
    try {
      const res = await fetch(`/api/chats/${chatId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: trimmed }),
      })
      if (!res.ok) throw new Error()
    } catch {
      setChats(prevChats)
      toast.error('Failed to rename chat')
    }
  }

  const deleteChat = async (e: React.MouseEvent, chatId: string) => {
    e.stopPropagation()
    const prevChats = chats
    const remaining = chats.filter((c) => c.id !== chatId)
    setChats(remaining)
    if (activeChatId === chatId) {
      if (remaining.length > 0) {
        loadChat(remaining[0].id)
      } else {
        setActiveChatId(null)
        setMessages([])
      }
    }
    try {
      const res = await fetch(`/api/chats/${chatId}`, { method: 'DELETE' })
      if (!res.ok) throw new Error()
      toast.success('Chat deleted')
    } catch {
      setChats(prevChats)
      toast.error('Failed to delete chat')
    }
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (file.size > 2 * 1024 * 1024) {
      toast.error('File is too large (max 2 MB).')
      return
    }

    try {
      const text = await file.text()
      if (!text.trim()) {
        toast.error('Uploaded file is empty.')
        return
      }
      const cleanName = file.name.replace(/\.(txt|md|text)$/i, '')
      setAttachedJd({ title: cleanName, rawText: text.trim().slice(0, 12000) })
      setLastActiveJdText(text.trim().slice(0, 12000))
      toast.success(`Attached "${cleanName}" as Job Description`)
    } catch {
      toast.error('Could not read file. Please upload a .txt or .md file.')
    }
  }

  const stopStreaming = () => {
    activeController?.abort()
    setActiveController(null)
    if (streamingContent.trim()) {
      const partialMsg: Message = {
        id: `ai-${crypto.randomUUID()}`,
        role: 'ASSISTANT',
        content: streamingContent,
        createdAt: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, partialMsg])
    }
    setStreamingContent('')
    setIsStreaming(false)
  }

  const streamReply = async ({
    targetChatId,
    history,
    jdPayload,
    selectedMode,
  }: {
    targetChatId: string
    history: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
    jdPayload: AttachedJd | null
    selectedMode: ChatMode
  }) => {
    setIsStreaming(true)
    setStreamingContent('')
    setChatError(null)
    setShowScrollBottom(false)

    const controller = new AbortController()
    setActiveController(controller)

    let fullContent = ''

    const processLine = (line: string) => {
      if (!line.startsWith('data: ')) return
      const data = line.slice(6).trim()
      if (!data || data === '[DONE]') return
      try {
        const parsed = JSON.parse(data) as { content?: string; error?: string }
        if (parsed.error) throw new Error(parsed.error)
        if (parsed.content) {
          fullContent += parsed.content
          setStreamingContent(fullContent)
        }
      } catch (err) {
        if (err instanceof Error && err.message && !err.message.includes('JSON')) {
          throw err
        }
      }
    }

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history,
          chatId: targetChatId,
          jdId: jdPayload?.id,
          jdText: jdPayload?.id ? undefined : jdPayload?.rawText,
          jdTitle: jdPayload?.title,
          jdCompany: jdPayload?.company,
          mode: selectedMode,
          profileSummary,
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => null)
        throw new Error(errData?.error || `Request failed (${res.status})`)
      }

      const reader = res.body?.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const line of lines) {
            processLine(line)
          }
        }
        // Flush any remaining buffered line
        if (buffer.trim()) {
          processLine(buffer)
        }
      }

      if (!fullContent.trim()) {
        throw new Error('Empty response received from AI. Please try again.')
      }

      const aiMsg: Message = {
        id: `ai-${crypto.randomUUID()}`,
        role: 'ASSISTANT',
        content: fullContent,
        createdAt: new Date().toISOString(),
      }
      setMessages((prev) => [...prev, aiMsg])
      setChats((prev) =>
        prev.map((c) =>
          c.id === targetChatId
            ? {
                ...c,
                updatedAt: new Date().toISOString(),
                messages: [...(c.messages ?? []), aiMsg],
              }
            : c
        )
      )
      setStreamingContent('')
    } catch (err) {
      if (controller.signal.aborted) return
      const msg = err instanceof Error ? err.message : 'Failed to get AI response.'
      setChatError(msg)
      toast.error(msg)
    } finally {
      setActiveController((curr) => (curr === controller ? null : curr))
      setIsStreaming(false)
    }
  }

  const sendMessage = async (
    overrideContent?: string,
    overrideMode?: ChatMode,
    overrideJd?: AttachedJd | null
  ) => {
    const activeJd = overrideJd !== undefined ? overrideJd : attachedJd
    const selectedMode = overrideMode ?? mode
    const rawText = (overrideContent ?? input).trim()
    const text =
      rawText ||
      (activeJd ? `Analyze the attached job description for ${activeJd.title}${activeJd.company ? ` at ${activeJd.company}` : ''} and match it against my profile.` : '')

    if (!text || isStreaming) return

    setInput('')
    if (textareaRef.current) textareaRef.current.style.height = 'auto'

    let currentChatId = activeChatId
    if (!currentChatId) {
      const newChat = await createNewChat()
      if (!newChat) return
      currentChatId = newChat.id
    }

    if (activeJd?.rawText) {
      setLastActiveJdText(activeJd.rawText)
    } else if (text.length > 220) {
      setLastActiveJdText(text)
    }

    const titleSnippet =
      (activeJd ? `${activeJd.title}${activeJd.company ? ` @ ${activeJd.company}` : ''}` : text).slice(
        0,
        60
      ) + (text.length > 60 && !activeJd ? '...' : '')

    setChats((prev) =>
      prev.map((c) =>
        c.id === currentChatId && (c.title === 'New Chat' || !c.title)
          ? { ...c, title: titleSnippet, updatedAt: new Date().toISOString() }
          : c
      )
    )

    const userMsg: Message = {
      id: `temp-${crypto.randomUUID()}`,
      role: 'USER',
      content: text,
      createdAt: new Date().toISOString(),
      jdLabel: activeJd ? `${activeJd.title}${activeJd.company ? ` · ${activeJd.company}` : ''}` : undefined,
    }

    const nextMessages = [...messages, userMsg]
    setMessages(nextMessages)
    setChats((prev) =>
      prev.map((c) =>
        c.id === currentChatId
          ? { ...c, updatedAt: new Date().toISOString(), messages: [...(c.messages ?? []), userMsg] }
          : c
      )
    )

    // Save user message in DB in background without delaying streaming
    fetch(`/api/chats/${currentChatId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'USER', content: text }),
    }).catch(console.error)

    const apiHistory = nextMessages.map((m) => ({
      role: (m.role.toLowerCase() === 'assistant' ? 'assistant' : m.role.toLowerCase() === 'system' ? 'system' : 'user') as
        | 'user'
        | 'assistant'
        | 'system',
      content: m.content,
    }))

    await streamReply({
      targetChatId: currentChatId,
      history: apiHistory,
      jdPayload: activeJd,
      selectedMode,
    })
  }

  const handleRegenerate = async (assistantIndex: number) => {
    if (isStreaming || !activeChatId) return
    const historyUpToPrevUser = messages.slice(0, assistantIndex)
    if (historyUpToPrevUser.length === 0) return

    setMessages(historyUpToPrevUser)
    await streamReply({
      targetChatId: activeChatId,
      history: historyUpToPrevUser.map((m) => ({
        role: (m.role.toLowerCase() === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        content: m.content,
      })),
      jdPayload: attachedJd,
      selectedMode: mode,
    })
  }

  const handleCopyMessage = (id: string, content: string) => {
    navigator.clipboard.writeText(content).catch(() => {})
    setCopiedMsgId(id)
    setTimeout(() => setCopiedMsgId(null), 1600)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const handleTextareaChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value)
    e.target.style.height = 'auto'
    e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px'
  }

  return (
    <div className="relative flex h-full overflow-hidden bg-background">
      {/* Mobile Drawer Backdrop */}
      <AnimatePresence>
        {mobileDrawerOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Unified Responsive Chat History Sidebar */}
      <aside
        className={cn(
          'flex-col border-r border-border bg-sidebar text-sidebar-foreground shrink-0 overflow-hidden transition-all duration-200',
          mobileDrawerOpen
            ? 'fixed inset-y-0 left-0 z-50 flex w-72 shadow-2xl md:static md:shadow-none'
            : 'hidden md:flex',
          sidebarOpen ? 'md:w-[260px] md:opacity-100' : 'md:w-0 md:border-r-0 md:opacity-0'
        )}
      >
        <div className="flex flex-col h-full w-72 md:w-[260px]">
          {/* Top New Chat + Search */}
          <div className="p-3 space-y-2.5 border-b border-sidebar-border shrink-0">
            <button
              type="button"
              onClick={handleNewChatClick}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-sidebar-border bg-background/80 px-3.5 py-2.5 text-sm font-medium text-foreground hover:bg-accent transition-colors cursor-pointer shadow-xs"
            >
              <span className="flex items-center gap-2">
                <SquarePen size={15} className="text-primary" />
                New chat
              </span>
              <Plus size={14} className="text-muted-foreground" />
            </button>

            <div className="relative">
              <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search chats..."
                className="w-full rounded-lg border border-sidebar-border bg-background/50 pl-8 pr-3 py-1.5 text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
              />
            </div>
          </div>

          {/* Grouped Chat History */}
          <div className="flex-1 overflow-y-auto px-2 py-3 space-y-4">
            {groupedChats.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                {searchQuery ? 'No matching chats.' : 'No conversations yet.'}
              </p>
            ) : (
              groupedChats.map(([label, list]) => (
                <div key={label} className="space-y-0.5">
                  <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                    {label}
                  </p>
                  {list.map((chat) => {
                    const isEditing = editingChatId === chat.id
                    const isActive = activeChatId === chat.id
                    return (
                      <div
                        key={chat.id}
                        onClick={() => !isEditing && loadChat(chat.id)}
                        className={cn(
                          'group flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-2 text-left transition-colors cursor-pointer',
                          isActive
                            ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                            : 'text-sidebar-foreground/90 hover:bg-sidebar-accent/60'
                        )}
                      >
                        {isEditing ? (
                          <div
                            className="flex items-center gap-1 w-full"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              value={editingTitle}
                              autoFocus
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleRenameSubmit(chat.id)
                                if (e.key === 'Escape') setEditingChatId(null)
                              }}
                              onBlur={() => handleRenameSubmit(chat.id)}
                              className="flex-1 min-w-0 rounded border border-primary bg-background px-1.5 py-0.5 text-xs focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameSubmit(chat.id)}
                              className="p-0.5 text-primary hover:opacity-80"
                            >
                              <Check size={12} />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <MessageSquare size={13} className="shrink-0 text-muted-foreground" />
                              <span className="text-[12.5px] truncate">
                                {chat.title || 'New Chat'}
                              </span>
                            </div>
                            <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setEditingChatId(chat.id)
                                  setEditingTitle(chat.title || 'New Chat')
                                }}
                                className="p-1 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                                title="Rename"
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => deleteChat(e, chat.id)}
                                className="p-1 text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      </aside>

      {/* Main Chat Column */}
      <div className="relative flex flex-1 flex-col min-w-0 h-full">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-3 h-13 px-4 border-b border-border/70 bg-background/90 backdrop-blur-sm shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((p) => !p)}
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
              title={sidebarOpen ? 'Hide chat history' : 'Show chat history'}
            >
              {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="flex md:hidden h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
              title="Open chat history"
            >
              <PanelLeftOpen size={16} />
            </button>
            {!sidebarOpen && (
              <button
                type="button"
                onClick={handleNewChatClick}
                className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
                title="New chat"
              >
                <SquarePen size={16} />
              </button>
            )}
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md brand-gradient">
                <Sparkles size={12} className="text-white" />
              </div>
              <span className="font-semibold text-sm text-foreground truncate">
                {activeChat?.title && activeChat.title !== 'New Chat'
                  ? activeChat.title
                  : 'PadiCV'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {profileComplete ? (
              <Link
                href="/profile"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/15 transition-colors"
                title="AI reads your saved profile automatically"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                <span>
                  {profileStats
                    ? `${profileStats.skillsCount} skills · ${profileStats.projectsCount} projects`
                    : 'Profile synced'}
                </span>
              </Link>
            ) : (
              <Link
                href="/profile"
                className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-1 text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors"
              >
                Complete profile
              </Link>
            )}
          </div>
        </div>

        {/* Conversation Area */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-4 md:px-6"
        >
          {messages.length === 0 && !isStreaming ? (
            <div className="flex flex-col items-center justify-center min-h-full py-10 max-w-2xl mx-auto text-center gap-7">
              <div className="space-y-3">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl brand-gradient mx-auto shadow-brand">
                  <Sparkles size={26} className="text-white" />
                </div>
                <h1 className="heading-display text-2xl md:text-3xl text-foreground">
                  What role are you targeting today?
                </h1>
                <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
                  Paste or attach a job description — I&apos;ll analyze requirements against your profile, identify skill gaps, and draft a tailored resume.
                </p>
              </div>

              {/* Quick attach Saved JDs */}
              {savedJds.length > 0 && (
                <div className="w-full space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quick-analyze a saved job description
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {savedJds.slice(0, 4).map((jd) => (
                      <button
                        key={jd.id}
                        type="button"
                        onClick={() => {
                          const att: AttachedJd = {
                            id: jd.id,
                            title: jd.title,
                            company: jd.company,
                            rawText: jd.rawText,
                          }
                          setAttachedJd(att)
                          sendMessage(
                            `Read this job description for ${jd.title}${jd.company ? ` at ${jd.company}` : ''} and give me a complete ATS match breakdown, missing skills, and best projects to highlight from my profile.`,
                            'analyze_jd',
                            att
                          )
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 hover:bg-accent transition-all cursor-pointer shadow-xs"
                      >
                        <Briefcase size={12} className="text-primary shrink-0" />
                        <span className="truncate max-w-[180px]">{jd.title}</span>
                        {jd.company && (
                          <span className="text-muted-foreground truncate max-w-[100px]">
                            · {jd.company}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Starter Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => {
                      setMode(card.mode)
                      if (card.title === 'Analyze a Job Description') {
                        setInput('Please analyze this job description and match it with my profile:\n\n')
                        textareaRef.current?.focus()
                      } else {
                        sendMessage(card.prompt, card.mode)
                      }
                    }}
                    className="group text-left rounded-2xl border border-border bg-card p-4 hover:border-primary/35 hover:shadow-sm transition-all cursor-pointer flex items-start gap-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                      <card.icon size={16} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground">{card.title}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                        {card.desc}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-6 space-y-7">
              {messages.map((message, idx) => (
                <div
                  key={message.id}
                  className={cn(
                    'flex gap-3.5',
                    message.role === 'USER' ? 'justify-end' : 'justify-start'
                  )}
                >
                  {message.role !== 'USER' && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full brand-gradient text-white shadow-xs mt-1">
                      <Sparkles size={13} />
                    </div>
                  )}

                  {message.role === 'USER' ? (
                    <div className="max-w-[82%] sm:max-w-[75%] space-y-1.5">
                      {message.jdLabel && (
                        <div className="flex justify-end">
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/20 px-2.5 py-0.5 text-[11px] font-medium text-primary">
                            <Briefcase size={11} />
                            <span className="truncate max-w-[220px]">{message.jdLabel}</span>
                          </span>
                        </div>
                      )}
                      <div className="rounded-3xl rounded-tr-md bg-primary text-primary-foreground px-4 py-2.5 text-[14.5px] leading-relaxed whitespace-pre-wrap shadow-xs">
                        {message.content}
                      </div>
                    </div>
                  ) : (
                    <div className="group flex-1 min-w-0 space-y-2">
                      <MarkdownMessage
                        content={message.content}
                        jdText={attachedJd?.rawText || lastActiveJdText}
                      />
                      <div className="flex items-center gap-1 pt-1 opacity-70 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(message.id, message.content)}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                          title="Copy response"
                        >
                          {copiedMsgId === message.id ? (
                            <>
                              <Check size={12} className="text-emerald-500" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                        {!isStreaming && (
                          <button
                            type="button"
                            onClick={() => handleRegenerate(idx)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                            title="Regenerate response"
                          >
                            <RotateCcw size={12} />
                            <span>Regenerate</span>
                          </button>
                        )}
                        <AudioPlayerControls
                          text={message.content.replace(/```create_resume_proposal:[\s\S]*?```/g, '').slice(0, 2200)}
                          languageCode={voiceLang}
                          compact
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {/* Streaming Assistant Message */}
              {isStreaming && (
                <div className="flex gap-3.5 justify-start">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full brand-gradient text-white shadow-xs mt-1">
                    <Sparkles size={13} className="animate-pulse" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {streamingContent ? (
                      <>
                        <MarkdownMessage
                          content={streamingContent}
                          jdText={attachedJd?.rawText || lastActiveJdText}
                        />
                        <span className="inline-block h-4 w-1.5 ml-1 bg-primary rounded-full animate-pulse align-middle" />
                      </>
                    ) : (
                      <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
                        <Loader2 size={14} className="animate-spin text-primary" />
                        <span>Analyzing your profile &amp; requirements...</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Error Banner */}
              {chatError && !isStreaming && (
                <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-3.5 text-xs text-destructive">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold">Unable to generate response</p>
                    <p className="mt-0.5 opacity-90">{chatError}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const lastUser = [...messages].reverse().find((m) => m.role === 'USER')
                      if (lastUser && activeChatId) {
                        streamReply({
                          targetChatId: activeChatId,
                          history: messages.map((m) => ({
                            role: (m.role.toLowerCase() === 'assistant' ? 'assistant' : 'user') as
                              | 'user'
                              | 'assistant',
                            content: m.content,
                          })),
                          jdPayload: attachedJd,
                          selectedMode: mode,
                        })
                      }
                    }}
                    className="rounded-lg border border-destructive/30 px-2.5 py-1 font-semibold hover:bg-destructive/15 transition-colors cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}

              <div ref={messagesEndRef} className="h-4" />
            </div>
          )}
        </div>

        {/* Floating Scroll to Bottom Button */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={scrollToBottom}
            className={cn(
              'absolute right-1/2 translate-x-1/2 z-20 flex h-8 w-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md hover:bg-accent transition-all cursor-pointer',
              isKeyboardOpen ? 'bottom-32' : 'bottom-44 lg:bottom-36'
            )}
            title="Scroll to bottom"
            aria-label="Scroll to bottom"
          >
            <ArrowDown size={15} />
          </button>
        )}

        {/* ChatGPT-style Floating Composer */}
        <div
          className={cn(
            'shrink-0 px-3 sm:px-4 pt-2 bg-gradient-to-t from-background via-background to-transparent transition-[padding] duration-150',
            isKeyboardOpen ? 'pb-2 pb-safe' : 'pb-[76px] lg:pb-4'
          )}
        >
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Mode Selector Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={cn(
                    'shrink-0 rounded-full px-3 py-1 text-[11px] font-medium border transition-all cursor-pointer',
                    mode === opt.id
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs'
                      : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-accent'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Contextual JD Quick Actions (Sarvam Career Copilot) */}
            {(attachedJd || lastActiveJdText) && !isStreaming && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      'Analyse this job description thoroughly with mandatory skills, preferred skills, responsibilities, and keywords.',
                      'analyze_jd',
                      attachedJd
                    )
                  }
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                >
                  Analyse JD
                </button>
                <Link
                  href={attachedJd?.id ? `/copilot/skill-gap?jdId=${attachedJd.id}` : '/copilot/skill-gap'}
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  Check Skill Match
                </Link>
                <Link
                  href={attachedJd?.id ? `/copilot/skill-gap?jdId=${attachedJd.id}&tab=missing` : '/copilot/skill-gap'}
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  Find Missing Skills
                </Link>
                <Link
                  href={attachedJd?.id ? `/copilot/roadmap?jdId=${attachedJd.id}` : '/copilot/roadmap'}
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  Learning Roadmap
                </Link>
                <Link
                  href={attachedJd?.id ? `/copilot/mock-interview?jdId=${attachedJd.id}` : '/copilot/mock-interview'}
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  Start Mock Interview
                </Link>
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      `Explain this job description simply in ${getLanguageLabel(voiceLang)} (keep technical terms in English).`,
                      'analyze_jd',
                      attachedJd
                    )
                  }
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                >
                  Explain in {getLanguageLabel(voiceLang)}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      'Give me practical interview questions tailored to this JD and my profile.',
                      'interview_prep',
                      attachedJd
                    )
                  }
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                >
                  Practice Questions
                </button>
                <button
                  type="button"
                  onClick={() =>
                    sendMessage(
                      'Generate a concise, tailored cover letter using only my real profile experience and this JD.',
                      'cover_letter',
                      attachedJd
                    )
                  }
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent cursor-pointer"
                >
                  Cover Letter
                </button>
                <Link
                  href="/copilot"
                  className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                >
                  Job Readiness
                </Link>
              </div>
            )}

            {/* Inline Sarvam Voice Recorder (review & edit before sending) */}
            {voiceRecorderOpen && (
              <VoiceRecorder
                languageCode={voiceLang}
                mode="codemix"
                autoStart
                allowEditBeforeSend
                onTranscriptConfirmed={(text, detected) => {
                  setInput((prev) => (prev ? `${prev} ${text}` : text))
                  if (detected && detected !== 'unknown') {
                    setVoiceLang(detected)
                  }
                  setVoiceRecorderOpen(false)
                  textareaRef.current?.focus()
                }}
                onCancel={() => setVoiceRecorderOpen(false)}
              />
            )}

            <div className="relative rounded-3xl border border-border bg-card shadow-lg focus-within:border-primary/45 transition-all">
              {/* Attached JD Chip */}
              {attachedJd && (
                <div className="px-4 pt-3 pb-0.5">
                  <div className="inline-flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/[0.06] px-3 py-1.5 text-xs max-w-full">
                    <Briefcase size={13} className="text-primary shrink-0" />
                    <span className="font-semibold text-foreground truncate max-w-[200px]">
                      {attachedJd.title}
                    </span>
                    {attachedJd.company && (
                      <span className="text-muted-foreground truncate max-w-[120px]">
                        · {attachedJd.company}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground hidden sm:inline">
                      ({attachedJd.rawText.split(/\s+/).length} words)
                    </span>
                    <button
                      type="button"
                      onClick={() => setAttachedJd(null)}
                      className="ml-0.5 rounded p-0.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                      title="Remove attached JD"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
              )}

              <textarea
                ref={textareaRef}
                value={input}
                onChange={handleTextareaChange}
                onKeyDown={handleKeyDown}
                placeholder={activeModeMeta.placeholder}
                rows={1}
                disabled={isStreaming}
                className="w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[14.5px] text-foreground placeholder:text-muted-foreground focus:outline-none disabled:opacity-60 max-h-48 leading-relaxed"
              />

              {/* Bottom Composer Toolbar */}
              <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
                <div className="flex items-center gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".txt,.md,.text,text/plain"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-accent transition-colors cursor-pointer"
                    title="Attach JD file (.txt or .md)"
                  >
                    <Paperclip size={14} />
                    <span className="hidden sm:inline">Upload JD</span>
                  </button>

                  {/* Saved JDs Popover */}
                  <div className="relative" ref={jdPickerRef}>
                    <button
                      type="button"
                      onClick={() => setJdPickerOpen((p) => !p)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs transition-colors cursor-pointer',
                        jdPickerOpen || attachedJd?.id
                          ? 'text-primary bg-primary/10'
                          : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                      )}
                      title="Attach a Saved Job Description"
                    >
                      <BookmarkCheck size={14} />
                      <span className="hidden sm:inline">Saved JDs</span>
                      {savedJds.length > 0 && (
                        <span className="text-[10px] font-semibold opacity-75">
                          ({savedJds.length})
                        </span>
                      )}
                    </button>

                    {jdPickerOpen && (
                      <div className="absolute bottom-full left-0 mb-2 w-72 sm:w-80 rounded-2xl border border-border bg-popover p-2 shadow-2xl z-30">
                        <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-border mb-1">
                          <span className="text-xs font-semibold text-foreground">
                            Attach Saved JD
                          </span>
                          <Link
                            href="/saved-jds"
                            className="text-[11px] font-medium text-primary hover:underline"
                          >
                            Manage
                          </Link>
                        </div>
                        {savedJds.length === 0 ? (
                          <div className="p-4 text-center text-xs text-muted-foreground space-y-2">
                            <p>No saved job descriptions yet.</p>
                            <Link
                              href="/saved-jds"
                              className="inline-block text-primary font-medium hover:underline"
                            >
                              Save your first JD →
                            </Link>
                          </div>
                        ) : (
                          <div className="max-h-56 overflow-y-auto space-y-0.5">
                            {savedJds.map((jd) => (
                              <button
                                key={jd.id}
                                type="button"
                                onClick={() => {
                                  setAttachedJd({
                                    id: jd.id,
                                    title: jd.title,
                                    company: jd.company,
                                    rawText: jd.rawText,
                                  })
                                  setLastActiveJdText(jd.rawText)
                                  setJdPickerOpen(false)
                                  toast.success(`Attached "${jd.title}"`)
                                  textareaRef.current?.focus()
                                }}
                                className="w-full flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left hover:bg-accent transition-colors cursor-pointer"
                              >
                                <Briefcase size={14} className="text-primary shrink-0 mt-0.5" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium text-foreground truncate">
                                    {jd.title}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground truncate">
                                    {jd.company ? `${jd.company} · ` : ''}
                                    {jd.rawText.slice(0, 50)}...
                                  </p>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Language Selector (Sarvam AI) */}
                  <LanguageSelector
                    value={voiceLang}
                    onChange={setVoiceLang}
                    compact
                    className="hidden sm:inline-flex ml-1"
                    ariaLabel="Voice & explanation language"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVoiceRecorderOpen((p) => !p)}
                    disabled={isStreaming}
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer disabled:opacity-50',
                      voiceRecorderOpen
                        ? 'border-orange-500 bg-orange-500/15 text-orange-500'
                        : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-accent'
                    )}
                    title="Voice input (Sarvam Saaras)"
                    aria-label="Voice input"
                  >
                    <Mic size={15} />
                  </button>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-foreground text-background hover:opacity-90 transition-all cursor-pointer"
                    title="Stop generating"
                    aria-label="Stop generating"
                  >
                    <Square size={12} className="fill-current" />
                  </button>
                ) : (
                  <button
                    id="chat-send-button"
                    type="button"
                    onClick={() => sendMessage()}
                    disabled={!input.trim() && !attachedJd}
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all',
                      input.trim() || attachedJd
                        ? 'bg-primary text-primary-foreground shadow-brand-sm hover:bg-primary/90 active:scale-95 cursor-pointer'
                        : 'bg-muted text-muted-foreground cursor-not-allowed'
                    )}
                    aria-label="Send message"
                  >
                    <ArrowUp size={16} />
                  </button>
                )}
                </div>
              </div>
            </div>

            <p className="text-center text-[11px] text-muted-foreground">
              PadiCV reads your saved profile &amp; attached JD · Verify details before exporting
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
