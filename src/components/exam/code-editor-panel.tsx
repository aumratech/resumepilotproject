'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import { Play, Send, RotateCcw, Loader2, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react'
import { CODING_LANGUAGES, type CodingLanguageId } from '@/lib/assessment/types'
import { cn } from '@/lib/utils'

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), {
  ssr: false,
  loading: () => (
    <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-muted/40 text-xs text-muted-foreground">
      Loading Monaco Code Editor...
    </div>
  ),
})

interface CodeEditorPanelProps {
  attemptId: string
  questionId: string
  initialCode?: string | null
  initialLanguage?: string | null
  starterCodeMap?: Record<string, string> | null
  sampleTestCases: Array<{ input: string; expectedOutput: string; explanation?: string }>
  judge0Configured: boolean
  problemContent?: React.ReactNode
  onCodeChange: (code: string, language: CodingLanguageId) => void
}

interface RunOutput {
  status: string
  passedCount: number
  totalCount: number
  executionTimeMs: number | null
  memoryKb: number | null
  message: string
  caseResults: Array<{
    index: number
    passed: boolean
    isHidden: boolean
    stdout?: string
    stderr?: string
    expected?: string
  }>
}

export function CodeEditorPanel({
  attemptId,
  questionId,
  initialCode,
  initialLanguage,
  starterCodeMap,
  sampleTestCases,
  judge0Configured,
  problemContent,
  onCodeChange,
}: CodeEditorPanelProps) {
  const defaultLang = (CODING_LANGUAGES.find((l) => l.id === initialLanguage)?.id ??
    'python') as CodingLanguageId
  const [language, setLanguage] = useState<CodingLanguageId>(defaultLang)
  const [code, setCode] = useState<string>(() => {
    if (initialCode) return initialCode
    return (
      starterCodeMap?.[defaultLang] ??
      CODING_LANGUAGES.find((l) => l.id === defaultLang)?.starter ??
      ''
    )
  })
  const [customInput, setCustomInput] = useState('')
  const [useCustomInput, setUseCustomInput] = useState(false)
  const [running, setRunning] = useState(false)
  const [output, setOutput] = useState<RunOutput | null>(null)
  const [mobileTab, setMobileTab] = useState<'problem' | 'code' | 'output'>('code')

  const handleLanguageChange = (nextLang: CodingLanguageId) => {
    setLanguage(nextLang)
    const nextStarter =
      starterCodeMap?.[nextLang] ??
      CODING_LANGUAGES.find((l) => l.id === nextLang)?.starter ??
      ''
    setCode(nextStarter)
    onCodeChange(nextStarter, nextLang)
  }

  const handleReset = () => {
    const starter =
      starterCodeMap?.[language] ??
      CODING_LANGUAGES.find((l) => l.id === language)?.starter ??
      ''
    setCode(starter)
    onCodeChange(starter, language)
  }

  const execute = async (isFinal: boolean) => {
    setRunning(true)
    setOutput(null)
    setMobileTab('output')
    try {
      const res = await fetch(`/api/assessments/${attemptId}/code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          questionId,
          language,
          code,
          isFinal,
          ...(useCustomInput && !isFinal ? { customInput } : {}),
        }),
      })
      const data = await res.json()
      setOutput(data)
    } catch {
      setOutput({
        status: 'runtime_error',
        passedCount: 0,
        totalCount: 0,
        executionTimeMs: null,
        memoryKb: null,
        message: 'Failed to reach isolated code execution endpoint.',
        caseResults: [],
      })
    } finally {
      setRunning(false)
    }
  }

  const monacoLang =
    CODING_LANGUAGES.find((l) => l.id === language)?.monacoId ?? 'python'

  return (
    <div className="space-y-3 min-w-0">
      {/* Mobile/Tablet Segmented Tabs (Code stays mounted so edits are never lost) */}
      <div
        role="tablist"
        aria-label="Coding workspace views"
        className="flex lg:hidden items-center gap-1 rounded-xl border border-border bg-muted/50 p-1"
      >
        {problemContent && (
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'problem'}
            onClick={() => setMobileTab('problem')}
            className={cn(
              'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer',
              mobileTab === 'problem'
                ? 'bg-card text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            Problem
          </button>
        )}
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'code'}
          onClick={() => setMobileTab('code')}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer',
            mobileTab === 'code'
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Code
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'output'}
          onClick={() => setMobileTab('output')}
          className={cn(
            'flex-1 rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer',
            mobileTab === 'output'
              ? 'bg-card text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          Output{output ? ' •' : ''}
        </button>
      </div>

      {problemContent && (
        <div className={cn('rounded-xl border border-border bg-card p-4 lg:hidden', mobileTab === 'problem' ? 'block' : 'hidden')}>
          {problemContent}
        </div>
      )}

      {!judge0Configured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>
            Isolated code execution sandbox (<code>JUDGE0_API_URL</code>) is not configured yet.
            Your code is auto-saved securely for grading, and untrusted code is never executed on
            the app server.
          </span>
        </div>
      )}

      <div className={cn('space-y-3 lg:block', mobileTab === 'code' ? 'block' : 'hidden')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as CodingLanguageId)}
            aria-label="Coding language"
            className="rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground"
          >
            {CODING_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => execute(false)}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent cursor-pointer disabled:opacity-50"
          >
            {running ? <Loader2 size={12} className="animate-spin" /> : <Play size={12} />}
            <span>Run Code</span>
          </button>
          <button
            type="button"
            onClick={() => execute(true)}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <Send size={12} />
            <span>Submit Code</span>
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border">
        <MonacoEditor
          height="320px"
          language={monacoLang}
          theme="vs-dark"
          value={code}
          onChange={(val) => {
            const next = val ?? ''
            setCode(next)
            onCodeChange(next, language)
          }}
          options={{
            fontSize: 13,
            minimap: { enabled: false },
            automaticLayout: true,
            scrollBeyondLastLine: false,
            tabSize: 4,
          }}
        />
      </div>
      </div>

      {/* Custom Input / Sample Test Cases */}
      <div className={cn('grid grid-cols-1 md:grid-cols-2 gap-3 text-xs lg:grid', mobileTab === 'output' ? 'grid' : 'hidden')}>
        <div className="rounded-xl border border-border bg-card p-3 space-y-2">
          <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={useCustomInput}
              onChange={(e) => setUseCustomInput(e.target.checked)}
              className="accent-primary"
            />
            Custom Input
          </label>
          {useCustomInput ? (
            <textarea
              rows={2}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="Enter stdin for Run Code..."
              className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
          ) : (
            <div className="space-y-1.5">
              {sampleTestCases.length === 0 ? (
                <p className="text-muted-foreground">No sample test cases shown.</p>
              ) : (
                sampleTestCases.map((tc, i) => (
                  <div key={i} className="rounded-lg bg-muted/40 p-2 font-mono text-[11px] space-y-0.5">
                    <p>
                      <span className="text-muted-foreground">In:</span> {tc.input}
                    </p>
                    <p>
                      <span className="text-muted-foreground">Out:</span> {tc.expectedOutput}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Execution Output */}
        <div className="rounded-xl border border-border bg-card p-3 space-y-2">
          <p className="font-semibold text-foreground">Execution Output</p>
          {!output ? (
            <p className="text-muted-foreground">Run or submit your code to see results.</p>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={cn(
                    'inline-flex items-center gap-1 font-semibold',
                    output.status === 'passed'
                      ? 'text-emerald-500'
                      : output.status === 'sandbox_unavailable'
                      ? 'text-amber-500'
                      : 'text-red-500'
                  )}
                >
                  {output.status === 'passed' ? (
                    <CheckCircle2 size={13} />
                  ) : output.status === 'sandbox_unavailable' ? (
                    <AlertTriangle size={13} />
                  ) : (
                    <XCircle size={13} />
                  )}
                  {output.status.replace('_', ' ').toUpperCase()}
                </span>
                {output.executionTimeMs !== null && (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {Math.round(output.executionTimeMs)} ms
                    {output.memoryKb ? ` · ${Math.round(output.memoryKb / 1024)} MB` : ''}
                  </span>
                )}
              </div>
              <p className="text-muted-foreground whitespace-pre-wrap">{output.message}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
