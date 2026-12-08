import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  AgentExecutionLogRecord,
  ApplicationRecord,
  CalendarEventRecord,
  CandidateProfileRecord,
  CompanyRecord,
  DashboardSnapshot,
  EmailMessageRecord,
  ExtractedSkillRecord,
  InterviewInvitationRecord,
  InterviewScheduleRecord,
  JobListingRecord,
  JobRequirementRecord,
  NotificationRecord,
  ResumeRecord,
  UserPreferencesRecord,
  UserRecord,
} from '../../src/types/career.ts';

export interface DatabaseSchema {
  users: UserRecord[];
  candidateProfiles: CandidateProfileRecord[];
  resumes: ResumeRecord[];
  extractedSkills: ExtractedSkillRecord[];
  companies: CompanyRecord[];
  jobListings: JobListingRecord[];
  jobRequirements: JobRequirementRecord[];
  applications: ApplicationRecord[];
  emailMessages: EmailMessageRecord[];
  interviewInvitations: InterviewInvitationRecord[];
  interviewSchedules: InterviewScheduleRecord[];
  notifications: NotificationRecord[];
  agentExecutionLogs: AgentExecutionLogRecord[];
  userPreferences: UserPreferencesRecord[];
  calendarEvents: CalendarEventRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'career_agent_db.json');

function emptyDatabase(): DatabaseSchema {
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
    calendarEvents: [],
  };
}

