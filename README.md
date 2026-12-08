# CareerPilot AI

End-to-end multi-agent internship and job application automation platform powered by Google Gemini (`@google/genai`), Gmail API, Google Calendar API, React, TypeScript, Tailwind CSS, and Express.

## Features

- **6-Agent Crew Orchestration**: Resume Analyzer, Company Discovery (Google Search Grounded), Skill Matching & Tech Stack Evaluator, Application Automation (with mandatory user approval), Email Response & Interview Scheduler, and Multilingual (English + Tamil) Career Assistant.
- **Voice & Text Commands**: Web Speech API voice recognition (`en-IN` and `ta-IN`) and Text-to-Speech responses.
- **Google Workspace Integration**: Sign in with Google to scan Gmail replies, send approved job applications, check Calendar availability (`freeBusy`), and book interview events automatically or with confirmation.
- **11-View SaaS Dashboard**: Overview, Resume Analyzer, Recommended Companies, Job Opportunities, Application Tracker, Email Responses, Interview Scheduler, Calendar, AI Career Assistant, Notifications, and Settings.

## Running Locally

1. Configure `.env` with `GEMINI_API_KEY`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start development server (Express API + Vite on port 3000):
   ```bash
   npm run dev
   ```
4. Run type-check, tests, and production build:
   ```bash
   npm run lint
   npx tsx --test tests/careerAgent.test.ts
   npm run build
   ```
