# CareerPilot AI — System Architecture

## Multi-Agent Pipeline

1. **Agent 1: Resume Analyzer Agent** (`server/agents/crewEngine.ts`)
   - Accepts PDF (Gemini multimodal extraction), DOCX (`mammoth`), and TXT resumes (`server/services/resumeParser.ts`).
   - Extracts candidate profile, education, projects, experience, certifications, categorized skills, missing skills, and readiness score.
   - Persists to `resumes`, `candidateProfiles`, and `extractedSkills`.

2. **Agent 2: Company Discovery Agent**
   - Uses `@google/genai` with live Google Search grounding (`tools: [{ googleSearch: {} }]`) to find real hiring startups and tech companies matching candidate skills.
   - Attaches verified source URLs from `groundingMetadata.groundingChunks`.

3. **Agent 3: Skill Matching & Tech Stack Agent**
   - Evaluates transparent compatibility scores across four weighted factors:
     - Technical Overlap (`0–50`)
     - Eligibility Fit (`0–20`)
     - Project Alignment (`0–20`)
     - Location & Work Mode (`0–10`)
   - Ranks jobs highest to lowest and explains matched vs missing skills.

4. **Agent 4: Application Automation Agent**
   - Drafts company-specific cover letters, tailored summaries (without inventing experience), and email content.
   - Enforces duplicate prevention (`companyId + jobTitle`) and requires explicit user approval in the UI modal before sending via Gmail (`gmail.send`) or recording portal submission.

5. **Agent 5: Email Response & Interview Scheduling Agent**
   - Reads real Gmail inbox threads (`gmail.readonly`), classifies responses into 6 recruitment categories (`application_received`, `application_shortlisted`, `interview_invitation`, `rejection`, `additional_info_requested`, `assessment_invitation`), and extracts factual interview invitation parameters.
   - Checks Google Calendar `freeBusy` API (`calendar.readonly`) and scores offered slots against `userPreferences` (default timezone `Asia/Kolkata`, preferred days, time window, minimum notice hours).
   - Books confirmed interviews onto Google Calendar (`calendar.events`) and optionally replies via Gmail (`gmail.send`).

6. **Agent 6: Notification & Career Assistant Agent**
   - Accepts natural-language voice (Web Speech API) and text commands in **English** and **Tamil**.
   - Orchestrates sequential agent steps under a shared `crewRunId`, persists `agentExecutionLogs`, emits `notifications`, and supports spoken responses via `speechSynthesis`.

## Persistence Schema (15 Relational Entities)

Implemented in `server/db/store.ts` with atomic persistence at `data/career_agent_db.json`:
- `users`, `candidateProfiles`, `resumes`, `extractedSkills`
- `companies`, `jobListings`, `jobRequirements`
- `applications`, `emailMessages`, `interviewInvitations`, `interviewSchedules`
- `notifications`, `agentExecutionLogs`, `userPreferences`, `calendarEvents`
