# AI Mentor — Technical Interview Preparation Studio

**Live Application:** [https://ai-mentor-interview.ai.studio](https://ai-mentor-interview.ai.studio)

[![Live Demo](https://img.shields.io/badge/Live%20App-ai--mentor--interview.ai.studio-1d4ed8?style=for-the-badge)](https://ai-mentor-interview.ai.studio)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-149eca?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06b6d4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-Server-0f172a?style=for-the-badge&logo=express&logoColor=white)](https://expressjs.com/)

AI Mentor is a full-stack, multi-LLM technical interview preparation platform designed to get software engineers **interview-ready fast**, calibrated specifically for **Indian technical hiring patterns** (product startups, MNCs, GCCs, and Tier-1 service firms across L1/L2 screening, machine coding, and system design rounds).

---

## Key Features

- **Experience-Calibrated Study Planner (India Pattern):** Generates day-by-day interview question banks tailored to candidate experience bands (Fresher/0–1 yrs through Staff/10+ yrs), focusing on high-frequency L1/L2 questions, follow-up cross-questions, and common edge-case traps rather than generic textbook theory.
- **Profile Creation Agent:** Builds a personalized learner baseline (experience level, primary stack, target role, weekly cadence, and mentor readiness assessment) that automatically tunes every generated sprint and mock interview.
- **Topic & Q&A Workspace:** Interactive day-by-day workspace with on-demand model answers, syntax-highlighted runnable code examples, follow-up cross-questions, live coding prompts, completion checkboxes, and persistent per-question study notes.
- **Progress Calendar & `.ics` Export:** Monthly study schedule view with daily completion tracking, status indicators, and one-click `.ics` calendar export for Google Calendar, Apple Calendar, or Outlook.
- **Mock Technical Interviewer Agent:** Simulates a realistic Indian L1/L2 technical panel, evaluates responses in real time with per-question scores and ideal answer summaries, and compiles an end-of-round Readiness Report (score out of 10, strengths, knowledge gaps, next steps, and full Q&A transcript).
- **Login-Free Multi-User Workspaces:** Supports multiple isolated user profiles without requiring sign-up or passwords. Each workspace persists on the server via scoped workspace IDs (`X-Workspace-Id`) with automatic `localStorage` mirroring, shareable **Sync Codes** for switching devices, and full **JSON Backup Export/Import**.
- **Multi-LLM Provider Switching:** Server-side abstraction supporting Gemini, OpenAI, and Anthropic models configurable via environment secrets.
- **Light & Dark Theme Support:** Global light/dark mode toggle with no-flash pre-paint theme initialization, system preference detection, and dark-adapted color-coded navigation and section headers.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, `react-markdown`, `remark-gfm`, `prism-react-renderer` |
| **Backend** | Node.js, Express (`server.ts`), `tsx`, Workspace-isolated JSON persistence (`server/storage.ts`) |
| **AI Integration** | `@google/genai` (Gemini), optional OpenAI & Anthropic REST integration (`server/llm.ts`) |
| **Scheduling** | Custom RFC 5545 `.ics` generator (`server/ics.ts`) |

---

## Project Structure

```text
├── index.html                  # App entry HTML with Roboto font & pre-paint theme script
├── server.ts                   # Express API server & Vite middleware / static serving
├── server/
│   ├── agents.ts               # Profile, Study Planner, Answer Generator & Interviewer agents
│   ├── ics.ts                  # .ics calendar export builder
│   ├── llm.ts                  # Multi-LLM provider router (Gemini / OpenAI / Anthropic)
│   └── storage.ts              # Per-workspace JSON data persistence & backup helpers
├── src/
│   ├── App.tsx                 # Shell layout, sidebar navigation, theme & LLM selectors
│   ├── index.css               # Tailwind CSS v4 config, dark variant & prose styles
│   ├── lib/
│   │   ├── api.ts              # Typed API client with workspace headers & local mirroring
│   │   └── workspace.ts        # Login-free multi-profile workspace manager & sync codes
│   ├── types/
│   │   └── mentor.ts           # Shared TypeScript interfaces
│   └── components/
│       ├── DashboardView.tsx
│       ├── ProfileAgentView.tsx
│       ├── PlannerView.tsx
│       ├── TopicWorkspaceView.tsx
│       ├── CalendarView.tsx
│       ├── InterviewerView.tsx
│       ├── WorkspaceSwitcherModal.tsx
│       └── MarkdownRenderer.tsx
├── .env.example                # Environment variable template
└── package.json
```

---

## Getting Started

### Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`
- A valid **Gemini API key** (and optionally OpenAI / Anthropic keys for multi-provider switching)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and populate your server-side API keys:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Server-side API key for Gemini models |
| `OPENAI_API_KEY` | No | Optional server-side API key for OpenAI models |
| `ANTHROPIC_API_KEY` | No | Optional server-side API key for Anthropic Claude models |
| `APP_URL` | No | Publicly hosted application URL |

> **Security Note:** All LLM API keys are consumed strictly on the Express backend (`/api/*`) and are never exposed to the browser bundle.

### 3. Run in Development

Starts the Express backend with Vite middleware on port `3000`:

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### 4. Build & Run for Production

```bash
npm run build
npm run start
```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Runs Express + Vite dev server on port `3000` (`tsx server.ts`) |
| `npm run build` | Builds the production frontend bundle into `dist/` (`vite build`) |
| `npm run start` | Serves the API and built static assets (`node server.ts`) |
| `npm run lint` | Runs TypeScript static type-checking (`tsc --noEmit`) |

---

## API Overview

All workspace-scoped endpoints accept an `X-Workspace-Id` header so individual users maintain isolated profiles, study plans, notes, and mock interview transcripts without login:

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/providers` | `GET` | Lists available LLM providers and models based on configured keys |
| `/api/profile` | `GET`, `POST` | Retrieves or generates/updates the candidate profile & assessment |
| `/api/plans` | `GET`, `POST` | Lists all study plans or generates a new India-pattern interview sprint |
| `/api/plans/:planId` | `GET`, `DELETE` | Fetches or deletes a specific study plan |
| `/api/plans/:planId/topics/:topicId/lesson` | `POST` | Generates on-demand model answer & code walkthrough for a question |
| `/api/plans/:planId/topics/:topicId` | `PATCH` | Updates completion status and personal study notes |
| `/api/plans/:planId/calendar.ics` | `GET` | Downloads an `.ics` schedule file for the study plan |
| `/api/plans/:planId/interview/start` | `POST` | Starts a mock technical interview session |
| `/api/plans/:planId/interview/evaluate` | `POST` | Evaluates an individual candidate response with score & feedback |
| `/api/plans/:planId/interview/finish` | `POST` | Compiles and persists the final readiness report |
| `/api/workspace/backup` | `GET`, `POST` | Exports or restores full workspace data as JSON |

---

## Contributing

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Run `npm run lint` and `npm run build` to verify type safety and production bundling.
3. Submit a pull request describing the motivation and changes.

## License

This project is provided for educational and interview preparation purposes.
