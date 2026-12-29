export const ASSESSMENT_CATEGORIES = [
  'Quantitative Aptitude',
  'Logical Reasoning',
  'Verbal Ability',
  'Technical MCQs',
  'Programming MCQs',
  'Coding Assessment',
  'SQL Assessment',
  'Data Analytics Assessment',
  'Machine Learning Assessment',
  'Communication Assessment',
  'Resume-Based Assessment',
  'Job Description-Based Assessment',
  'Company-Specific Practice',
  'Custom AI Assessment',
] as const

export type QuestionFormat =
  | 'single_choice'
  | 'multiple_choice'
  | 'numerical'
  | 'fill_blank'
  | 'descriptive'
  | 'coding'
  | 'sql'
  | 'case_study'

export const CODING_LANGUAGES = [
  { id: 'python', label: 'Python 3', judge0Id: 71, monacoId: 'python', starter: 'def solve():\n    # Write your solution here\n    pass\n\nif __name__ == "__main__":\n    solve()\n' },
  { id: 'javascript', label: 'JavaScript', judge0Id: 63, monacoId: 'javascript', starter: 'const fs = require("fs");\nconst input = fs.readFileSync(0, "utf8").trim();\n// Write your solution here\nconsole.log(input);\n' },
  { id: 'typescript', label: 'TypeScript', judge0Id: 74, monacoId: 'typescript', starter: 'import * as fs from "fs";\nconst input: string = fs.readFileSync(0, "utf8").trim();\n// Write your solution here\nconsole.log(input);\n' },
  { id: 'java', label: 'Java', judge0Id: 62, monacoId: 'java', starter: 'import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // Write your solution here\n    }\n}\n' },
  { id: 'c', label: 'C', judge0Id: 50, monacoId: 'c', starter: '#include <stdio.h>\n\nint main() {\n    // Write your solution here\n    return 0;\n}\n' },
  { id: 'cpp', label: 'C++', judge0Id: 54, monacoId: 'cpp', starter: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // Write your solution here\n    return 0;\n}\n' },
  { id: 'sql', label: 'SQL', judge0Id: 82, monacoId: 'sql', starter: '-- Write your SQL query below\nSELECT 1;\n' },
] as const

export type CodingLanguageId = (typeof CODING_LANGUAGES)[number]['id']

export const INTERVIEW_STAGES = [
  'Introduction',
  'Self-introduction',
  'Resume discussion',
  'Project discussion',
  'Technical questions',
  'Scenario-based questions',
  'Behavioural questions',
  'HR questions',
  'Closing discussion',
] as const

export const PROCTORING_DISCLOSURE = {
  version: '1.0',
  retentionDays: 30,
  monitored: [
    'Fullscreen exit events',
    'Tab switching and document visibility changes',
    'Window focus loss',
    'Camera, microphone, and screen-sharing connection status',
    'Duplicate active session detection',
    'Clipboard copy/paste attempts inside the assessment window',
    'Network interruptions and page refreshes',
  ],
  notCollected: [
    'Raw camera video or audio recordings are NOT stored by default.',
    'Screen-sharing video is NOT recorded or uploaded.',
    'No facial recognition, emotion, gaze, accent, or cheating probability scores are generated.',
  ],
  policy: [
    '1st confirmed violation: On-screen warning logged for review.',
    '2nd confirmed violation: Final warning and temporary assessment lock.',
    '3rd confirmed violation: Automatic final submission of saved answers.',
    'Permission dialogs, network failures, and single actions firing multiple events are de-duplicated and not counted unfairly.',
  ],
}

export interface SafeQuestion {
  id: string
  sectionId: string | null
  sectionTitle: string
  orderIndex: number
  format: QuestionFormat
  prompt: string
  difficulty: string
  marks: number
  options: string[]
  starterCode: Record<string, string> | null
  sampleTestCases: Array<{ input: string; expectedOutput: string; explanation?: string }>
  topic: string
}

export interface SavedAnswerState {
  questionId: string
  response: unknown
  code: string | null
  codeLanguage: string | null
  markedForReview: boolean
  visited: boolean
  timeSpentSeconds: number
}
