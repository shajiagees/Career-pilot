import { Router, type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };
import { dbStore } from '../db/store.ts';
import { extractResumeRawText } from '../services/resumeParser.ts';
import {
  confirmInterviewSlot,
  runApplicationPreparationAgent,
  runCompanyDiscoveryAgent,
  runEmailSyncAndClassificationAgent,
  runMultiAgentCommandOrchestrator,
  runResumeAnalyzerAgent,
  runSkillMatchingAgent,
  submitApprovedApplication,
  syncGoogleCalendarEventsForUser,
} from '../agents/crewEngine.ts';
import { GEMINI_MODEL, getGeminiClient, withRetry } from '../services/geminiClient.ts';
import type { UserRecord } from '../../src/types/career.ts';

interface VerifiedTokenCacheEntry {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  expiresAt: number;
}

const idTokenCache = new Map<string, VerifiedTokenCacheEntry>();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedTokenCacheEntry> {
  const cached = idTokenCache.get(idToken);
  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebaseConfig.apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!res.ok) {
    throw new Error('Invalid or expired Google Sign-In session.');
  }

  const data = (await res.json()) as { users?: any[] };
  const fbUser = data.users?.[0];
  if (!fbUser?.localId) {
    throw new Error('Could not resolve signed-in user identity.');
  }

  const entry: VerifiedTokenCacheEntry = {
    uid: fbUser.localId,
    email: fbUser.email || '',
    displayName: fbUser.displayName || fbUser.email || 'Google User',
    photoUrl: fbUser.photoUrl || null,
    expiresAt: Date.now() + 5 * 60 * 1000,
  };
  idTokenCache.set(idToken, entry);
  return entry;
}

interface AuthedRequest extends Request {
  appUser?: UserRecord;
  googleAccessToken?: string | null;
}

async function resolveSessionMiddleware(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    const googleTokenHeader = req.headers['x-google-access-token'];
    req.googleAccessToken =
      typeof googleTokenHeader === 'string' && googleTokenHeader.trim().length > 10
        ? googleTokenHeader.trim()
        : null;

    if (authHeader && authHeader.startsWith('Bearer ')) {
      const idToken = authHeader.slice('Bearer '.length).trim();
      const verified = await verifyFirebaseIdToken(idToken);
      req.appUser = dbStore.getOrCreateUser({
        uid: verified.uid,
        email: verified.email,
        displayName: verified.displayName,
        photoUrl: verified.photoUrl,
        authProvider: 'google',
      });
      return next();
    }

    const sessionId = req.headers['x-workspace-session'];
    if (typeof sessionId === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(sessionId)) {
      req.appUser = dbStore.getOrCreateUser({
        uid: `local_${sessionId}`,
        email: '',
        displayName: 'Workspace Candidate',
        photoUrl: null,
        authProvider: 'local',
      });
      return next();
    }

    return res.status(401).json({
      error: 'Authentication or active workspace session required.',
    });
  } catch (err: any) {
    return res.status(401).json({
      error: err?.message || 'Session verification failed.',
    });
  }
}

export const apiRouter = Router();

apiRouter.get('/health', (_req, res) => {
  res.json({
    ok: true,
    geminiConfigured: Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ),
    timestamp: new Date().toISOString(),
  });
});

apiRouter.use(resolveSessionMiddleware);

// 1. Full Dashboard Snapshot
apiRouter.get('/dashboard', (req: AuthedRequest, res: Response) => {
  const snapshot = dbStore.getDashboardSnapshot(req.appUser!);
  res.json(snapshot);
});

