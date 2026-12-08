import test from 'node:test';
import assert from 'node:assert/strict';
import { scoreInterviewSlots } from '../server/agents/crewEngine.ts';
import { dbStore } from '../server/db/store.ts';
import type { UserPreferencesRecord } from '../src/types/career.ts';

const basePrefs: UserPreferencesRecord = {
  id: 'pref_test',
  userId: 'usr_test',
  timezone: 'Asia/Kolkata',
  preferredDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  windowStartHour: '10:00',
  windowEndHour: '17:00',
  minNoticeHours: 24,
  autoSchedulePreApproved: false,
  voiceResponsesEnabled: true,
  preferredLanguage: 'auto',
  updatedAt: new Date().toISOString(),
};

test('scoreInterviewSlots selects conflict-free slot matching Asia/Kolkata window', () => {
  const now = new Date('2026-12-01T04:00:00.000Z'); // 09:30 IST Tuesday
  const result = scoreInterviewSlots({
    now,
    preferences: basePrefs,
    busyPeriods: [
      {
        // Conflicts with Slot 1 (11:00-11:45 IST on Dec 3)
        start: '2026-12-03T05:30:00.000Z',
        end: '2026-12-03T06:15:00.000Z',
      },
    ],
    candidateSlots: [
      {
        startIso: '2026-12-03T05:30:00.000Z', // 11:00 IST Thu (busy)
        endIso: '2026-12-03T06:15:00.000Z',
      },
      {
        startIso: '2026-12-03T09:30:00.000Z', // 15:00 IST Thu (free & in window)
        endIso: '2026-12-03T10:15:00.000Z',
      },
      {
        startIso: '2026-12-05T09:30:00.000Z', // 15:00 IST Sat (free, outside preferred days)
        endIso: '2026-12-05T10:15:00.000Z',
      },
    ],
  });

  assert.equal(result.length, 3);
  assert.equal(result[0].startIso, '2026-12-03T09:30:00.000Z');
  assert.equal(result[0].hasCalendarConflict, false);
  assert.equal(result[0].fitsPreferences, true);
  assert.equal(result[0].score, 100);

  const busySlot = result.find((s) => s.startIso === '2026-12-03T05:30:00.000Z');
  assert.equal(busySlot?.hasCalendarConflict, true);
});

test('dbStore prevents duplicate applications for the same company and role', () => {
  const user = dbStore.getOrCreateUser({
    uid: `test_uid_${Date.now()}`,
    email: 'test@example.com',
    displayName: 'Test Candidate',
    photoUrl: null,
    authProvider: 'local',
  });

  const first = dbStore.createApplicationDraft(user.id, {
    jobId: 'job_1',
    companyId: 'cmp_1',
    resumeId: 'res_1',
    companyName: 'Acme Labs',
    jobTitle: 'Backend Intern',
    recipientEmail: 'jobs@acme.test',
    applyUrl: 'https://acme.test/careers',
    tailoredSummary: 'Summary',
    coverLetter: 'Cover letter',
    emailSubject: 'Application for Backend Intern',
    emailBody: 'Body',
    attachedResumeName: 'resume.pdf',
    status: 'draft_pending_approval',
    gmailMessageId: null,
    deliveryMethod: 'gmail',
    submittedAt: null,
  });
  assert.equal(first.duplicate, false);

  const second = dbStore.createApplicationDraft(user.id, {
    jobId: 'job_1',
    companyId: 'cmp_1',
    resumeId: 'res_1',
    companyName: 'Acme Labs',
    jobTitle: 'Backend Intern',
    recipientEmail: 'jobs@acme.test',
    applyUrl: 'https://acme.test/careers',
    tailoredSummary: 'Summary',
    coverLetter: 'Cover letter',
    emailSubject: 'Application for Backend Intern',
    emailBody: 'Body',
    attachedResumeName: 'resume.pdf',
    status: 'draft_pending_approval',
    gmailMessageId: null,
    deliveryMethod: 'gmail',
    submittedAt: null,
  });
  assert.equal(second.duplicate, true);
  assert.equal(second.application.id, first.application.id);
});
