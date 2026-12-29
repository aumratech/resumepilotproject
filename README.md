# PadiCV — Multilingual AI Resume & Career Copilot

**PadiCV by Aumra Corp** extends the existing conversational AI Resume Builder with **AI Career Copilot**, a multilingual career preparation and skill-learning ecosystem powered by **Sarvam AI** (built for the Sarvam Year-End Hackathon — *"Learn a New Skill"* track).

All existing PadiCV features (authentication, profile builder, OpenAI resume generation, templates, PDF export, saved JDs, pricing/billing, and admin panel) are fully preserved and continue working even if Sarvam AI is unavailable.

---

## Features Added — AI Career Copilot (`/copilot`)

- **Career Dashboard (`/copilot`)** — 10 live metrics strictly from database records (Resume Match, Job Readiness, Skills Matched, Skills to Learn, Learning Progress, Interviews Done, Avg Interview Score, Assessments, Learning Streak, Practice Time), Recharts visualizations (Radar, Breakdown Bar, Interview Trend, Roadmap Donut, 28-Day Activity Heatmap), and *"Recommended for You Today"*.
- **Enhanced Existing AI Chat (`/chat`)** — Preserves existing resume tailoring flow and adds a Sarvam **Saaras** microphone button (live waveform, timer, stop/cancel, editable transcript before sending), language selector (11 Indian languages + English), **Bulbul** listen/replay/stop playback on assistant messages, and contextual JD quick actions.
- **JD Intelligence (`/copilot/jd-intelligence`)** — Accepts pasted text, Saved JDs, PDF/TXT uploads (via optional Sarvam Document AI with plain-text fallback), and **Dictate** voice input. Extracts only facts explicitly present in the JD, adds *"Explain Like a Beginner"* in the user's preferred language, and breaks down required skills.
- **Skill Gap & Match Analysis (`/copilot/skill-gap`)** — Transparent weighted compatibility score (Skills 35%, Experience 20%, Projects 20%, Education 10%, Keywords 15%, automatically redistributed when data is unavailable), circular & bar visualizations, matched/partial/missing badges, profile evidence, user confirm/override controls, and 5 tabs.
- **AI Learning Roadmap (`/copilot/roadmap`)** — Generates 3/7/15/30/60-day study plans in the user's preferred language with Timeline & Calendar views, daily objectives, explanations + audio playback, practice questions, coding exercises, mini assignments, quick quizzes, completion tracking, and streak logging.
- **AI Multilingual Mock Interview (`/copilot/mock-interview`)** — 9 interview types, 4 difficulty levels (incl. Adaptive), voice/text mode, Bulbul spoken questions, Saaras transcription with editing, Pause/Resume/Repeat/Translate/Skip/End controls, session memory for follow-ups, and optional Sarvam **Prism** signal integration. Evaluates technical knowledge separately from English communication.
- **Native Language → Professional English Coach (`/copilot/coach`)** — Accepts Telugu/Hindi/Tamil/code-mixed speech or text and returns: Original Transcription, English Translation, Grammatically Corrected English, Professional Interview Answer (preserving exact meaning — no invented achievements), Technical Vocabulary, Missing Details, Follow-up Question, Bulbul audio playback, and Attempt 1 vs Attempt 2 comparison.
- **AI Voice Career Assistant (`/copilot/voice-assistant`)** — Dedicated multilingual voice assistant grounded in your saved profile, resumes, selected JD, and learning progress, with text + audio replies and stop/interrupt controls.
- **AI Skill Assessment (`/copilot/assessments`)** — Dynamic MCQ, short-answer, scenario, SQL, and coding-concept tests. MCQs are graded deterministically; open-ended answers use rubric evaluation (untrusted code is never executed).
- **Interview Reports (`/copilot/interview-reports`)** — Recharts score history & question-wise breakdowns, deletion controls, and downloadable PDF reports (`jspdf`).
- **Career Progress & Project Recommendations (`/copilot/progress`)** — Tracks streaks, practice time, and generates buildable portfolio project blueprints (no fabricated URLs). Projects are added to your PadiCV profile only after explicit user confirmation.

---

## Sarvam AI APIs Used (Server-Side Only)

Centralized under [`src/lib/sarvam/`](src/lib/sarvam/):