class RelationalStore {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): DatabaseSchema {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(DB_FILE)) {
        const fresh = emptyDatabase();
        fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), 'utf-8');
        return fresh;
      }
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      return {
        ...emptyDatabase(),
        ...parsed,
      };
    } catch (error) {
      console.error('Failed to load store from disk, starting clean:', error);
      return emptyDatabase();
    }
  }

  private persist(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmpFile, DB_FILE);
    } catch (error) {
      console.error('Failed to persist store to disk:', error);
    }
  }

  public newId(prefix: string): string {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }

  public getOrCreateUser(input: {
    uid: string;
    email: string;
    displayName: string;
    photoUrl: string | null;
    authProvider: 'google' | 'local';
  }): UserRecord {
    const now = new Date().toISOString();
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

    const user: UserRecord = {
      id: this.newId('usr'),
      uid: input.uid,
      email: input.email,
      displayName: input.displayName,
      photoUrl: input.photoUrl,
      authProvider: input.authProvider,
      createdAt: now,
      updatedAt: now,
    };
    this.data.users.push(user);
    this.ensurePreferences(user.id);
    this.persist();
    return user;
  }

  public ensurePreferences(userId: string): UserPreferencesRecord {
    const existing = this.data.userPreferences.find((p) => p.userId === userId);
    if (existing) return existing;
    const prefs: UserPreferencesRecord = {
      id: this.newId('pref'),
      userId,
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
    this.data.userPreferences.push(prefs);
    this.persist();
    return prefs;
  }

  public updatePreferences(
    userId: string,
    patch: Partial<Omit<UserPreferencesRecord, 'id' | 'userId'>>
  ): UserPreferencesRecord {
    const prefs = this.ensurePreferences(userId);
    Object.assign(prefs, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return prefs;
  }

  public saveResumeAnalysis(params: {
    userId: string;
    fileName: string;
    mimeType: string;
    rawText: string;
    overallScore: number;
    missingSkills: string[];
    strengths: string[];
    improvementNotes: string[];
    profile: Omit<CandidateProfileRecord, 'id' | 'userId' | 'updatedAt'>;
    skills: Array<{
      name: string;
      category: ExtractedSkillRecord['category'];
      proficiency: ExtractedSkillRecord['proficiency'];
    }>;
  }): {
    resume: ResumeRecord;
    profile: CandidateProfileRecord;
    skills: ExtractedSkillRecord[];
  } {
    const now = new Date().toISOString();
    const resume: ResumeRecord = {
      id: this.newId('res'),
      userId: params.userId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      rawText: params.rawText,
      overallScore: params.overallScore,
      missingSkills: params.missingSkills,
      strengths: params.strengths,
      improvementNotes: params.improvementNotes,
      uploadedAt: now,
    };
    this.data.resumes.push(resume);

    const existingProfile = this.data.candidateProfiles.find((p) => p.userId === params.userId);
    let profile: CandidateProfileRecord;
    if (existingProfile) {
      Object.assign(existingProfile, params.profile, { updatedAt: now });
      profile = existingProfile;
    } else {
      profile = {
        id: this.newId('prof'),
        userId: params.userId,
        ...params.profile,
        updatedAt: now,
      };
      this.data.candidateProfiles.push(profile);
    }

    // Replace previous active extracted skills for this user with newly parsed resume skills
    this.data.extractedSkills = this.data.extractedSkills.filter((s) => s.userId !== params.userId);
    const createdSkills: ExtractedSkillRecord[] = params.skills.map((s) => ({
      id: this.newId('skl'),
      resumeId: resume.id,
      userId: params.userId,
      name: s.name,
      category: s.category,
      proficiency: s.proficiency,
      createdAt: now,
    }));
    this.data.extractedSkills.push(...createdSkills);
    this.persist();
    return { resume, profile, skills: createdSkills };
  }

  public upsertDiscoveredCompany(
    userId: string,
    companyInput: Omit<CompanyRecord, 'id' | 'userId' | 'discoveredAt'>
  ): CompanyRecord {
    const now = new Date().toISOString();
    const existing = this.data.companies.find(
      (c) => c.userId === userId && c.name.toLowerCase() === companyInput.name.toLowerCase()
    );
    if (existing) {
      Object.assign(existing, companyInput, { discoveredAt: now });
      this.persist();
      return existing;
    }
    const created: CompanyRecord = {
      id: this.newId('cmp'),
      userId,
      ...companyInput,
      discoveredAt: now,
    };
    this.data.companies.push(created);
    this.persist();
    return created;
  }

  public upsertJobListing(
    userId: string,
    jobInput: Omit<JobListingRecord, 'id' | 'userId' | 'discoveredAt'>,
    requirements: Array<{ skillName: string; isRequired: boolean; isMatchedByCandidate: boolean }>
  ): JobListingRecord {
    const now = new Date().toISOString();
    const existing = this.data.jobListings.find(
      (j) =>
        j.userId === userId &&
        j.companyId === jobInput.companyId &&
        j.title.toLowerCase() === jobInput.title.toLowerCase()
    );
    let job: JobListingRecord;
    if (existing) {
      Object.assign(existing, jobInput, { discoveredAt: now });
      job = existing;
      this.data.jobRequirements = this.data.jobRequirements.filter((r) => r.jobId !== job.id);
    } else {
      job = {
        id: this.newId('job'),
        userId,
        ...jobInput,
        discoveredAt: now,
      };
      this.data.jobListings.push(job);
    }

    const reqRows: JobRequirementRecord[] = requirements.map((req) => ({
      id: this.newId('jreq'),
      jobId: job.id,
      skillName: req.skillName,
      isRequired: req.isRequired,
      isMatchedByCandidate: req.isMatchedByCandidate,
    }));
    this.data.jobRequirements.push(...reqRows);
    this.persist();
    return job;
  }

  public updateJobMatch(
    jobId: string,
    patch: Pick<
      JobListingRecord,
      'compatibilityScore' | 'matchedSkills' | 'missingSkills' | 'matchExplanation' | 'scoreBreakdown'
    >,
    requirements: Array<{ skillName: string; isRequired: boolean; isMatchedByCandidate: boolean }>
  ): JobListingRecord | null {
    const job = this.data.jobListings.find((j) => j.id === jobId);
    if (!job) return null;
    Object.assign(job, patch);
    this.data.jobRequirements = this.data.jobRequirements.filter((r) => r.jobId !== jobId);
    this.data.jobRequirements.push(
      ...requirements.map((r) => ({
        id: this.newId('jreq'),
        jobId,
        ...r,
      }))
    );
    this.persist();
    return job;
  }

  public createApplicationDraft(
    userId: string,
    input: Omit<ApplicationRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): { application: ApplicationRecord; duplicate: boolean } {
    const duplicate = this.data.applications.find(
      (a) =>
        a.userId === userId &&
        a.companyId === input.companyId &&
        a.jobTitle.toLowerCase() === input.jobTitle.toLowerCase()
    );
    if (duplicate) {
      return { application: duplicate, duplicate: true };
    }
    const now = new Date().toISOString();
    const application: ApplicationRecord = {
      id: this.newId('app'),
      userId,
      ...input,
      createdAt: now,
      updatedAt: now,
    };
    this.data.applications.push(application);
    this.persist();
    return { application, duplicate: false };
  }

  public updateApplication(
    userId: string,
    applicationId: string,
    patch: Partial<ApplicationRecord>
  ): ApplicationRecord | null {
    const app = this.data.applications.find((a) => a.id === applicationId && a.userId === userId);
    if (!app) return null;
    Object.assign(app, patch, { updatedAt: new Date().toISOString() });
    this.persist();
    return app;
  }

  public upsertEmailMessage(
    userId: string,
    input: Omit<EmailMessageRecord, 'id' | 'userId' | 'processedAt'>
  ): { email: EmailMessageRecord; isNew: boolean } {
    const existing = this.data.emailMessages.find(
      (e) => e.userId === userId && e.gmailId === input.gmailId
    );
    if (existing) {
      return { email: existing, isNew: false };
    }
    const email: EmailMessageRecord = {
      id: this.newId('eml'),
      userId,
      ...input,
      processedAt: new Date().toISOString(),
    };
    this.data.emailMessages.push(email);
    this.persist();
    return { email, isNew: true };
  }

  public createInterviewInvitation(
    userId: string,
    input: Omit<InterviewInvitationRecord, 'id' | 'userId' | 'createdAt'>
  ): InterviewInvitationRecord {
    const existing = this.data.interviewInvitations.find(
      (inv) => inv.userId === userId && inv.emailMessageId === input.emailMessageId
    );
    if (existing) {
      Object.assign(existing, input);
      this.persist();
      return existing;
    }
    const inv: InterviewInvitationRecord = {
      id: this.newId('inv'),
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.data.interviewInvitations.push(inv);
    this.persist();
    return inv;
  }

  public updateInterviewInvitation(
    userId: string,
    invitationId: string,
    patch: Partial<InterviewInvitationRecord>
  ): InterviewInvitationRecord | null {
    const inv = this.data.interviewInvitations.find(
      (i) => i.id === invitationId && i.userId === userId
    );
    if (!inv) return null;
    Object.assign(inv, patch);
    this.persist();
    return inv;
  }

  public createInterviewSchedule(
    userId: string,
    input: Omit<InterviewScheduleRecord, 'id' | 'userId' | 'createdAt'>
  ): InterviewScheduleRecord {
    const schedule: InterviewScheduleRecord = {
      id: this.newId('sch'),
      userId,
      ...input,
      createdAt: new Date().toISOString(),
    };
    this.data.interviewSchedules.push(schedule);
    this.persist();
    return schedule;
  }

  public updateInterviewSchedule(
    userId: string,
    scheduleId: string,
    patch: Partial<InterviewScheduleRecord>
  ): InterviewScheduleRecord | null {
    const schedule = this.data.interviewSchedules.find(
      (s) => s.id === scheduleId && s.userId === userId
    );
    if (!schedule) return null;
    Object.assign(schedule, patch);
    this.persist();
    return schedule;
  }

  public replaceGoogleCalendarEvents(
    userId: string,
    events: Array<Omit<CalendarEventRecord, 'id' | 'userId' | 'syncedAt'>>
  ): CalendarEventRecord[] {
    const now = new Date().toISOString();
    this.data.calendarEvents = this.data.calendarEvents.filter(
      (e) => !(e.userId === userId && e.source === 'google_calendar')
    );
    const created: CalendarEventRecord[] = events.map((ev) => ({
      id: this.newId('cal'),
      userId,
      ...ev,
      syncedAt: now,
    }));
    this.data.calendarEvents.push(...created);
    this.persist();
    return created;
  }

  public addCalendarEvent(
    userId: string,
    ev: Omit<CalendarEventRecord, 'id' | 'userId' | 'syncedAt'>
  ): CalendarEventRecord {
    const created: CalendarEventRecord = {
      id: this.newId('cal'),
      userId,
      ...ev,
      syncedAt: new Date().toISOString(),
    };
    this.data.calendarEvents.push(created);
    this.persist();
    return created;
  }

  public addNotification(
    userId: string,
    input: Omit<NotificationRecord, 'id' | 'userId' | 'isRead' | 'createdAt'>
  ): NotificationRecord {
    const n: NotificationRecord = {
      id: this.newId('ntf'),
      userId,
      ...input,
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    this.data.notifications.unshift(n);
    this.persist();
    return n;
  }

  public markNotificationRead(userId: string, notificationId?: string): void {
    for (const n of this.data.notifications) {
      if (n.userId === userId && (!notificationId || n.id === notificationId)) {
        n.isRead = true;
      }
    }
    this.persist();
  }

  public addAgentLog(
    log: Omit<AgentExecutionLogRecord, 'id' | 'createdAt'>
  ): AgentExecutionLogRecord {
    const entry: AgentExecutionLogRecord = {
      id: this.newId('log'),
      ...log,
      createdAt: new Date().toISOString(),
    };
    this.data.agentExecutionLogs.unshift(entry);
    if (this.data.agentExecutionLogs.length > 500) {
      this.data.agentExecutionLogs = this.data.agentExecutionLogs.slice(0, 500);
    }
    this.persist();
    return entry;
  }

  public getUserTables(userId: string) {
    const resumes = this.data.resumes
      .filter((r) => r.userId === userId)
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    const latestResume = resumes[0] || null;
    const profile = this.data.candidateProfiles.find((p) => p.userId === userId) || null;
    const skills = this.data.extractedSkills.filter((s) => s.userId === userId);
    const companies = this.data.companies
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
    const jobs = this.data.jobListings
      .filter((j) => j.userId === userId)
      .sort((a, b) => b.compatibilityScore - a.compatibilityScore);
    const jobIds = new Set(jobs.map((j) => j.id));
    const jobRequirements = this.data.jobRequirements.filter((r) => jobIds.has(r.jobId));
    const applications = this.data.applications
      .filter((a) => a.userId === userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const emails = this.data.emailMessages
      .filter((e) => e.userId === userId)
      .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    const invitations = this.data.interviewInvitations
      .filter((i) => i.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const schedules = this.data.interviewSchedules
      .filter((s) => s.userId === userId)
      .sort((a, b) => a.startTimeIso.localeCompare(b.startTimeIso));
    const notifications = this.data.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const agentLogs = this.data.agentExecutionLogs
      .filter((l) => l.userId === userId)
      .slice(0, 60);
    const preferences = this.ensurePreferences(userId);
    const calendarEvents = this.data.calendarEvents
      .filter((e) => e.userId === userId)
      .sort((a, b) => a.startIso.localeCompare(b.startIso));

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
      calendarEvents,
    };
  }

  public getDashboardSnapshot(user: UserRecord): DashboardSnapshot {
    const t = this.getUserTables(user.id);
    const submittedStatuses = new Set([
      'submitted',
      'shortlisted',
      'interview_invited',
      'rejected',
      'assessment_pending',
    ]);
    const shortlistedStatuses = new Set(['shortlisted', 'interview_invited']);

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
        shortlistedApplications: t.applications.filter((a) => shortlistedStatuses.has(a.status))
          .length,
        interviewInvitations: t.invitations.length,
        upcomingInterviews: t.schedules.filter((s) => s.status === 'upcoming').length,
        resumeMatchScore: t.latestResume?.overallScore ?? 0,
        unreadNotifications: t.notifications.filter((n) => !n.isRead).length,
      },
    };
  }
}

export const dbStore = new RelationalStore();
