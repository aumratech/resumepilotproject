import { CODING_LANGUAGES, type CodingLanguageId } from './types'

export interface TestCase {
  input: string
  expectedOutput: string
}

export interface ExecutionResult {
  status: 'passed' | 'partial' | 'failed' | 'compile_error' | 'runtime_error' | 'sandbox_unavailable'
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
    timeMs?: number | null
    memoryKb?: number | null
    expected?: string
  }>
}

export function isJudge0Configured(): boolean {
  return Boolean(process.env.JUDGE0_API_URL?.trim())
}

/**
 * Executes candidate code strictly inside an isolated Judge0 sandbox.
 * NEVER executes untrusted user code on the PadiCV application server.
 */
export async function executeInIsolatedSandbox(params: {
  language: CodingLanguageId
  code: string
  testCases: Array<TestCase & { isHidden?: boolean }>
}): Promise<ExecutionResult> {
  const baseUrl = process.env.JUDGE0_API_URL?.trim().replace(/\/+$/, '')
  if (!baseUrl) {
    return {
      status: 'sandbox_unavailable',
      passedCount: 0,
      totalCount: params.testCases.length,
      executionTimeMs: null,
      memoryKb: null,
      message:
        'Isolated code execution sandbox is not configured. Set JUDGE0_API_URL (and optional JUDGE0_API_KEY / JUDGE0_API_HOST) in server environment variables. Untrusted code is never executed directly on the app server.',
      caseResults: [],
    }
  }

  const langMeta = CODING_LANGUAGES.find((l) => l.id === params.language)
  if (!langMeta) {
    return {
      status: 'runtime_error',
      passedCount: 0,
      totalCount: params.testCases.length,
      executionTimeMs: null,
      memoryKb: null,
      message: `Unsupported language: ${params.language}`,
      caseResults: [],
    }
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (process.env.JUDGE0_API_KEY?.trim()) {
    if (process.env.JUDGE0_API_HOST?.trim()) {
      headers['X-RapidAPI-Key'] = process.env.JUDGE0_API_KEY.trim()
      headers['X-RapidAPI-Host'] = process.env.JUDGE0_API_HOST.trim()
    } else {
      headers['X-Auth-Token'] = process.env.JUDGE0_API_KEY.trim()
    }
  }

  const cases = params.testCases.length > 0 ? params.testCases : [{ input: '', expectedOutput: '' }]
  const caseResults: ExecutionResult['caseResults'] = []
  let maxTime = 0
  let maxMem = 0
  let compileErr: string | null = null
  let runtimeErr: string | null = null

  for (let i = 0; i < cases.length; i++) {
    const tc = cases[i]
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 12000)
    try {
      const res = await fetch(`${baseUrl}/submissions?base64_encoded=false&wait=true`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          language_id: langMeta.judge0Id,
          source_code: params.code,
          stdin: tc.input,
          expected_output: tc.expectedOutput || undefined,
          cpu_time_limit: 2,
          wall_time_limit: 5,
          memory_limit: 128000, // 128 MB
          max_processes_and_or_threads: 32,
          enable_network: false,
        }),
        signal: controller.signal,
      })

      if (!res.ok) {
        runtimeErr = `Sandbox returned HTTP ${res.status}`
        caseResults.push({
          index: i + 1,
          passed: false,
          isHidden: Boolean(tc.isHidden),
          stderr: runtimeErr,
        })
        continue
      }

      const data = (await res.json()) as {
        status?: { id?: number; description?: string }
        stdout?: string | null
        stderr?: string | null
        compile_output?: string | null
        time?: string | null
        memory?: number | null
      }

      const timeMs = data.time ? Number(data.time) * 1000 : null
      const memoryKb = typeof data.memory === 'number' ? data.memory : null
      if (timeMs && timeMs > maxTime) maxTime = timeMs
      if (memoryKb && memoryKb > maxMem) maxMem = memoryKb

      if (data.status?.id === 6) {
        compileErr = data.compile_output || data.status.description || 'Compilation error'
        caseResults.push({
          index: i + 1,
          passed: false,
          isHidden: Boolean(tc.isHidden),
          stderr: tc.isHidden ? 'Compilation error' : compileErr,
          timeMs,
          memoryKb,
        })
        break
      }

      const actual = (data.stdout ?? '').trim()
      const expected = tc.expectedOutput.trim()
      const passed = expected
        ? data.status?.id === 3 || actual === expected
        : data.status?.id === 3

      if (data.stderr) runtimeErr = data.stderr

      caseResults.push({
        index: i + 1,
        passed,
        isHidden: Boolean(tc.isHidden),
        stdout: tc.isHidden ? undefined : actual.slice(0, 600),
        stderr: tc.isHidden ? undefined : (data.stderr ?? '').slice(0, 600) || undefined,
        expected: tc.isHidden ? undefined : expected.slice(0, 600),
        timeMs,
        memoryKb,
      })
    } catch {
      runtimeErr = 'Sandbox execution timed out or could not be reached.'
      caseResults.push({
        index: i + 1,
        passed: false,
        isHidden: Boolean(tc.isHidden),
        stderr: runtimeErr,
      })
    } finally {
      clearTimeout(timer)
    }
  }

  const passedCount = caseResults.filter((c) => c.passed).length
  const totalCount = cases.length
  const status: ExecutionResult['status'] = compileErr
    ? 'compile_error'
    : passedCount === totalCount
    ? 'passed'
    : runtimeErr && passedCount === 0
    ? 'runtime_error'
    : passedCount > 0
    ? 'partial'
    : 'failed'

  return {
    status,
    passedCount,
    totalCount,
    executionTimeMs: maxTime || null,
    memoryKb: maxMem || null,
    message: compileErr
      ? compileErr.slice(0, 500)
      : status === 'passed'
      ? `All ${totalCount} test case(s) passed.`
      : `${passedCount}/${totalCount} test case(s) passed.`,
    caseResults,
  }
}