// 2. Resume Upload & Agent 1 Analysis
apiRouter.post('/resumes/analyze', async (req: AuthedRequest, res: Response) => {
  try {
    const { fileName, mimeType, base64Data, plainText } = req.body ?? {};
    if (!fileName || typeof fileName !== 'string') {
      return res.status(400).json({ error: 'fileName is required.' });
    }
    const rawText = await extractResumeRawText({
      fileName,
      mimeType: typeof mimeType === 'string' ? mimeType : 'text/plain',
      base64Data: typeof base64Data === 'string' ? base64Data : undefined,
      plainText: typeof plainText === 'string' ? plainText : undefined,
    });

    const result = await runResumeAnalyzerAgent({
      userId: req.appUser!.id,
      fileName,
      mimeType: typeof mimeType === 'string' ? mimeType : 'text/plain',
      rawText,
    });

    res.json({
      resume: result.resume,
      profile: result.profile,
      skills: result.skills,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to analyze resume.' });
  }
});

// 3. Company Discovery (Agent 2) + Automatic Skill Matching (Agent 3)
apiRouter.post('/agents/discover', async (req: AuthedRequest, res: Response) => {
  try {
    const { query, roleType, location, workMode } = req.body ?? {};
    const searchQuery =
      typeof query === 'string' && query.trim().length > 0
        ? query.trim()
        : 'software engineering internships and developer jobs';
    const crewRunId = `crew_${crypto.randomUUID().slice(0, 8)}`;

    const discovery = await runCompanyDiscoveryAgent({
      userId: req.appUser!.id,
      crewRunId,
      query: searchQuery,
      roleType,
      location,
      workMode,
    });

    const matching = await runSkillMatchingAgent({
      userId: req.appUser!.id,
      crewRunId,
      jobIds: discovery.jobs.map((j) => j.id),
    });

    res.json({
      crewRunId,
      companies: discovery.companies,
      jobs: matching.updatedJobs,
      sourceRefs: discovery.sourceRefs,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Company discovery failed.' });
  }
});

// 4. Re-run Skill Matching Agent (Agent 3)
apiRouter.post('/agents/match', async (req: AuthedRequest, res: Response) => {
  try {
    const { jobIds } = req.body ?? {};
    const result = await runSkillMatchingAgent({
      userId: req.appUser!.id,
      jobIds: Array.isArray(jobIds) ? jobIds : undefined,
    });
    res.json({
      updatedJobs: result.updatedJobs,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Skill matching failed.' });
  }
});

// 5. Prepare Application Draft (Agent 4)
apiRouter.post('/applications/prepare', async (req: AuthedRequest, res: Response) => {
  try {
    const { jobId, recipientEmail } = req.body ?? {};
    if (!jobId || typeof jobId !== 'string') {
      return res.status(400).json({ error: 'jobId is required.' });
    }
    const result = await runApplicationPreparationAgent({
      userId: req.appUser!.id,
      jobId,
      recipientEmail: typeof recipientEmail === 'string' ? recipientEmail : null,
    });
    res.json({
      application: result.application,
      duplicate: result.duplicate,
      log: result.log,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to prepare application.' });
  }
});

// 6. Explicitly Approve & Submit Application (Agent 4)
apiRouter.post('/applications/:id/submit', async (req: AuthedRequest, res: Response) => {
  try {
    const { recipientEmail, emailSubject, emailBody, deliveryMode } = req.body ?? {};
    const updated = await submitApprovedApplication({
      userId: req.appUser!.id,
      applicationId: req.params.id,
      googleAccessToken: req.googleAccessToken,
      recipientEmailOverride: recipientEmail,
      emailSubjectOverride: emailSubject,
      emailBodyOverride: emailBody,
      deliveryMode: deliveryMode === 'gmail' ? 'gmail' : 'portal_confirmed',
    });
    res.json({
      application: updated,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to submit application.' });
  }
});

// 7. Update Application Status manually
apiRouter.patch('/applications/:id', (req: AuthedRequest, res: Response) => {
  const { status, recipientEmail } = req.body ?? {};
  const updated = dbStore.updateApplication(req.appUser!.id, req.params.id, {
    ...(status ? { status } : {}),
    ...(recipientEmail !== undefined ? { recipientEmail } : {}),
  });
  if (!updated) {
    return res.status(404).json({ error: 'Application not found.' });
  }
  res.json({
    application: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser!),
  });
});

// 8. Sync Gmail Inbox & Classify Responses + Extract Interviews (Agent 5)
apiRouter.post('/emails/sync', async (req: AuthedRequest, res: Response) => {
  try {
    const result = await runEmailSyncAndClassificationAgent({
      userId: req.appUser!.id,
      googleAccessToken: req.googleAccessToken,
    });
    res.json({
      processedCount: result.processedEmails.length,
      invitationsExtracted: result.createdInvitations.length,
      autoScheduledCount: result.autoScheduled.length,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Gmail sync failed.' });
  }
});

// 9. Analyze Pasted Email Text (Agent 5 manual parser)
apiRouter.post('/emails/analyze-text', async (req: AuthedRequest, res: Response) => {
  try {
    const { fromName, fromEmail, subject, bodyText } = req.body ?? {};
    if (!subject || !bodyText) {
      return res.status(400).json({ error: 'Subject and email body are required.' });
    }
    const result = await runEmailSyncAndClassificationAgent({
      userId: req.appUser!.id,
      googleAccessToken: req.googleAccessToken,
      manualEmailInput: {
        fromName: String(fromName || 'Hiring Team'),
        fromEmail: String(fromEmail || ''),
        subject: String(subject),
        bodyText: String(bodyText),
      },
    });
    res.json({
      processedEmails: result.processedEmails,
      createdInvitations: result.createdInvitations,
      autoScheduled: result.autoScheduled,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to analyze email text.' });
  }
});

// 10. Confirm Interview Slot & Create Google Calendar Event (Agent 5)
apiRouter.post('/interviews/confirm', async (req: AuthedRequest, res: Response) => {
  try {
    const { invitationId, slotStartIso, slotEndIso, interviewRound, sendReplyEmail } =
      req.body ?? {};
    if (!invitationId || !slotStartIso || !slotEndIso) {
      return res.status(400).json({ error: 'invitationId, slotStartIso, and slotEndIso are required.' });
    }
    const schedule = await confirmInterviewSlot({
      userId: req.appUser!.id,
      invitationId,
      slotStartIso,
      slotEndIso,
      interviewRound,
      googleAccessToken: req.googleAccessToken,
      sendReplyEmail: Boolean(sendReplyEmail),
    });
    res.json({
      schedule,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to confirm interview slot.' });
  }
});

// 11. Update Interview Schedule Status (completed, reschedule_requested, cancelled)
apiRouter.patch('/interviews/schedules/:id', (req: AuthedRequest, res: Response) => {
  const { status } = req.body ?? {};
  const updated = dbStore.updateInterviewSchedule(req.appUser!.id, req.params.id, { status });
  if (!updated) return res.status(404).json({ error: 'Interview schedule not found.' });
  res.json({
    schedule: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser!),
  });
});

// 12. Sync Google Calendar Events
apiRouter.post('/calendar/sync', async (req: AuthedRequest, res: Response) => {
  try {
    if (!req.googleAccessToken) {
      return res.status(401).json({
        error: 'Google Sign-In with Calendar permission is required to sync Google Calendar.',
      });
    }
    const events = await syncGoogleCalendarEventsForUser({
      userId: req.appUser!.id,
      googleAccessToken: req.googleAccessToken,
    });
    res.json({
      eventsCount: events.length,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Failed to sync Google Calendar.' });
  }
});

// 13. Multi-Agent Voice / Text Command Orchestrator (Agent 6 -> Crew)
apiRouter.post('/assistant/command', async (req: AuthedRequest, res: Response) => {
  try {
    const { command } = req.body ?? {};
    if (!command || typeof command !== 'string' || command.trim().length === 0) {
      return res.status(400).json({ error: 'Command text is required.' });
    }
    const result = await runMultiAgentCommandOrchestrator({
      userId: req.appUser!.id,
      command: command.trim(),
      googleAccessToken: req.googleAccessToken,
    });
    res.json({
      ...result,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Assistant command failed.' });
  }
});

// 14. Daily Summary Notification Generator (Agent 6)
apiRouter.post('/notifications/daily-summary', async (req: AuthedRequest, res: Response) => {
  try {
    const tables = dbStore.getUserTables(req.appUser!.id);
    const ai = getGeminiClient();
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Generate a concise 2-sentence daily career automation summary strictly from these real stats:
- Discovered companies: ${tables.companies.length}
- Ranked jobs: ${tables.jobs.length}
- Total applications: ${tables.applications.length}
- Pending approvals: ${tables.applications.filter((a) => a.status === 'draft_pending_approval').length}
- Pending interview invitations: ${tables.invitations.filter((i) => i.status !== 'scheduled').length}
- Upcoming interviews: ${tables.schedules.filter((s) => s.status === 'upcoming').length}`,
      })
    );
    const message =
      response.text?.trim() ||
      `You have ${tables.applications.length} tracked applications and ${tables.schedules.filter((s) => s.status === 'upcoming').length} upcoming interviews.`;

    const notification = dbStore.addNotification(req.appUser!.id, {
      type: 'interview_reminder',
      title: 'Daily Career Pipeline Summary',
      message,
      relatedEntityId: null,
    });
    res.json({
      notification,
      snapshot: dbStore.getDashboardSnapshot(req.appUser!),
    });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Failed to generate daily summary.' });
  }
});

// 15. Mark Notification Read
apiRouter.post('/notifications/read', (req: AuthedRequest, res: Response) => {
  const { notificationId } = req.body ?? {};
  dbStore.markNotificationRead(req.appUser!.id, notificationId);
  res.json({ snapshot: dbStore.getDashboardSnapshot(req.appUser!) });
});

// 16. Update User Preferences (Timezone, Preferred Days/Hours, Auto-schedule Opt-in)
apiRouter.put('/preferences', (req: AuthedRequest, res: Response) => {
  const {
    timezone,
    preferredDays,
    windowStartHour,
    windowEndHour,
    minNoticeHours,
    autoSchedulePreApproved,
    voiceResponsesEnabled,
    preferredLanguage,
  } = req.body ?? {};

  const updated = dbStore.updatePreferences(req.appUser!.id, {
    ...(typeof timezone === 'string' ? { timezone } : {}),
    ...(Array.isArray(preferredDays) ? { preferredDays: preferredDays.map(String) } : {}),
    ...(typeof windowStartHour === 'string' ? { windowStartHour } : {}),
    ...(typeof windowEndHour === 'string' ? { windowEndHour } : {}),
    ...(typeof minNoticeHours === 'number'
      ? { minNoticeHours: Math.max(1, Math.min(168, minNoticeHours)) }
      : {}),
    ...(typeof autoSchedulePreApproved === 'boolean' ? { autoSchedulePreApproved } : {}),
    ...(typeof voiceResponsesEnabled === 'boolean' ? { voiceResponsesEnabled } : {}),
    ...(preferredLanguage === 'en' || preferredLanguage === 'ta' || preferredLanguage === 'auto'
      ? { preferredLanguage }
      : {}),
  });

  res.json({
    preferences: updated,
    snapshot: dbStore.getDashboardSnapshot(req.appUser!),
  });
});
