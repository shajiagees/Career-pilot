// server.ts
import "dotenv/config";
import express from "express";
import path2 from "path";
import { createServer as createViteServer } from "vite";

// server/routes/api.ts
import { Router } from "express";
import crypto3 from "crypto";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "gen-lang-client-0564501668",
  appId: "1:656301939581:web:570ddfeef80627a4a10a14",
  apiKey: "AIzaSyDPSRTZe7Nfpi0aCVwozIiZxwhvvtXbr8E",
  authDomain: "gen-lang-client-0564501668.firebaseapp.com",
  storageBucket: "gen-lang-client-0564501668.firebasestorage.app",
  messagingSenderId: "656301939581",
  measurementId: "",
  oAuthClientId: "656301939581-fchggfi7dk1ttbhfoh5rpuvcbn6juubg.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// server/db/store.ts
import fs from "fs";
import path from "path";
import crypto from "crypto";
var DATA_DIR = path.resolve(process.cwd(), "data");
var DB_FILE = path.join(DATA_DIR, "career_agent_db.json");
function emptyDatabase() {
  return {
    users: [],
    candidateProfiles: [],
    resumes: [],
    extractedSkills: [],
    companies: [],
    jobListings: [],
    jobRequirements: [],
    applications: [],
    emailMessages: [],
    interviewInvitations: [],
    interviewSchedules: [],
    notifications: [],
    agentExecutionLogs: [],
    userPreferences: [],
    calendarEvents: []
  };
}
var RelationalStore = class {
  constructor() {
    this.data = this.loadFromDisk();
  }
  loadFromDisk() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DB_FILE)) {
        const fresh = emptyDatabase();
        fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), "utf-8");
        return fresh;
      }
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      return {
        ...emptyDatabase(),
        ...parsed
      };
    } catch (error) {
      console.error("Failed to load store from disk, starting clean:", error);
      return emptyDatabase();
    }
  }
  persist() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), "utf-8");
      fs.renameSync(tmpFile, DB_FILE);
    } catch (error) {
      console.error("Failed to persist store to disk:", error);
    }
  }
  newId(prefix) {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  getOrCreateUser(input) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = this.data.users.find((u) => u.uid === input.uid);
    if (existing) {
      existing.email = input.email || existing.email;
      existing.displayName = input.displayName || existing.displayName;
      existing.photoUrl = input.photoUrl ?? existing.photoUrl;
      existing.authProvider = input.authProvider;
      existing.updatedAt = now;
      this.ensurePreferences(existing.id);
      this.persist();
      return existing;
    }
    const user = {
      id: this.newId("usr"),
      uid: input.uid,
      email: input.email,
      displayName: input.displayName,
      photoUrl: input.photoUrl,
      authProvider: input.authProvider,
      createdAt: now,
      updatedAt: now
    };
    this.data.users.push(user);
    this.ensurePreferences(user.id);
    this.persist();
    return user;
  }
  ensurePreferences(userId) {
    const existing = this.data.userPreferences.find((p) => p.userId === userId);
    if (existing) return existing;
    const prefs = {
      id: this.newId("pref"),
      userId,
      timezone: "Asia/Kolkata",
      preferredDays: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      windowStartHour: "10:00",
      windowEndHour: "17:00",
      minNoticeHours: 24,
      autoSchedulePreApproved: false,
      voiceResponsesEnabled: true,
      preferredLanguage: "auto",
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.userPreferences.push(prefs);
    this.persist();
    return prefs;
  }
  updatePreferences(userId, patch) {
    const prefs = this.ensurePreferences(userId);
    Object.assign(prefs, patch, { updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
    this.persist();
    return prefs;
  }
  saveResumeAnalysis(params) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const resume = {
      id: this.newId("res"),
      userId: params.userId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      rawText: params.rawText,
      overallScore: params.overallScore,
      missingSkills: params.missingSkills,
      strengths: params.strengths,
      improvementNotes: params.improvementNotes,
      uploadedAt: now
    };
    this.data.resumes.push(resume);
    const existingProfile = this.data.candidateProfiles.find((p) => p.userId === params.userId);
    let profile;
    if (existingProfile) {
      Object.assign(existingProfile, params.profile, { updatedAt: now });
      profile = existingProfile;
    } else {
      profile = {
        id: this.newId("prof"),
        userId: params.userId,
        ...params.profile,
        updatedAt: now
      };
      this.data.candidateProfiles.push(profile);
    }
    this.data.extractedSkills = this.data.extractedSkills.filter((s) => s.userId !== params.userId);
    const createdSkills = params.skills.map((s) => ({
      id: this.newId("skl"),
      resumeId: resume.id,
      userId: params.userId,
      name: s.name,
      category: s.category,
      proficiency: s.proficiency,
      createdAt: now
    }));
    this.data.extractedSkills.push(...createdSkills);
    this.persist();
    return { resume, profile, skills: createdSkills };
  }
  upsertDiscoveredCompany(userId, companyInput) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = this.data.companies.find(
      (c) => c.userId === userId && c.name.toLowerCase() === companyInput.name.toLowerCase()
    );
    if (existing) {
      Object.assign(existing, companyInput, { discoveredAt: now });
      this.persist();
      return existing;
    }
    const created = {
      id: this.newId("cmp"),
      userId,
      ...companyInput,
      discoveredAt: now
    };
    this.data.companies.push(created);
    this.persist();
    return created;
  }
  upsertJobListing(userId, jobInput, requirements) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const existing = this.data.jobListings.find(
      (j) => j.userId === userId && j.companyId === jobInput.companyId && j.title.toLowerCase() === jobInput.title.toLowerCase()
    );
    let job;
    if (existing) {
      Object.assign(existing, jobInput, { discoveredAt: now });
      job = existing;
      this.data.jobRequirements = this.data.jobRequirements.filter((r) => r.jobId !== job.id);
    } else {
      job = {
        id: this.newId("job"),
        userId,
        ...jobInput,
        discoveredAt: now
      };
      this.data.jobListings.push(job);
    }
    const reqRows = requirements.map((req) => ({
      id: this.newId("jreq"),
      jobId: job.id,
      skillName: req.skillName,
      isRequired: req.isRequired,
      isMatchedByCandidate: req.isMatchedByCandidate
    }));
    this.data.jobRequirements.push(...reqRows);
    this.persist();
    return job;
  }
  updateJobMatch(jobId, patch, requirements) {
    const job = this.data.jobListings.find((j) => j.id === jobId);
    if (!job) return null;
    Object.assign(job, patch);
    this.data.jobRequirements = this.data.jobRequirements.filter((r) => r.jobId !== jobId);
    this.data.jobRequirements.push(
      ...requirements.map((r) => ({
        id: this.newId("jreq"),
        jobId,
        ...r
      }))
    );
    this.persist();
    return job;
  }
  createApplicationDraft(userId, input) {
    const duplicate = this.data.applications.find(
      (a) => a.userId === userId && a.companyId === input.companyId && a.jobTitle.toLowerCase() === input.jobTitle.toLowerCase()
    );
    if (duplicate) {
      return { application: duplicate, duplicate: true };
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const application = {
      id: this.newId("app"),
      userId,
      ...input,
      createdAt: now,
      updatedAt: now
    };
    this.data.applications.push(application);
    this.persist();
    return { application, duplicate: false };
  }
  updateApplication(userId, applicationId, patch) {
    const app = this.data.applications.find((a) => a.id === applicationId && a.userId === userId);
    if (!app) return null;
    Object.assign(app, patch, { updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
    this.persist();
    return app;
  }
  upsertEmailMessage(userId, input) {
    const existing = this.data.emailMessages.find(
      (e) => e.userId === userId && e.gmailId === input.gmailId
    );
    if (existing) {
      return { email: existing, isNew: false };
    }
    const email = {
      id: this.newId("eml"),
      userId,
      ...input,
      processedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.emailMessages.push(email);
    this.persist();
    return { email, isNew: true };
  }
  createInterviewInvitation(userId, input) {
    const existing = this.data.interviewInvitations.find(
      (inv2) => inv2.userId === userId && inv2.emailMessageId === input.emailMessageId
    );
    if (existing) {
      Object.assign(existing, input);
      this.persist();
      return existing;
    }
    const inv = {
      id: this.newId("inv"),
      userId,
      ...input,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.interviewInvitations.push(inv);
    this.persist();
    return inv;
  }
  updateInterviewInvitation(userId, invitationId, patch) {
    const inv = this.data.interviewInvitations.find(
      (i) => i.id === invitationId && i.userId === userId
    );
    if (!inv) return null;
    Object.assign(inv, patch);
    this.persist();
    return inv;
  }
  createInterviewSchedule(userId, input) {
    const schedule = {
      id: this.newId("sch"),
      userId,
      ...input,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.interviewSchedules.push(schedule);
    this.persist();
    return schedule;
  }
  updateInterviewSchedule(userId, scheduleId, patch) {
    const schedule = this.data.interviewSchedules.find(
      (s) => s.id === scheduleId && s.userId === userId
    );
    if (!schedule) return null;
    Object.assign(schedule, patch);
    this.persist();
    return schedule;
  }
  replaceGoogleCalendarEvents(userId, events) {
    const now = (/* @__PURE__ */ new Date()).toISOString();
    this.data.calendarEvents = this.data.calendarEvents.filter(
      (e) => !(e.userId === userId && e.source === "google_calendar")
    );
    const created = events.map((ev) => ({
      id: this.newId("cal"),
      userId,
      ...ev,
      syncedAt: now
    }));
    this.data.calendarEvents.push(...created);
    this.persist();
    return created;
  }
  addCalendarEvent(userId, ev) {
    const created = {
      id: this.newId("cal"),
      userId,
      ...ev,
      syncedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.calendarEvents.push(created);
    this.persist();
    return created;
  }
  addNotification(userId, input) {
    const n = {
      id: this.newId("ntf"),
      userId,
      ...input,
      isRead: false,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.notifications.unshift(n);
    this.persist();
    return n;
  }
  markNotificationRead(userId, notificationId) {
    for (const n of this.data.notifications) {
      if (n.userId === userId && (!notificationId || n.id === notificationId)) {
        n.isRead = true;
      }
    }
    this.persist();
  }
  addAgentLog(log) {
    const entry = {
      id: this.newId("log"),
      ...log,
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.data.agentExecutionLogs.unshift(entry);
    if (this.data.agentExecutionLogs.length > 500) {
      this.data.agentExecutionLogs = this.data.agentExecutionLogs.slice(0, 500);
    }
    this.persist();
    return entry;
  }
  getUserTables(userId) {
    const resumes = this.data.resumes.filter((r) => r.userId === userId).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    const latestResume = resumes[0] || null;
    const profile = this.data.candidateProfiles.find((p) => p.userId === userId) || null;
    const skills = this.data.extractedSkills.filter((s) => s.userId === userId);
    const companies = this.data.companies.filter((c) => c.userId === userId).sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
    const jobs = this.data.jobListings.filter((j) => j.userId === userId).sort((a, b) => b.compatibilityScore - a.compatibilityScore);
    const jobIds = new Set(jobs.map((j) => j.id));
    const jobRequirements = this.data.jobRequirements.filter((r) => jobIds.has(r.jobId));
    const applications = this.data.applications.filter((a) => a.userId === userId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const emails = this.data.emailMessages.filter((e) => e.userId === userId).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    const invitations = this.data.interviewInvitations.filter((i) => i.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const schedules = this.data.interviewSchedules.filter((s) => s.userId === userId).sort((a, b) => a.startTimeIso.localeCompare(b.startTimeIso));
    const notifications = this.data.notifications.filter((n) => n.userId === userId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const agentLogs = this.data.agentExecutionLogs.filter((l) => l.userId === userId).slice(0, 60);
    const preferences = this.ensurePreferences(userId);
    const calendarEvents = this.data.calendarEvents.filter((e) => e.userId === userId).sort((a, b) => a.startIso.localeCompare(b.startIso));
    return {
      resumes,
      latestResume,
      profile,
      skills,
      companies,
      jobs,
      jobRequirements,
      applications,
      emails,
      invitations,
      schedules,
      notifications,
      agentLogs,
      preferences,
      calendarEvents
    };
  }
  getDashboardSnapshot(user) {
    const t = this.getUserTables(user.id);
    const submittedStatuses = /* @__PURE__ */ new Set([
      "submitted",
      "shortlisted",
      "interview_invited",
      "rejected",
      "assessment_pending"
    ]);
    const shortlistedStatuses = /* @__PURE__ */ new Set(["shortlisted", "interview_invited"]);
    return {
      user,
      profile: t.profile,
      latestResume: t.latestResume,
      skills: t.skills,
      companies: t.companies,
      jobs: t.jobs,
      jobRequirements: t.jobRequirements,
      applications: t.applications,
      emails: t.emails,
      invitations: t.invitations,
      schedules: t.schedules,
      notifications: t.notifications,
      agentLogs: t.agentLogs,
      preferences: t.preferences,
      calendarEvents: t.calendarEvents,
      stats: {
        totalApplications: t.applications.length,
        submittedApplications: t.applications.filter((a) => submittedStatuses.has(a.status)).length,
        shortlistedApplications: t.applications.filter((a) => shortlistedStatuses.has(a.status)).length,
        interviewInvitations: t.invitations.length,
        upcomingInterviews: t.schedules.filter((s) => s.status === "upcoming").length,
        resumeMatchScore: t.latestResume?.overallScore ?? 0,
        unreadNotifications: t.notifications.filter((n) => !n.isRead).length
      }
    };
  }
};
var dbStore = new RelationalStore();

// server/services/resumeParser.ts
import mammoth from "mammoth";

// server/services/geminiClient.ts
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
var GEMINI_MODEL = "gemini-4-hydrogen";
var cachedClient = null;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured on the server. Add your Gemini API key in Settings > Secrets."
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return cachedClient;
}
async function withRetry(operation, maxAttempts = 3, baseDelayMs = 600) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const status = error?.status ?? error?.code;
      const isRetryable = status === 429 || status === 500 || status === 503 || typeof error?.message === "string" && (error.message.includes("429") || error.message.includes("503") || error.message.includes("ECONNRESET"));
      if (!isRetryable || attempt === maxAttempts) {
        throw error;
      }
      const waitMs = baseDelayMs * Math.pow(2, attempt - 1);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}
function extractJsonFromText(rawText, fallback) {
  if (!rawText) return fallback;
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch?.[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch {
      }
    }
    const firstBrace = trimmed.indexOf("{");
    const firstBracket = trimmed.indexOf("[");
    const startIdx = firstBrace === -1 ? firstBracket : firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket);
    if (startIdx >= 0) {
      const lastBrace = trimmed.lastIndexOf("}");
      const lastBracket = trimmed.lastIndexOf("]");
      const endIdx = Math.max(lastBrace, lastBracket);
      if (endIdx > startIdx) {
        try {
          return JSON.parse(trimmed.slice(startIdx, endIdx + 1));
        } catch {
          return fallback;
        }
      }
    }
    return fallback;
  }
}

// server/services/resumeParser.ts
async function extractResumeRawText(params) {
  if (params.plainText && params.plainText.trim().length > 0) {
    return params.plainText.trim();
  }
  if (!params.base64Data) {
    throw new Error("No resume content or file bytes provided.");
  }
  const lowerName = params.fileName.toLowerCase();
  const buffer = Buffer.from(params.base64Data, "base64");
  if (params.mimeType === "text/plain" || params.mimeType === "text/markdown" || lowerName.endsWith(".txt") || lowerName.endsWith(".md")) {
    const text = buffer.toString("utf-8").trim();
    if (!text) throw new Error("Uploaded text resume is empty.");
    return text;
  }
  if (params.mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || lowerName.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    const text = result.value.trim();
    if (!text) {
      throw new Error("Could not extract readable text from the DOCX file.");
    }
    return text;
  }
  if (params.mimeType === "application/pdf" || lowerName.endsWith(".pdf")) {
    const ai = getGeminiClient();
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: "application/pdf",
                data: params.base64Data
              }
            },
            {
              text: "Extract the complete verbatim text of this resume accurately, preserving headings, bullet points, dates, projects, skills, certifications, education, and contact details. Return only the extracted resume text without commentary."
            }
          ]
        }
      })
    );
    const extracted = response.text?.trim();
    if (!extracted) {
      throw new Error("Could not extract text from the uploaded PDF.");
    }
    return extracted;
  }
  throw new Error(
    `Unsupported file format (${params.mimeType || params.fileName}). Please upload a PDF, DOCX, or TXT resume.`
  );
}