| Product | Endpoint | Model | Role |
|---|---|---|---|
| **Sarvam 105B** | `POST /v2/chat/completions` (fallback `/v1/chat/completions`) | `sarvam-105b` / `sarvam-105b-conversations` | JD analysis, roadmaps, mock interviews, English coach, assessments, voice assistant |
| **Saaras STT** | `POST /speech-to-text` | `saaras:v4` (fallback `saaras:v3`) | Multilingual & code-mixed voice transcription |
| **Bulbul TTS** | `POST /text-to-speech` | `bulbul:v3` | Spoken questions, feedback, audio learning |
| **Mayura Translate** | `POST /translate` | `mayura:v1` | Regional language translation |
| **Sarvam Dictate** | `POST /v2/dictate` | Dictate v2 (graceful fallback to Saaras) | Voice-based content entry |
| **Sarvam Prism** | `POST /v2/systemone` | `sarvam-prism` (optional fallback) | Structured interview answer signals |
| **Sarvam Document AI** | `POST /doc-ai/v1/job/parse` | Doc AI v1 (optional fallback) | PDF/image JD extraction |

All API calls are authenticated, rate-limited per user, validated with Zod, protected with timeouts + exponential backoff, and fence untrusted JD/document text against prompt injection. Raw voice recordings are never stored.

---

## Environment Variables

Keep all secrets on the server (`.env` / `.env.local` are gitignored):

```env
# Existing PadiCV variables
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...
DATABASE_URL=...
AUTH_SECRET=...
OPENAI_API_KEY=...

# New Sarvam AI variable (server-side only)
SARVAM_API_KEY=...
```

---

## Database Migration

Apply the backward-compatible additive migration (does not modify or drop any existing tables):

```bash
npx prisma db execute --file supabase/migrations/20261229_career_copilot.sql --schema prisma/schema.prisma
```

It creates 15 new tables with foreign keys, composite indexes, and Supabase Row Level Security (`language_preferences`, `career_analyses`, `skill_gap_reports`, `learning_roadmaps`, `learning_tasks`, `skill_assessments`, `assessment_attempts`, `mock_interviews`, `interview_questions`, `interview_answers`, `interview_reports`, `coach_attempts`, `learning_progress`, `career_recommendations`, `sarvam_usage_logs`).

---

## Local Development & Testing

```bash
npm install
npm run dev        # Main app (0.0.0.0:3000)
npm run dev:admin  # Admin panel (0.0.0.0:3001)
```

Run checks:

```bash
npx tsc --noEmit
npx eslint src/lib/sarvam src/components/copilot src/app/api/sarvam src/server/actions/copilot-phase*.actions.ts
npx tsx --test src/lib/sarvam/__tests__/scoring.test.ts
```

Optional Python smoke test:

```bash
pip install sarvamai
python sarvam_test.py
```

---

## Deployment

Deploy on Vercel (or any Next.js host) with `SARVAM_API_KEY` set in server environment variables. For Chrome WebAPK / PWA installation and microphone access on mobile devices, always serve over **HTTPS** (or `localhost` during development).

---

## Hackathon Demo Workflow

1. Open **AI Chat (`/chat`)**, attach a Saved JD, tap the mic to ask a question in Telugu/Hindi-English, review the transcript, send, and play the reply via **Listen**.
2. Click **Analyse JD** or open **JD Intelligence (`/copilot/jd-intelligence`)**, switch language to Telugu/Hindi, click **Explain Like a Beginner**, and listen to the explanation.
3. Open **Skill Gap Analysis (`/copilot/skill-gap`)** to inspect the transparent weighted score and evidence-backed matched/missing skills.
4. Click **Add to Roadmap** → generate a **7-day Intensive** plan in your language and toggle a task complete.
5. Open **Communication Coach (`/copilot/coach`)**, speak a code-mixed answer (e.g. *"Nenu Python use chesi data cleaning chesanu, taruvatha Power BI lo dashboard create chesanu"*), compare **Attempt 1 vs Attempt 2**, and play the polished English answer.
6. Run a short **AI Mock Interview (`/copilot/mock-interview`)** and download the **PDF report** from **Interview Reports (`/copilot/interview-reports`)**.
7. Finish on **Career Dashboard (`/copilot`)** showing live real metrics, heatmap, and radar chart.