// server/agents/crewEngine.ts
import crypto2 from "crypto";
import { Type } from "@google/genai";

// server/integrations/googleWorkspace.ts
function decodeBase64Url(input) {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(normalized, "base64").toString("utf-8");
}
function extractPlainBodyFromPayload(payload) {
  if (!payload) return "";
  if (payload.mimeType === "text/plain" && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      if (part.mimeType === "text/plain" && part.body?.data) {
        return decodeBase64Url(part.body.data);
      }
    }
    for (const part of payload.parts) {
      const nested = extractPlainBodyFromPayload(part);
      if (nested) return nested;
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/<[^>]+>/g, " ");
  }
  return "";
}
function parseFromHeader(rawFrom) {
  const match = rawFrom.match(/^(?:"?([^"]*)"?\s*)?<([^>]+)>$/);
  if (match) {
    return {
      name: (match[1] || match[2]).trim(),
      email: match[2].trim()
    };
  }
  return { name: rawFrom.trim(), email: rawFrom.trim() };
}
async function fetchRecentGmailMessages(accessToken, maxResults = 15, query = "in:inbox") {
  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.searchParams.set("maxResults", String(maxResults));
  if (query) listUrl.searchParams.set("q", query);
  const listRes = await fetch(listUrl.toString(), {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  if (!listRes.ok) {
    const errText = await listRes.text();
    throw new Error(`Gmail API error (${listRes.status}): ${errText}`);
  }
  const listData = await listRes.json();
  const messageIds = listData.messages ?? [];
  if (messageIds.length === 0) return [];
  const detailed = [];
  for (const item of messageIds.slice(0, maxResults)) {
    const msgRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${item.id}?format=full`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (!msgRes.ok) continue;
    const msg = await msgRes.json();
    const headers = msg.payload?.headers ?? [];
    const getHeader = (name2) => headers.find((h) => h.name.toLowerCase() === name2.toLowerCase())?.value ?? "";
    const { name, email } = parseFromHeader(getHeader("From"));
    const subject = getHeader("Subject") || "(No Subject)";
    const dateStr = getHeader("Date");
    const receivedAt = dateStr ? new Date(dateStr).toISOString() : (/* @__PURE__ */ new Date()).toISOString();
    const bodyText = extractPlainBodyFromPayload(msg.payload).trim() || msg.snippet || "";
    detailed.push({
      gmailId: msg.id,
      threadId: msg.threadId || msg.id,
      fromEmail: email,
      fromName: name,
      subject,
      snippet: msg.snippet || bodyText.slice(0, 140),
      bodyText: bodyText.slice(0, 6e3),
      receivedAt
    });
  }
  return detailed;
}
async function sendGmailMessage(params) {
  const mimeLines = [
    `To: ${params.to}`,
    `Subject: ${params.subject}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "",
    params.bodyText
  ];
  const raw = Buffer.from(mimeLines.join("\r\n")).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      raw,
      ...params.threadId ? { threadId: params.threadId } : {}
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to send Gmail message (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return data;
}
async function listGoogleCalendarEvents(params) {
  const now = /* @__PURE__ */ new Date();
  const timeMin = params.timeMinIso || now.toISOString();
  const timeMax = params.timeMaxIso || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1e3).toISOString();
  const url = new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("timeMin", timeMin);
  url.searchParams.set("timeMax", timeMax);
  url.searchParams.set("maxResults", String(params.maxResults ?? 40));
  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${params.accessToken}` }
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Calendar API error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return (data.items ?? []).filter((item) => item.start && item.end).map((item) => ({
    id: item.id,
    summary: item.summary || "Busy",
    startIso: item.start.dateTime || `${item.start.date}T00:00:00Z`,
    endIso: item.end.dateTime || `${item.end.date}T23:59:59Z`,
    location: item.location || null,
    htmlLink: item.htmlLink || null
  }));
}
async function getGoogleCalendarFreeBusy(params) {
  const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      timeMin: params.timeMinIso,
      timeMax: params.timeMaxIso,
      timeZone: params.timeZone,
      items: [{ id: "primary" }]
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Calendar FreeBusy API error (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return data?.calendars?.primary?.busy ?? [];
}
async function createGoogleCalendarEvent(params) {
  const res = await fetch("https://www.googleapis.com/calendar/v3/calendars/primary/events", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      summary: params.summary,
      description: params.description,
      location: params.location,
      start: { dateTime: params.startIso, timeZone: params.timeZone },
      end: { dateTime: params.endIso, timeZone: params.timeZone },
      reminders: {
        useDefault: false,
        overrides: [
          { method: "email", minutes: 1440 },
          { method: "popup", minutes: 30 }
        ]
      }
    })
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to create Calendar event (${res.status}): ${errText}`);
  }
  const data = await res.json();
  return { id: data.id, htmlLink: data.htmlLink ?? null };
}

// server/agents/crewEngine.ts
function logAgentStep(params) {
  return dbStore.addAgentLog({
    userId: params.userId,
    crewRunId: params.crewRunId,
    agentName: params.agentName,
    taskName: params.taskName,
    status: params.status,
    inputSummary: params.inputSummary,
    outputSummary: params.outputSummary,
    durationMs: params.durationMs,
    errorMessage: params.errorMessage ?? null
  });
}
async function runResumeAnalyzerAgent(params) {
  const crewRunId = params.crewRunId || `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  try {
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analyze the following candidate resume text carefully. Extract ONLY factual information present in the resume\u2014never invent degrees, companies, projects, or skills.

RESUME TEXT:
${params.rawText.slice(0, 18e3)}`,
        config: {
          systemInstruction: "You are Agent 1: Resume Analyzer Agent. Produce a structured, accurate candidate profile, categorized technical and soft skills, missing competitive skills for the candidate target roles, and an honest readiness score (0-100).",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING },
              headline: { type: Type.STRING },
              email: { type: Type.STRING },
              phone: { type: Type.STRING },
              location: { type: Type.STRING },
              summary: { type: Type.STRING },
              workModePreference: { type: Type.STRING },
              targetRoles: { type: Type.ARRAY, items: { type: Type.STRING } },
              certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
              education: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    degree: { type: Type.STRING },
                    institution: { type: Type.STRING },
                    year: { type: Type.STRING },
                    scoreOrGpa: { type: Type.STRING }
                  }
                }
              },
              experience: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING },
                    organization: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    highlights: { type: Type.ARRAY, items: { type: Type.STRING } }
                  }
                }
              },
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    technologies: { type: Type.ARRAY, items: { type: Type.STRING } }
                  }
                }
              },
              skills: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description: "One of: language, framework, database, cloud_devops, ai_ml, soft_skill, tool"
                    },
                    proficiency: {
                      type: Type.STRING,
                      description: "One of: beginner, intermediate, advanced"
                    }
                  }
                }
              },
              missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvementNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              overallScore: { type: Type.NUMBER }
            },
            required: [
              "fullName",
              "headline",
              "summary",
              "skills",
              "missingSkills",
              "overallScore",
              "targetRoles"
            ]
          }
        }
      })
    );
    const parsed = extractJsonFromText(response.text, null);
    if (!parsed) {
      throw new Error("Resume Analyzer returned invalid structured output.");
    }
    const validCategories = /* @__PURE__ */ new Set([
      "language",
      "framework",
      "database",
      "cloud_devops",
      "ai_ml",
      "soft_skill",
      "tool"
    ]);
    const validProficiency = /* @__PURE__ */ new Set([
      "beginner",
      "intermediate",
      "advanced"
    ]);
    const normalizedSkills = (parsed.skills || []).filter((s) => s?.name).map((s) => ({
      name: String(s.name).trim(),
      category: validCategories.has(s.category) ? s.category : "tool",
      proficiency: validProficiency.has(s.proficiency) ? s.proficiency : "intermediate"
    }));
    const modePref = ["remote", "hybrid", "onsite", "any"].includes(
      String(parsed.workModePreference).toLowerCase()
    ) ? String(parsed.workModePreference).toLowerCase() : "any";
    const saved = dbStore.saveResumeAnalysis({
      userId: params.userId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      rawText: params.rawText,
      overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 70))),
      missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      improvementNotes: Array.isArray(parsed.improvementNotes) ? parsed.improvementNotes : [],
      profile: {
        fullName: parsed.fullName || "Candidate",
        headline: parsed.headline || "Software Engineering Candidate",
        email: parsed.email || "",
        phone: parsed.phone || "",
        location: parsed.location || "",
        summary: parsed.summary || "",
        education: Array.isArray(parsed.education) ? parsed.education : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
        targetRoles: Array.isArray(parsed.targetRoles) && parsed.targetRoles.length > 0 ? parsed.targetRoles : ["Software Developer Intern"],
        workModePreference: modePref
      },
      skills: normalizedSkills
    });
    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Resume Analyzer Agent",
      taskName: `Analyze resume "${params.fileName}"`,
      status: "completed",
      inputSummary: `${params.fileName} (${params.rawText.length} chars)`,
      outputSummary: `Extracted ${saved.skills.length} skills; readiness score ${saved.resume.overallScore}%`,
      durationMs: Date.now() - start
    });
    return { ...saved, log, crewRunId };
  } catch (error) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Resume Analyzer Agent",
      taskName: `Analyze resume "${params.fileName}"`,
      status: "failed",
      inputSummary: params.fileName,
      outputSummary: "Resume analysis failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    throw error;
  }
}
async function runCompanyDiscoveryAgent(params) {
  const crewRunId = params.crewRunId || `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const candidateSkills = tables.skills.map((s) => s.name);
  const targetRoles = tables.profile?.targetRoles ?? ["Software Developer Intern"];
  try {
    const prompt = `Use Google Search to find real technology companies (both startups and established companies) currently offering genuine ${params.roleType === "any" ? "internship or software engineering" : params.roleType || "internship and entry-level"} opportunities matching this search:
Search focus: "${params.query}"
Preferred location: "${params.location || tables.profile?.location || "India or Remote"}"
Work mode filter: "${params.workMode || "any"}"
Candidate actual skills: ${candidateSkills.length > 0 ? candidateSkills.join(", ") : "Python, JavaScript, SQL, React"}
Candidate target roles: ${targetRoles.join(", ")}

Return ONLY valid JSON (no markdown commentary outside JSON) matching this exact structure:
{
  "opportunities": [
    {
      "companyName": "string",
      "industry": "string",
      "stage": "startup | growth | enterprise",
      "website": "https://...",
      "careerPageUrl": "https://...",
      "location": "string",
      "techStack": ["string"],
      "hiringStatus": "Actively Hiring",
      "companySummary": "string",
      "jobTitle": "string",
      "roleType": "internship | full_time | contract",
      "workMode": "remote | hybrid | onsite",
      "eligibility": "string",
      "deadline": "string (e.g. Rolling or YYYY-MM-DD)",
      "description": "string",
      "requiredSkills": ["string"],
      "preferredSkills": ["string"],
      "applyUrl": "https://...",
      "applyEmail": null
    }
  ]
}

Find 5 to 7 real companies and specific verified job/internship roles. Never invent fake company names, fake URLs, or fake emails\u2014use only verifiable career pages and publicly documented tech stacks from search results.`;
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM }
        }
      })
    );
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sourceRefs = groundingChunks.map(
      (c) => c?.web?.uri ? { title: c.web.title || "Web Source", url: c.web.uri } : null
    ).filter(Boolean);
    const parsed = extractJsonFromText(response.text, {
      opportunities: []
    });
    const rawList = Array.isArray(parsed.opportunities) ? parsed.opportunities : [];
    if (rawList.length === 0) {
      throw new Error(
        "Company Discovery Agent could not verify matching live openings for that query. Try broadening the role or location."
      );
    }
    const createdCompanies = [];
    const createdJobs = [];
    const skillSetLower = new Set(candidateSkills.map((s) => s.toLowerCase()));
    for (const item of rawList) {
      if (!item?.companyName || !item?.jobTitle) continue;
      const stage = ["startup", "growth", "enterprise"].includes(item.stage) ? item.stage : "growth";
      const roleType = ["internship", "full_time", "contract"].includes(item.roleType) ? item.roleType : "internship";
      const workMode = ["remote", "hybrid", "onsite"].includes(item.workMode) ? item.workMode : "hybrid";
      const company = dbStore.upsertDiscoveredCompany(params.userId, {
        name: String(item.companyName).trim(),
        industry: String(item.industry || "Technology").trim(),
        stage,
        website: String(item.website || item.careerPageUrl || "").trim(),
        careerPageUrl: String(item.careerPageUrl || item.applyUrl || item.website || "").trim(),
        location: String(item.location || "Remote / India").trim(),
        techStack: Array.isArray(item.techStack) ? item.techStack.map(String) : [],
        hiringStatus: String(item.hiringStatus || "Actively Hiring"),
        summary: String(item.companySummary || ""),
        sourceRefs: sourceRefs.slice(0, 6)
      });
      createdCompanies.push(company);
      const reqSkills = Array.isArray(item.requiredSkills) ? item.requiredSkills.map(String) : [];
      const prefSkills = Array.isArray(item.preferredSkills) ? item.preferredSkills.map(String) : [];
      const allReqs = [
        ...reqSkills.map((skillName) => ({
          skillName,
          isRequired: true,
          isMatchedByCandidate: skillSetLower.has(skillName.toLowerCase())
        })),
        ...prefSkills.filter((p) => !reqSkills.some((r) => r.toLowerCase() === p.toLowerCase())).map((skillName) => ({
          skillName,
          isRequired: false,
          isMatchedByCandidate: skillSetLower.has(skillName.toLowerCase())
        }))
      ];
      const matched = allReqs.filter((r) => r.isMatchedByCandidate).map((r) => r.skillName);
      const missing = allReqs.filter((r) => !r.isMatchedByCandidate).map((r) => r.skillName);
      const preliminaryScore = allReqs.length > 0 ? Math.round(matched.length / allReqs.length * 100) : 50;
      const job = dbStore.upsertJobListing(
        params.userId,
        {
          companyId: company.id,
          companyName: company.name,
          title: String(item.jobTitle).trim(),
          roleType,
          workMode,
          location: String(item.location || company.location),
          eligibility: String(item.eligibility || "Students / Graduates in CS or related fields"),
          deadline: String(item.deadline || "Rolling"),
          description: String(item.description || ""),
          applyUrl: String(item.applyUrl || company.careerPageUrl),
          applyEmail: typeof item.applyEmail === "string" && item.applyEmail.includes("@") ? item.applyEmail : null,
          sourceUrl: sourceRefs[0]?.url || company.careerPageUrl,
          compatibilityScore: preliminaryScore,
          matchedSkills: matched,
          missingSkills: missing,
          matchExplanation: "Initial search discovery match; awaiting Skill Matching Agent scoring.",
          scoreBreakdown: {
            technicalOverlap: Math.round(preliminaryScore * 0.5),
            eligibilityFit: 15,
            projectAlignment: 10,
            locationAndMode: 8
          }
        },
        allReqs
      );
      createdJobs.push(job);
    }
    dbStore.addNotification(params.userId, {
      type: "new_jobs",
      title: `Discovered ${createdJobs.length} matching opportunities`,
      message: `Company Discovery Agent found openings at ${createdCompanies.slice(0, 3).map((c) => c.name).join(", ")}${createdCompanies.length > 3 ? ` and ${createdCompanies.length - 3} more` : ""}.`,
      relatedEntityId: createdJobs[0]?.id ?? null
    });
    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Company Discovery Agent",
      taskName: `Discover companies for "${params.query}"`,
      status: "completed",
      inputSummary: `Query: "${params.query}", skills: ${candidateSkills.slice(0, 6).join(", ")}`,
      outputSummary: `Verified ${createdCompanies.length} companies & ${createdJobs.length} listings via Google Search`,
      durationMs: Date.now() - start
    });
    return { companies: createdCompanies, jobs: createdJobs, sourceRefs, log, crewRunId };
  } catch (error) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Company Discovery Agent",
      taskName: `Discover companies for "${params.query}"`,
      status: "failed",
      inputSummary: params.query,
      outputSummary: "Company discovery failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    throw error;
  }
}
async function runSkillMatchingAgent(params) {
  const crewRunId = params.crewRunId || `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const targetJobs = params.jobIds?.length ? tables.jobs.filter((j) => params.jobIds.includes(j.id)) : tables.jobs;
  if (targetJobs.length === 0) {
    throw new Error("No discovered job opportunities found to evaluate. Run Company Discovery first.");
  }
  const candidateContext = {
    headline: tables.profile?.headline || "Candidate",
    location: tables.profile?.location || "Not specified",
    workModePreference: tables.profile?.workModePreference || "any",
    education: tables.profile?.education || [],
    projects: tables.profile?.projects || [],
    experience: tables.profile?.experience || [],
    skills: tables.skills.map((s) => `${s.name} (${s.category}, ${s.proficiency})`)
  };
  const jobsPayload = targetJobs.map((j) => {
    const reqs = tables.jobRequirements.filter((r) => r.jobId === j.id);
    const company = tables.companies.find((c) => c.id === j.companyId);
    return {
      jobId: j.id,
      companyName: j.companyName,
      companyTechStack: company?.techStack || [],
      title: j.title,
      roleType: j.roleType,
      workMode: j.workMode,
      location: j.location,
      eligibility: j.eligibility,
      description: j.description,
      requirements: reqs.map((r) => ({ skillName: r.skillName, isRequired: r.isRequired }))
    };
  });
  try {
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Evaluate candidate-to-job compatibility transparently for each job below.
Never invent job requirements or candidate skills not present in the input.
Use semantic matching (e.g., PostgreSQL / SQL overlap, React / TypeScript frontend alignment) while explicitly identifying missing skills.

Score rubric (total 0-100):
- technicalOverlap: 0-50
- eligibilityFit: 0-20
- projectAlignment: 0-20
- locationAndMode: 0-10

CANDIDATE PROFILE:
${JSON.stringify(candidateContext, null, 2)}

JOBS TO EVALUATE:
${JSON.stringify(jobsPayload, null, 2)}`,
        config: {
          systemInstruction: "You are Agent 3: Skill Matching and Tech Stack Agent. Compare candidate skills and projects against job requirements and company tech stacks, returning transparent scores and clear explanations.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              evaluations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    jobId: { type: Type.STRING },
                    technicalOverlap: { type: Type.NUMBER },
                    eligibilityFit: { type: Type.NUMBER },
                    projectAlignment: { type: Type.NUMBER },
                    locationAndMode: { type: Type.NUMBER },
                    matchedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    matchExplanation: { type: Type.STRING }
                  },
                  required: [
                    "jobId",
                    "technicalOverlap",
                    "eligibilityFit",
                    "projectAlignment",
                    "locationAndMode",
                    "matchedSkills",
                    "missingSkills",
                    "matchExplanation"
                  ]
                }
              }
            }
          }
        }
      })
    );
    const parsed = extractJsonFromText(response.text, {
      evaluations: []
    });
    const evals = parsed.evaluations || [];
    const updatedJobs = [];
    for (const ev of evals) {
      const original = targetJobs.find((j) => j.id === ev.jobId);
      if (!original) continue;
      const technicalOverlap = Math.max(0, Math.min(50, Math.round(Number(ev.technicalOverlap) || 0)));
      const eligibilityFit = Math.max(0, Math.min(20, Math.round(Number(ev.eligibilityFit) || 0)));
      const projectAlignment = Math.max(0, Math.min(20, Math.round(Number(ev.projectAlignment) || 0)));
      const locationAndMode = Math.max(0, Math.min(10, Math.round(Number(ev.locationAndMode) || 0)));
      const compatibilityScore = technicalOverlap + eligibilityFit + projectAlignment + locationAndMode;
      const matchedSkills = Array.isArray(ev.matchedSkills) ? ev.matchedSkills : [];
      const missingSkills = Array.isArray(ev.missingSkills) ? ev.missingSkills : [];
      const matchedLower = new Set(matchedSkills.map((s) => s.toLowerCase()));
      const existingReqs = tables.jobRequirements.filter((r) => r.jobId === original.id);
      const mergedReqs = existingReqs.length > 0 ? existingReqs.map((r) => ({
        skillName: r.skillName,
        isRequired: r.isRequired,
        isMatchedByCandidate: matchedLower.has(r.skillName.toLowerCase())
      })) : [
        ...matchedSkills.map((skillName) => ({
          skillName,
          isRequired: true,
          isMatchedByCandidate: true
        })),
        ...missingSkills.map((skillName) => ({
          skillName,
          isRequired: true,
          isMatchedByCandidate: false
        }))
      ];
      const updated = dbStore.updateJobMatch(
        original.id,
        {
          compatibilityScore,
          matchedSkills,
          missingSkills,
          matchExplanation: String(ev.matchExplanation || ""),
          scoreBreakdown: {
            technicalOverlap,
            eligibilityFit,
            projectAlignment,
            locationAndMode
          }
        },
        mergedReqs
      );
      if (updated) updatedJobs.push(updated);
    }
    updatedJobs.sort((a, b) => b.compatibilityScore - a.compatibilityScore);
    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Skill Matching Agent",
      taskName: `Score & rank ${targetJobs.length} opportunities`,
      status: "completed",
      inputSummary: `${candidateContext.skills.length} candidate skills vs ${targetJobs.length} roles`,
      outputSummary: updatedJobs[0] ? `Top match: ${updatedJobs[0].companyName} (${updatedJobs[0].compatibilityScore}%)` : "Completed scoring",
      durationMs: Date.now() - start
    });
    return { updatedJobs, log, crewRunId };
  } catch (error) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Skill Matching Agent",
      taskName: `Score & rank ${targetJobs.length} opportunities`,
      status: "failed",
      inputSummary: `${targetJobs.length} roles`,
      outputSummary: "Skill matching failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    throw error;
  }
}
async function runApplicationPreparationAgent(params) {
  const crewRunId = params.crewRunId || `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const job = tables.jobs.find((j) => j.id === params.jobId);
  if (!job) throw new Error("Selected job listing not found.");
  if (!tables.latestResume || !tables.profile) {
    throw new Error("Please upload and analyze your resume before preparing applications.");
  }
  try {
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Prepare a personalized job application package strictly based on the candidate's real resume and projects. NEVER fabricate skills, companies, metrics, or experience.

CANDIDATE PROFILE:
${JSON.stringify(
          {
            fullName: tables.profile.fullName,
            headline: tables.profile.headline,
            email: tables.profile.email,
            education: tables.profile.education,
            experience: tables.profile.experience,
            projects: tables.profile.projects,
            skills: tables.skills.map((s) => s.name)
          },
          null,
          2
        )}

TARGET JOB:
Company: ${job.companyName}
Role: ${job.title}
Location / Mode: ${job.location} (${job.workMode})
Matched Skills: ${job.matchedSkills.join(", ")}
Description: ${job.description}`,
        config: {
          systemInstruction: "You are Agent 4: Application Automation Agent. Draft a concise tailored resume summary, company-specific cover letter, email subject line, and professional application email body for user approval.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tailoredSummary: { type: Type.STRING },
              coverLetter: { type: Type.STRING },
              emailSubject: { type: Type.STRING },
              emailBody: { type: Type.STRING }
            },
            required: ["tailoredSummary", "coverLetter", "emailSubject", "emailBody"]
          }
        }
      })
    );
    const parsed = extractJsonFromText(response.text, null);
    if (!parsed) throw new Error("Application Agent failed to draft application materials.");
    const { application, duplicate } = dbStore.createApplicationDraft(params.userId, {
      jobId: job.id,
      companyId: job.companyId,
      resumeId: tables.latestResume.id,
      companyName: job.companyName,
      jobTitle: job.title,
      recipientEmail: params.recipientEmail ?? job.applyEmail ?? null,
      applyUrl: job.applyUrl,
      tailoredSummary: parsed.tailoredSummary,
      coverLetter: parsed.coverLetter,
      emailSubject: parsed.emailSubject,
      emailBody: parsed.emailBody,
      attachedResumeName: tables.latestResume.fileName,
      status: "draft_pending_approval",
      gmailMessageId: null,
      deliveryMethod: params.recipientEmail || job.applyEmail ? "gmail" : "portal_prepared",
      submittedAt: null
    });
    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Application Automation Agent",
      taskName: `Prepare application for ${job.companyName} \u2014 ${job.title}`,
      status: "completed",
      inputSummary: `Job ${job.id}, Resume ${tables.latestResume.fileName}`,
      outputSummary: duplicate ? "Duplicate application prevented; returned existing record" : "Draft prepared and queued for explicit user approval",
      durationMs: Date.now() - start
    });
    return { application, duplicate, log, crewRunId };
  } catch (error) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Application Automation Agent",
      taskName: `Prepare application for ${job.companyName}`,
      status: "failed",
      inputSummary: job.title,
      outputSummary: "Application preparation failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    throw error;
  }
}
async function submitApprovedApplication(params) {
  const crewRunId = `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const existing = tables.applications.find((a) => a.id === params.applicationId);
  if (!existing) throw new Error("Application draft not found.");
  const targetEmail = (params.recipientEmailOverride ?? existing.recipientEmail)?.trim() || null;
  const finalSubject = params.emailSubjectOverride || existing.emailSubject;
  const finalBody = params.emailBodyOverride || existing.emailBody;
  let gmailMessageId = null;
  if (params.deliveryMode === "gmail") {
    if (!targetEmail) {
      throw new Error(
        "Recipient email address is required to send via Gmail. Provide a recruiter email or submit via the company career portal."
      );
    }
    if (!params.googleAccessToken) {
      throw new Error(
        "Google Sign-In with Gmail permission is required to send applications via Gmail."
      );
    }
    const sent = await sendGmailMessage({
      accessToken: params.googleAccessToken,
      to: targetEmail,
      subject: finalSubject,
      bodyText: finalBody
    });
    gmailMessageId = sent.id;
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const updated = dbStore.updateApplication(params.userId, existing.id, {
    recipientEmail: targetEmail,
    emailSubject: finalSubject,
    emailBody: finalBody,
    status: "submitted",
    gmailMessageId,
    deliveryMethod: params.deliveryMode === "gmail" ? "gmail" : "portal_prepared",
    submittedAt: now
  });
  if (!updated) throw new Error("Failed to update application status.");
  dbStore.addNotification(params.userId, {
    type: "application_submitted",
    title: `Application submitted: ${updated.companyName}`,
    message: `Your approved application for ${updated.jobTitle} at ${updated.companyName} was ${params.deliveryMode === "gmail" ? `sent via Gmail to ${targetEmail}` : "marked submitted via career portal"}.`,
    relatedEntityId: updated.id
  });
  logAgentStep({
    userId: params.userId,
    crewRunId,
    agentName: "Application Automation Agent",
    taskName: `Submit approved application to ${updated.companyName}`,
    status: "completed",
    inputSummary: `Approval confirmed (${params.deliveryMode})`,
    outputSummary: gmailMessageId ? `Sent via Gmail (${gmailMessageId})` : "Portal submission recorded",
    durationMs: Date.now() - start
  });
  return updated;
}
function scoreInterviewSlots(params) {
  const now = params.now ?? /* @__PURE__ */ new Date();
  const minNoticeMs = params.preferences.minNoticeHours * 60 * 60 * 1e3;
  const preferredDaysSet = new Set(params.preferences.preferredDays.map((d) => d.toLowerCase()));
  const [startH, startM] = params.preferences.windowStartHour.split(":").map(Number);
  const [endH, endM] = params.preferences.windowEndHour.split(":").map(Number);
  const winStartMin = (startH || 9) * 60 + (startM || 0);
  const winEndMin = (endH || 18) * 60 + (endM || 0);
  return params.candidateSlots.map((slot) => {
    const startDate = new Date(slot.startIso);
    const endDate = new Date(slot.endIso);
    const startMs = startDate.getTime();
    const endMs = endDate.getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      return {
        startIso: slot.startIso,
        endIso: slot.endIso,
        label: slot.label || slot.startIso,
        fitsPreferences: false,
        hasCalendarConflict: false,
        conflictDetail: "Unparseable timestamp",
        score: 0
      };
    }
    const overlappingBusy = params.busyPeriods.find((busy) => {
      const bStart = new Date(busy.start).getTime();
      const bEnd = new Date(busy.end).getTime();
      return startMs < bEnd && endMs > bStart;
    });
    const hasCalendarConflict = Boolean(overlappingBusy);
    let dayShort = "Mon";
    let hourMin = 10 * 60;
    let formattedLabel = slot.label;
    try {
      const dayFmt = new Intl.DateTimeFormat("en-US", {
        timeZone: params.preferences.timezone || "Asia/Kolkata",
        weekday: "short"
      });
      dayShort = dayFmt.format(startDate);
      const timeParts = new Intl.DateTimeFormat("en-GB", {
        timeZone: params.preferences.timezone || "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
      }).formatToParts(startDate);
      const h = Number(timeParts.find((p) => p.type === "hour")?.value ?? 10);
      const m = Number(timeParts.find((p) => p.type === "minute")?.value ?? 0);
      hourMin = h * 60 + m;
      if (!formattedLabel) {
        formattedLabel = new Intl.DateTimeFormat("en-IN", {
          timeZone: params.preferences.timezone || "Asia/Kolkata",
          dateStyle: "medium",
          timeStyle: "short"
        }).format(startDate);
      }
    } catch {
      formattedLabel = slot.label || startDate.toISOString();
    }
    const dayMatches = preferredDaysSet.has(dayShort.toLowerCase());
    const windowMatches = hourMin >= winStartMin && hourMin <= winEndMin;
    const noticeMatches = startMs - now.getTime() >= minNoticeMs;
    const fitsPreferences = dayMatches && windowMatches && noticeMatches;
    let score = 0;
    if (!hasCalendarConflict) score += 50;
    if (dayMatches) score += 20;
    if (windowMatches) score += 20;
    if (noticeMatches) score += 10;
    return {
      startIso: startDate.toISOString(),
      endIso: endDate.toISOString(),
      label: formattedLabel,
      fitsPreferences,
      hasCalendarConflict,
      conflictDetail: overlappingBusy ? `Overlaps busy calendar block (${overlappingBusy.start})` : null,
      score
    };
  }).sort((a, b) => b.score - a.score);
}
async function analyzeSingleEmailWithGemini(params) {
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const { email, isNew } = dbStore.upsertEmailMessage(params.userId, {
    ...params.email,
    classification: "other",
    confidence: 0,
    companyName: null,
    jobTitle: null,
    summary: ""
  });
  if (!isNew && email.classification !== "other") {
    return { email, invitation: null };
  }
  const response = await withRetry(
    () => ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Analyze this email and determine if it is a company job/internship response.
Classify strictly into one of:
- application_received
- application_shortlisted
- interview_invitation
- rejection
- additional_info_requested
- assessment_invitation
- other (use for newsletters, promotions, personal mail, or non-recruitment emails)

If classification is "interview_invitation", extract ONLY explicitly mentioned details (never invent dates, links, or slots; if slots are given in local time without offset, interpret relative to timezone "${params.preferences.timezone}" and current year "${(/* @__PURE__ */ new Date()).getFullYear()}"). Default slot duration is 45 minutes if end time is omitted.

EMAIL METADATA:
From: ${params.email.fromName} <${params.email.fromEmail}>
Subject: ${params.email.subject}
Received: ${params.email.receivedAt}

BODY:
${params.email.bodyText.slice(0, 8e3)}`,
      config: {
        systemInstruction: "You are Agent 5: Email Response and Interview Scheduling Agent. Accurately classify recruitment emails and extract factual interview invitation parameters without fabricating any fields.",
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classification: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            companyName: { type: Type.STRING },
            jobTitle: { type: Type.STRING },
            summary: { type: Type.STRING },
            interviewDetails: {
              type: Type.OBJECT,
              properties: {
                interviewDate: { type: Type.STRING },
                interviewType: { type: Type.STRING },
                meetingLinkOrLocation: { type: Type.STRING },
                selectionDeadline: { type: Type.STRING },
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      startIso: { type: Type.STRING },
                      endIso: { type: Type.STRING },
                      label: { type: Type.STRING }
                    }
                  }
                }
              }
            }
          },
          required: ["classification", "confidence", "summary"]
        }
      }
    })
  );
  const parsed = extractJsonFromText(response.text, {
    classification: "other",
    confidence: 0.5,
    summary: params.email.snippet
  });
  const validClasses = /* @__PURE__ */ new Set([
    "application_received",
    "application_shortlisted",
    "interview_invitation",
    "rejection",
    "additional_info_requested",
    "assessment_invitation",
    "other"
  ]);
  const classification = validClasses.has(parsed.classification) ? parsed.classification : "other";
  email.classification = classification;
  email.confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0.7));
  email.companyName = parsed.companyName || null;
  email.jobTitle = parsed.jobTitle || null;
  email.summary = parsed.summary || params.email.snippet;
  const matchedApp = tables.applications.find(
    (a) => email.companyName && a.companyName.toLowerCase().includes(email.companyName.toLowerCase())
  );
  if (matchedApp) {
    if (classification === "application_shortlisted") {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: "shortlisted" });
    } else if (classification === "interview_invitation") {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: "interview_invited" });
    } else if (classification === "rejection") {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: "rejected" });
    } else if (classification === "assessment_invitation") {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: "assessment_pending" });
    }
  }
  let invitation = null;
  if (classification !== "other") {
    dbStore.addNotification(params.userId, {
      type: classification === "interview_invitation" ? "interview_invitation" : classification === "assessment_invitation" ? "assessment" : "company_reply",
      title: `${email.companyName || email.fromName}: ${classification.replace(/_/g, " ")}`,
      message: email.summary,
      relatedEntityId: email.id
    });
  }
  if (classification === "interview_invitation") {
    const details = parsed.interviewDetails || {};
    const rawSlots = Array.isArray(details.slots) ? details.slots : [];
    const scoredSlots = scoreInterviewSlots({
      candidateSlots: rawSlots,
      busyPeriods: params.busyPeriods,
      preferences: params.preferences
    });
    const bestFreeSlot = scoredSlots.find((s) => !s.hasCalendarConflict && s.fitsPreferences) || scoredSlots.find((s) => !s.hasCalendarConflict) || null;
    const allConflict = scoredSlots.length > 0 && scoredSlots.every((s) => s.hasCalendarConflict);
    invitation = dbStore.createInterviewInvitation(params.userId, {
      emailMessageId: email.id,
      applicationId: matchedApp?.id ?? null,
      companyName: email.companyName || email.fromName || "Company",
      jobTitle: email.jobTitle || matchedApp?.jobTitle || "Role",
      interviewDate: details.interviewDate || scoredSlots[0]?.startIso?.slice(0, 10) || "Pending",
      availableSlots: scoredSlots,
      interviewType: details.interviewType === "offline" ? "offline" : "online",
      meetingLinkOrLocation: details.meetingLinkOrLocation || "To be confirmed upon slot selection",
      selectionDeadline: details.selectionDeadline || null,
      recipientEmail: email.fromEmail || null,
      status: allConflict ? "conflict_detected" : bestFreeSlot ? "slot_selected_pending_confirm" : "pending_review",
      recommendedSlot: bestFreeSlot,
      alternativeRecommendation: allConflict ? `All offered slots conflict with your calendar. Suggest proposing a slot within ${params.preferences.windowStartHour}-${params.preferences.windowEndHour} (${params.preferences.timezone}) on ${params.preferences.preferredDays.join(", ")}.` : null
    });
  }
  return { email, invitation };
}
async function runEmailSyncAndClassificationAgent(params) {
  const crewRunId = params.crewRunId || `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const preferences = tables.preferences;
  try {
    let busyPeriods = tables.schedules.filter((s) => s.status === "upcoming").map((s) => ({ start: s.startTimeIso, end: s.endTimeIso }));
    if (params.googleAccessToken) {
      try {
        const now = /* @__PURE__ */ new Date();
        const horizon = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1e3);
        const freeBusy = await getGoogleCalendarFreeBusy({
          accessToken: params.googleAccessToken,
          timeMinIso: now.toISOString(),
          timeMaxIso: horizon.toISOString(),
          timeZone: preferences.timezone
        });
        busyPeriods = [...busyPeriods, ...freeBusy];
      } catch (calErr) {
        console.warn("Calendar free/busy lookup skipped:", calErr);
      }
    }
    const processedEmails = [];
    const createdInvitations = [];
    const autoScheduled = [];
    if (params.manualEmailInput) {
      const result = await analyzeSingleEmailWithGemini({
        userId: params.userId,
        email: {
          gmailId: `manual_${crypto2.randomUUID().slice(0, 10)}`,
          threadId: `thread_${crypto2.randomUUID().slice(0, 8)}`,
          fromEmail: params.manualEmailInput.fromEmail,
          fromName: params.manualEmailInput.fromName,
          subject: params.manualEmailInput.subject,
          snippet: params.manualEmailInput.bodyText.slice(0, 140),
          bodyText: params.manualEmailInput.bodyText,
          receivedAt: (/* @__PURE__ */ new Date()).toISOString()
        },
        busyPeriods,
        preferences
      });
      processedEmails.push(result.email);
      if (result.invitation) {
        createdInvitations.push(result.invitation);
      }
    } else {
      if (!params.googleAccessToken) {
        throw new Error(
          "Connect your Google Account (Gmail & Calendar) to sync real company emails from your inbox."
        );
      }
      const messages = await fetchRecentGmailMessages(params.googleAccessToken, 12, "in:inbox");
      for (const msg of messages) {
        const result = await analyzeSingleEmailWithGemini({
          userId: params.userId,
          email: msg,
          busyPeriods,
          preferences
        });
        processedEmails.push(result.email);
        if (result.invitation) {
          createdInvitations.push(result.invitation);
        }
      }
    }
    if (preferences.autoSchedulePreApproved && createdInvitations.length > 0) {
      for (const inv of createdInvitations) {
        if (inv.recommendedSlot && inv.status === "slot_selected_pending_confirm") {
          const booked = await confirmInterviewSlot({
            userId: params.userId,
            invitationId: inv.id,
            slotStartIso: inv.recommendedSlot.startIso,
            slotEndIso: inv.recommendedSlot.endIso,
            googleAccessToken: params.googleAccessToken ?? null,
            sendReplyEmail: Boolean(params.googleAccessToken && inv.recipientEmail)
          });
          autoScheduled.push(booked);
        }
      }
    }
    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Email & Interview Agent",
      taskName: params.manualEmailInput ? "Analyze pasted company email" : "Sync & classify Gmail inbox",
      status: "completed",
      inputSummary: params.manualEmailInput ? `Subject: ${params.manualEmailInput.subject}` : `${processedEmails.length} inbox emails checked`,
      outputSummary: `Classified ${processedEmails.length} emails; extracted ${createdInvitations.length} interview invitations (${autoScheduled.length} auto-scheduled)`,
      durationMs: Date.now() - start
    });
    return { processedEmails, createdInvitations, autoScheduled, log, crewRunId };
  } catch (error) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Email & Interview Agent",
      taskName: "Email response monitoring & scheduling",
      status: "failed",
      inputSummary: params.manualEmailInput ? "Manual email input" : "Gmail inbox sync",
      outputSummary: "Email monitoring failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    throw error;
  }
}
async function confirmInterviewSlot(params) {
  const crewRunId = `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const inv = tables.invitations.find((i) => i.id === params.invitationId);
  if (!inv) throw new Error("Interview invitation not found.");
  let calendarEventId = null;
  let calendarHtmlLink = null;
  if (params.googleAccessToken) {
    const createdCal = await createGoogleCalendarEvent({
      accessToken: params.googleAccessToken,
      summary: `Interview: ${inv.jobTitle} \u2014 ${inv.companyName}`,
      description: `Scheduled by CareerPilot AI.
Role: ${inv.jobTitle}
Company: ${inv.companyName}
Type: ${inv.interviewType}
Location/Link: ${inv.meetingLinkOrLocation}`,
      location: inv.meetingLinkOrLocation,
      startIso: params.slotStartIso,
      endIso: params.slotEndIso,
      timeZone: tables.preferences.timezone || "Asia/Kolkata"
    });
    calendarEventId = createdCal.id;
    calendarHtmlLink = createdCal.htmlLink;
    dbStore.addCalendarEvent(params.userId, {
      googleEventId: createdCal.id,
      summary: `Interview: ${inv.jobTitle} \u2014 ${inv.companyName}`,
      startIso: params.slotStartIso,
      endIso: params.slotEndIso,
      location: inv.meetingLinkOrLocation,
      htmlLink: createdCal.htmlLink,
      source: "career_agent"
    });
  }
  if (params.sendReplyEmail && params.googleAccessToken && inv.recipientEmail) {
    const formatted = new Intl.DateTimeFormat("en-IN", {
      timeZone: tables.preferences.timezone || "Asia/Kolkata",
      dateStyle: "full",
      timeStyle: "short"
    }).format(new Date(params.slotStartIso));
    await sendGmailMessage({
      accessToken: params.googleAccessToken,
      to: inv.recipientEmail,
      subject: `Re: Interview Slot Confirmation \u2014 ${inv.jobTitle} (${inv.companyName})`,
      bodyText: `Dear ${inv.companyName} Hiring Team,

Thank you for the interview invitation for the ${inv.jobTitle} position.

I would like to confirm my availability for the following slot:
- Date & Time: ${formatted} (${tables.preferences.timezone})
- Format: ${inv.interviewType}

Looking forward to speaking with your team.

Best regards,
${tables.profile?.fullName || "Candidate"}`
    });
  }
  const schedule = dbStore.createInterviewSchedule(params.userId, {
    invitationId: inv.id,
    companyName: inv.companyName,
    jobTitle: inv.jobTitle,
    interviewRound: params.interviewRound || "Technical Interview",
    startTimeIso: params.slotStartIso,
    endTimeIso: params.slotEndIso,
    timezone: tables.preferences.timezone || "Asia/Kolkata",
    interviewType: inv.interviewType,
    meetingLinkOrLocation: inv.meetingLinkOrLocation,
    status: "upcoming",
    calendarEventId,
    calendarHtmlLink,
    reminderSent: false
  });
  dbStore.updateInterviewInvitation(params.userId, inv.id, { status: "scheduled" });
  const readableDate = new Intl.DateTimeFormat("en-IN", {
    timeZone: tables.preferences.timezone || "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(params.slotStartIso));
  dbStore.addNotification(params.userId, {
    type: "interview_confirmed",
    title: `Interview Confirmed: ${inv.companyName}`,
    message: `Congratulations! Your interview for ${inv.jobTitle} at ${inv.companyName} is confirmed for ${readableDate} (${inv.interviewType}). ${calendarEventId ? "Added to your Google Calendar." : "Saved to your schedule (connect Google Calendar to sync)."}`,
    relatedEntityId: schedule.id
  });
  logAgentStep({
    userId: params.userId,
    crewRunId,
    agentName: "Email & Interview Agent",
    taskName: `Confirm interview slot for ${inv.companyName}`,
    status: "completed",
    inputSummary: `Slot ${readableDate}`,
    outputSummary: calendarEventId ? `Calendar event created (${calendarEventId})` : "Schedule saved locally",
    durationMs: Date.now() - start
  });
  return schedule;
}
async function syncGoogleCalendarEventsForUser(params) {
  const events = await listGoogleCalendarEvents({
    accessToken: params.googleAccessToken
  });
  return dbStore.replaceGoogleCalendarEvents(
    params.userId,
    events.map((ev) => ({
      googleEventId: ev.id,
      summary: ev.summary,
      startIso: ev.startIso,
      endIso: ev.endIso,
      location: ev.location,
      htmlLink: ev.htmlLink,
      source: "google_calendar"
    }))
  );
}
async function runMultiAgentCommandOrchestrator(params) {
  const crewRunId = `crew_${crypto2.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const stepsExecuted = [];
  const intentResponse = await withRetry(
    () => ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Interpret this career assistant command (may be in English or Tamil).
Command: "${params.command}"

Candidate has resume uploaded: ${Boolean(tables.latestResume)}
Candidate skills: ${tables.skills.map((s) => s.name).join(", ") || "None yet"}
Discovered jobs count: ${tables.jobs.length}
Applications count: ${tables.applications.length}
Pending interview invitations: ${tables.invitations.filter((i) => i.status !== "scheduled").length}
Upcoming interviews: ${tables.schedules.filter((s) => s.status === "upcoming").length}`,
      config: {
        systemInstruction: 'You are Agent 6: Notification and Career Assistant Agent. Classify the user command into one intent: discover_companies, compare_skills, prepare_applications, check_applications, check_emails, schedule_interview, show_interviews, interview_reminders, or general_career_qa. Detect language ("en" or "ta").',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING },
            searchQuery: { type: Type.STRING },
            roleType: { type: Type.STRING },
            location: { type: Type.STRING }
          },
          required: ["intent", "detectedLanguage"]
        }
      }
    })
  );
  const parsedIntent = extractJsonFromText(intentResponse.text, {
    intent: "general_career_qa",
    detectedLanguage: "en"
  });
  const detectedLanguage = parsedIntent.detectedLanguage === "ta" ? "ta" : "en";
  const intent = parsedIntent.intent || "general_career_qa";
  let contextSummary = "";
  let suggestedTab = "assistant";
  let dataChanged = false;
  try {
    if (intent === "discover_companies") {
      suggestedTab = "jobs";
      const query = parsedIntent.searchQuery || params.command;
      const roleType = ["internship", "full_time", "contract"].includes(parsedIntent.roleType) ? parsedIntent.roleType : "any";
      const disc = await runCompanyDiscoveryAgent({
        userId: params.userId,
        crewRunId,
        query,
        roleType,
        location: parsedIntent.location
      });
      stepsExecuted.push(disc.log);
      dataChanged = true;
      if (tables.skills.length > 0 && disc.jobs.length > 0) {
        const match = await runSkillMatchingAgent({
          userId: params.userId,
          crewRunId,
          jobIds: disc.jobs.map((j) => j.id)
        });
        stepsExecuted.push(match.log);
        contextSummary = `Discovered ${disc.companies.length} companies and ranked ${match.updatedJobs.length} roles. Top matches: ${match.updatedJobs.slice(0, 3).map((j) => `${j.companyName} (${j.title}: ${j.compatibilityScore}% match)`).join("; ")}.`;
      } else {
        contextSummary = `Discovered ${disc.companies.length} companies and ${disc.jobs.length} roles: ${disc.jobs.slice(0, 3).map((j) => `${j.companyName} \u2014 ${j.title}`).join("; ")}.`;
      }
    } else if (intent === "compare_skills") {
      suggestedTab = "companies";
      if (tables.jobs.length > 0) {
        const match = await runSkillMatchingAgent({ userId: params.userId, crewRunId });
        stepsExecuted.push(match.log);
        dataChanged = true;
        contextSummary = `Ranked ${match.updatedJobs.length} companies against your skills: ${match.updatedJobs.slice(0, 4).map((j) => `${j.companyName}: ${j.compatibilityScore}% (matched: ${j.matchedSkills.join(", ")})`).join(" | ")}.`;
      } else {
        contextSummary = "No companies discovered yet. Ask me to find internships or jobs first.";
      }
    } else if (intent === "prepare_applications") {
      suggestedTab = "applications";
      if (!tables.latestResume) {
        contextSummary = "Please upload your resume first in the Resume Analyzer tab so I can tailor real applications without inventing experience.";
      } else if (tables.jobs.length === 0) {
        const disc = await runCompanyDiscoveryAgent({
          userId: params.userId,
          crewRunId,
          query: tables.profile?.targetRoles?.[0] || "Software Developer Intern",
          roleType: "internship"
        });
        stepsExecuted.push(disc.log);
        const match = await runSkillMatchingAgent({
          userId: params.userId,
          crewRunId,
          jobIds: disc.jobs.map((j) => j.id)
        });
        stepsExecuted.push(match.log);
        const topJob = match.updatedJobs[0];
        if (topJob) {
          const prep = await runApplicationPreparationAgent({
            userId: params.userId,
            crewRunId,
            jobId: topJob.id
          });
          stepsExecuted.push(prep.log);
          dataChanged = true;
          contextSummary = `Prepared application draft for ${topJob.companyName} (${topJob.title}, ${topJob.compatibilityScore}% match). Awaiting your explicit approval in Application Tracker before sending.`;
        }
      } else {
        const topJobs = tables.jobs.slice(0, 2);
        const draftedNames = [];
        for (const j of topJobs) {
          const prep = await runApplicationPreparationAgent({
            userId: params.userId,
            crewRunId,
            jobId: j.id
          });
          stepsExecuted.push(prep.log);
          draftedNames.push(`${j.companyName} (${j.title})`);
        }
        dataChanged = true;
        contextSummary = `Prepared ${draftedNames.length} application drafts (${draftedNames.join(", ")}). Review and approve them in Application Tracker before submission.`;
      }
    } else if (intent === "check_applications") {
      suggestedTab = "applications";
      contextSummary = tables.applications.length === 0 ? "You have 0 applications tracked yet." : `You have ${tables.applications.length} applications: ${tables.applications.slice(0, 5).map((a) => `${a.companyName} (${a.jobTitle}): ${a.status.replace(/_/g, " ")}`).join("; ")}.`;
    } else if (intent === "check_emails") {
      suggestedTab = "emails";
      if (!params.googleAccessToken) {
        contextSummary = "Gmail is not connected yet. Sign in with Google to scan your inbox for real company responses.";
      } else {
        const sync = await runEmailSyncAndClassificationAgent({
          userId: params.userId,
          crewRunId,
          googleAccessToken: params.googleAccessToken
        });
        stepsExecuted.push(sync.log);
        dataChanged = true;
        const replies = sync.processedEmails.filter((e) => e.classification !== "other");
        contextSummary = replies.length === 0 ? `Scanned ${sync.processedEmails.length} recent inbox messages; no new recruitment replies found.` : `Found ${replies.length} company responses: ${replies.map((r) => `${r.companyName || r.fromName} (${r.classification.replace(/_/g, " ")})`).join(", ")}. Extracted ${sync.createdInvitations.length} interview invitations.`;
      }
    } else if (intent === "schedule_interview") {
      suggestedTab = "interviews";
      const pendingInv = tables.invitations.find(
        (i) => i.status === "slot_selected_pending_confirm" || i.status === "pending_review"
      );
      if (!pendingInv) {
        contextSummary = "No pending interview invitations found. Sync Gmail or paste an invitation email in Email Responses.";
      } else if (pendingInv.recommendedSlot && tables.preferences.autoSchedulePreApproved) {
        const booked = await confirmInterviewSlot({
          userId: params.userId,
          invitationId: pendingInv.id,
          slotStartIso: pendingInv.recommendedSlot.startIso,
          slotEndIso: pendingInv.recommendedSlot.endIso,
          googleAccessToken: params.googleAccessToken,
          sendReplyEmail: Boolean(params.googleAccessToken && pendingInv.recipientEmail)
        });
        dataChanged = true;
        contextSummary = `Auto-scheduled interview with ${booked.companyName} (${booked.jobTitle}) at ${pendingInv.recommendedSlot.label} per your pre-approved rules.`;
      } else if (pendingInv.recommendedSlot) {
        contextSummary = `Best conflict-free slot for ${pendingInv.companyName} (${pendingInv.jobTitle}) is ${pendingInv.recommendedSlot.label}. Please confirm it in Interview Scheduler (or enable Pre-Approved Auto-Scheduling in Settings).`;
      } else {
        contextSummary = pendingInv.alternativeRecommendation || `All offered slots for ${pendingInv.companyName} conflict with your calendar.`;
      }
    } else if (intent === "show_interviews" || intent === "interview_reminders") {
      suggestedTab = "interviews";
      const upcoming = tables.schedules.filter((s) => s.status === "upcoming");
      if (upcoming.length === 0) {
        contextSummary = "You have no upcoming interviews scheduled.";
      } else {
        const details = upcoming.map((s) => {
          const when = new Intl.DateTimeFormat("en-IN", {
            timeZone: s.timezone || "Asia/Kolkata",
            dateStyle: "medium",
            timeStyle: "short"
          }).format(new Date(s.startTimeIso));
          return `${s.companyName} (${s.jobTitle}) on ${when} [${s.interviewType}]`;
        }).join("; ");
        contextSummary = `Upcoming interviews (${upcoming.length}): ${details}.`;
        if (intent === "interview_reminders") {
          dbStore.addNotification(params.userId, {
            type: "interview_reminder",
            title: "Interview Reminder",
            message: contextSummary,
            relatedEntityId: upcoming[0].id
          });
          dataChanged = true;
        }
      }
    } else {
      suggestedTab = "assistant";
      contextSummary = `Resume uploaded: ${tables.latestResume?.fileName || "None"}. Skills: ${tables.skills.map((s) => s.name).join(", ") || "None"}. Jobs discovered: ${tables.jobs.length}. Applications: ${tables.applications.length}. Upcoming interviews: ${tables.schedules.filter((s) => s.status === "upcoming").length}.`;
    }
    const replyGen = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `User command: "${params.command}"
Target response language: ${detectedLanguage === "ta" ? "Tamil (clear natural Tamil, keeping technical terms like Python, React, Gmail, Google Calendar in English)" : "English"}
Real execution facts (use ONLY these facts, never invent):
${contextSummary}`,
        config: {
          systemInstruction: "You are CareerPilot AI Career Assistant. Give a concise, helpful, factual answer (2-4 sentences) suitable for both reading and voice playback.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
        }
      })
    );
    const assistantReply = replyGen.text?.trim() || contextSummary;
    const assistantLog = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Notification & Assistant Agent",
      taskName: `Orchestrate command (${intent})`,
      status: "completed",
      inputSummary: params.command.slice(0, 120),
      outputSummary: assistantReply.slice(0, 160),
      durationMs: Date.now() - start
    });
    stepsExecuted.push(assistantLog);
    return {
      crewRunId,
      intent,
      detectedLanguage,
      assistantReply,
      stepsExecuted,
      suggestedTab,
      dataChanged
    };
  } catch (error) {
    const failLog = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: "Notification & Assistant Agent",
      taskName: `Orchestrate command (${intent})`,
      status: "failed",
      inputSummary: params.command.slice(0, 120),
      outputSummary: "Orchestration failed",
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error)
    });
    stepsExecuted.push(failLog);
    throw error;
  }
}

// server/routes/api.ts
var idTokenCache = /* @__PURE__ */ new Map();
async function verifyFirebaseIdToken(idToken) {
  const cached = idTokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebase_applet_config_default.apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken })
    }
  );
  if (!res.ok) {
    throw new Error("Invalid or expired Google Sign-In session.");
  }
  const data = await res.json();
  const fbUser = data.users?.[0];
  if (!fbUser?.localId) {
    throw new Error("Could not resolve signed-in user identity.");
  }
  const entry = {
    uid: fbUser.localId,
    email: fbUser.email || "",
    displayName: fbUser.displayName || fbUser.email || "Google User",
    photoUrl: fbUser.photoUrl || null,
    expiresAt: Date.now() + 5 * 60 * 1e3
  };
  idTokenCache.set(idToken, entry);
  return entry;
}
async function resolveSessionMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const googleTokenHeader = req.headers["x-google-access-token"];
    req.googleAccessToken = typeof googleTokenHeader === "string" && googleTokenHeader.trim().length > 10 ? googleTokenHeader.trim() : null;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      const idToken = authHeader.slice("Bearer ".length).trim();
      const verified = await verifyFirebaseIdToken(idToken);
      req.appUser = dbStore.getOrCreateUser({
        uid: verified.uid,
        email: verified.email,
        displayName: verified.displayName,
        photoUrl: verified.photoUrl,
        authProvider: "google"
      });
      return next();
    }
    const sessionId = req.headers["x-workspace-session"];
    if (typeof sessionId === "string" && /^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
      req.appUser = dbStore.getOrCreateUser({
        uid: `local_${sessionId}`,
        email: "",
        displayName: "Workspace Candidate",
        photoUrl: null,
        authProvider: "local"
      });
      return next();
    }
    return res.status(401).json({
      error: "Authentication or active workspace session required."
    });
  } catch (err) {
    return res.status(401).json({
      error: err?.message || "Session verification failed."
    });
  }
}
var apiRouter = Router();
apiRouter.get("/health", (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    ),
    timestamp: (/* @__PURE__ */ new Date()).toISOString()
  });
});
apiRouter.use(resolveSessionMiddleware);
apiRouter.get("/dashboard", (req, res) => {
  const snapshot = dbStore.getDashboardSnapshot(req.appUser);
  res.json(snapshot);
});
apiRouter.post("/resumes/analyze", async (req, res) => {
  try {
    const { fileName, mimeType, base64Data, plainText } = req.body ?? {};
    if (!fileName || typeof fileName !== "string") {
      return res.status(400).json({ error: "fileName is required." });
    }
    const rawText = await extractResumeRawText({
      fileName,
      mimeType: typeof mimeType === "string" ? mimeType : "text/plain",
      base64Data: typeof base64Data === "string" ? base64Data : void 0,
      plainText: typeof plainText === "string" ? plainText : void 0
    });
    const result = await runResumeAnalyzerAgent({
      userId: req.appUser.id,
      fileName,
      mimeType: typeof mimeType === "string" ? mimeType : "text/plain",
      rawText
    });
    res.json({
      resume: result.resume,
      profile: result.profile,
      skills: result.skills,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to analyze resume." });
  }
});
apiRouter.post("/agents/discover", async (req, res) => {
  try {
    const { query, roleType, location, workMode } = req.body ?? {};
    const searchQuery = typeof query === "string" && query.trim().length > 0 ? query.trim() : "software engineering internships and developer jobs";
    const crewRunId = `crew_${crypto3.randomUUID().slice(0, 8)}`;
    const discovery = await runCompanyDiscoveryAgent({
      userId: req.appUser.id,
      crewRunId,
      query: searchQuery,
      roleType,
      location,
      workMode
    });
    const matching = await runSkillMatchingAgent({
      userId: req.appUser.id,
      crewRunId,
      jobIds: discovery.jobs.map((j) => j.id)
    });
    res.json({
      crewRunId,
      companies: discovery.companies,
      jobs: matching.updatedJobs,
      sourceRefs: discovery.sourceRefs,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Company discovery failed." });
  }
});
apiRouter.post("/agents/match", async (req, res) => {
  try {
    const { jobIds } = req.body ?? {};
    const result = await runSkillMatchingAgent({
      userId: req.appUser.id,
      jobIds: Array.isArray(jobIds) ? jobIds : void 0
    });
    res.json({
      updatedJobs: result.updatedJobs,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Skill matching failed." });
  }
});
apiRouter.post("/applications/prepare", async (req, res) => {
  try {
    const { jobId, recipientEmail } = req.body ?? {};
    if (!jobId || typeof jobId !== "string") {
      return res.status(400).json({ error: "jobId is required." });
    }
    const result = await runApplicationPreparationAgent({
      userId: req.appUser.id,
      jobId,
      recipientEmail: typeof recipientEmail === "string" ? recipientEmail : null
    });
    res.json({
      application: result.application,
      duplicate: result.duplicate,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to prepare application." });
  }
});
apiRouter.post("/applications/:id/submit", async (req, res) => {
  try {
    const { recipientEmail, emailSubject, emailBody, deliveryMode } = req.body ?? {};
    const updated = await submitApprovedApplication({
      userId: req.appUser.id,
      applicationId: req.params.id,
      googleAccessToken: req.googleAccessToken,
      recipientEmailOverride: recipientEmail,
      emailSubjectOverride: emailSubject,
      emailBodyOverride: emailBody,
      deliveryMode: deliveryMode === "gmail" ? "gmail" : "portal_confirmed"
    });
    res.json({
      application: updated,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || "Failed to submit application." });
  }
});
apiRouter.patch("/applications/:id", (req, res) => {
  const { status, recipientEmail } = req.body ?? {};
  const updated = dbStore.updateApplication(req.appUser.id, req.params.id, {
    ...status ? { status } : {},
    ...recipientEmail !== void 0 ? { recipientEmail } : {}
  });
  if (!updated) {
    return res.status(404).json({ error: "Application not found." });
  }
  res.json({
    application: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser)
  });
});
apiRouter.post("/emails/sync", async (req, res) => {
  try {
    const result = await runEmailSyncAndClassificationAgent({
      userId: req.appUser.id,
      googleAccessToken: req.googleAccessToken
    });
    res.json({
      processedCount: result.processedEmails.length,
      invitationsExtracted: result.createdInvitations.length,
      autoScheduledCount: result.autoScheduled.length,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || "Gmail sync failed." });
  }
});
apiRouter.post("/emails/analyze-text", async (req, res) => {
  try {
    const { fromName, fromEmail, subject, bodyText } = req.body ?? {};
    if (!subject || !bodyText) {
      return res.status(400).json({ error: "Subject and email body are required." });
    }
    const result = await runEmailSyncAndClassificationAgent({
      userId: req.appUser.id,
      googleAccessToken: req.googleAccessToken,
      manualEmailInput: {
        fromName: String(fromName || "Hiring Team"),
        fromEmail: String(fromEmail || ""),
        subject: String(subject),
        bodyText: String(bodyText)
      }
    });
    res.json({
      processedEmails: result.processedEmails,
      createdInvitations: result.createdInvitations,
      autoScheduled: result.autoScheduled,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to analyze email text." });
  }
});
apiRouter.post("/interviews/confirm", async (req, res) => {
  try {
    const { invitationId, slotStartIso, slotEndIso, interviewRound, sendReplyEmail } = req.body ?? {};
    if (!invitationId || !slotStartIso || !slotEndIso) {
      return res.status(400).json({ error: "invitationId, slotStartIso, and slotEndIso are required." });
    }
    const schedule = await confirmInterviewSlot({
      userId: req.appUser.id,
      invitationId,
      slotStartIso,
      slotEndIso,
      interviewRound,
      googleAccessToken: req.googleAccessToken,
      sendReplyEmail: Boolean(sendReplyEmail)
    });
    res.json({
      schedule,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || "Failed to confirm interview slot." });
  }
});
apiRouter.patch("/interviews/schedules/:id", (req, res) => {
  const { status } = req.body ?? {};
  const updated = dbStore.updateInterviewSchedule(req.appUser.id, req.params.id, { status });
  if (!updated) return res.status(404).json({ error: "Interview schedule not found." });
  res.json({
    schedule: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser)
  });
});
apiRouter.post("/calendar/sync", async (req, res) => {
  try {
    if (!req.googleAccessToken) {
      return res.status(401).json({
        error: "Google Sign-In with Calendar permission is required to sync Google Calendar."
      });
    }
    const events = await syncGoogleCalendarEventsForUser({
      userId: req.appUser.id,
      googleAccessToken: req.googleAccessToken
    });
    res.json({
      eventsCount: events.length,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(400).json({ error: err?.message || "Failed to sync Google Calendar." });
  }
});
apiRouter.post("/assistant/command", async (req, res) => {
  try {
    const { command } = req.body ?? {};
    if (!command || typeof command !== "string" || command.trim().length === 0) {
      return res.status(400).json({ error: "Command text is required." });
    }
    const result = await runMultiAgentCommandOrchestrator({
      userId: req.appUser.id,
      command: command.trim(),
      googleAccessToken: req.googleAccessToken
    });
    res.json({
      ...result,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Assistant command failed." });
  }
});
apiRouter.post("/notifications/daily-summary", async (req, res) => {
  try {
    const tables = dbStore.getUserTables(req.appUser.id);
    const ai = getGeminiClient();
    const response = await withRetry(
      () => ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generate a concise 2-sentence daily career automation summary strictly from these real stats:
- Discovered companies: ${tables.companies.length}
- Ranked jobs: ${tables.jobs.length}
- Total applications: ${tables.applications.length}
- Pending approvals: ${tables.applications.filter((a) => a.status === "draft_pending_approval").length}
- Pending interview invitations: ${tables.invitations.filter((i) => i.status !== "scheduled").length}
- Upcoming interviews: ${tables.schedules.filter((s) => s.status === "upcoming").length}`
      })
    );
    const message = response.text?.trim() || `You have ${tables.applications.length} tracked applications and ${tables.schedules.filter((s) => s.status === "upcoming").length} upcoming interviews.`;
    const notification = dbStore.addNotification(req.appUser.id, {
      type: "interview_reminder",
      title: "Daily Career Pipeline Summary",
      message,
      relatedEntityId: null
    });
    res.json({
      notification,
      snapshot: dbStore.getDashboardSnapshot(req.appUser)
    });
  } catch (err) {
    res.status(500).json({ error: err?.message || "Failed to generate daily summary." });
  }
});
apiRouter.post("/notifications/read", (req, res) => {
  const { notificationId } = req.body ?? {};
  dbStore.markNotificationRead(req.appUser.id, notificationId);
  res.json({ snapshot: dbStore.getDashboardSnapshot(req.appUser) });
});
apiRouter.put("/preferences", (req, res) => {
  const {
    timezone,
    preferredDays,
    windowStartHour,
    windowEndHour,
    minNoticeHours,
    autoSchedulePreApproved,
    voiceResponsesEnabled,
    preferredLanguage
  } = req.body ?? {};
  const updated = dbStore.updatePreferences(req.appUser.id, {
    ...typeof timezone === "string" ? { timezone } : {},
    ...Array.isArray(preferredDays) ? { preferredDays: preferredDays.map(String) } : {},
    ...typeof windowStartHour === "string" ? { windowStartHour } : {},
    ...typeof windowEndHour === "string" ? { windowEndHour } : {},
    ...typeof minNoticeHours === "number" ? { minNoticeHours: Math.max(1, Math.min(168, minNoticeHours)) } : {},
    ...typeof autoSchedulePreApproved === "boolean" ? { autoSchedulePreApproved } : {},
    ...typeof voiceResponsesEnabled === "boolean" ? { voiceResponsesEnabled } : {},
    ...preferredLanguage === "en" || preferredLanguage === "ta" || preferredLanguage === "auto" ? { preferredLanguage } : {}
  });
  res.json({
    preferences: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser)
  });
});

// server.ts
async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3e3;
  app.use(express.json({ limit: "15mb" }));
  app.use("/api", apiRouter);
  if (process.env.NODE_ENV === "production") {
    const distPath = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CareerPilot AI server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
