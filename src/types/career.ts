export type SkillCategory =
  | 'language'
  | 'framework'
  | 'database'
  | 'cloud_devops'
  | 'ai_ml'
  | 'soft_skill'
  | 'tool';

export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type RoleType = 'internship' | 'full_time' | 'contract';
export type CompanyStage = 'startup' | 'growth' | 'enterprise';

export type ApplicationStatus =
  | 'draft_pending_approval'
  | 'approved'
  | 'submitted'
  | 'shortlisted'
  | 'interview_invited'
  | 'rejected'
  | 'assessment_pending';

export type EmailClassification =
  | 'application_received'
  | 'application_shortlisted'
  | 'interview_invitation'
  | 'rejection'
  | 'additional_info_requested'
  | 'assessment_invitation'
  | 'other';

export type InvitationStatus =
  | 'pending_review'
  | 'slot_selected_pending_confirm'
  | 'scheduled'
  | 'conflict_detected'
  | 'declined';

export type InterviewScheduleStatus =
  | 'upcoming'
  | 'completed'
  | 'reschedule_requested'
  | 'cancelled';

export type NotificationType =
  | 'new_jobs'
  | 'application_submitted'
  | 'company_reply'
  | 'interview_invitation'
  | 'interview_confirmed'
  | 'interview_reminder'
  | 'assessment';

export interface UserRecord {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  authProvider: 'google' | 'local';
  createdAt: string;
  updatedAt: string;
}

export interface ProjectItem {
  title: string;
  description: string;
  technologies: string[];
}

export interface ExperienceItem {
  role: string;
  organization: string;
  duration: string;
  highlights: string[];
}

export interface EducationItem {
  degree: string;
  institution: string;
  year: string;
  scoreOrGpa?: string;
}

export interface CandidateProfileRecord {
  id: string;
  userId: string;
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  summary: string;
  education: EducationItem[];
  experience: ExperienceItem[];
  projects: ProjectItem[];
  certifications: string[];
  targetRoles: string[];
  workModePreference: WorkMode | 'any';
  updatedAt: string;
}

export interface ResumeRecord {
  id: string;
  userId: string;
  fileName: string;
  mimeType: string;
  rawText: string;
  overallScore: number;
  missingSkills: string[];
  strengths: string[];
  improvementNotes: string[];
  uploadedAt: string;
}

export interface ExtractedSkillRecord {
  id: string;
  resumeId: string;
  userId: string;
  name: string;
  category: SkillCategory;
  proficiency: 'beginner' | 'intermediate' | 'advanced';
  createdAt: string;
}

export interface SourceReference {
  title: string;
  url: string;
}

export interface CompanyRecord {
  id: string;
  userId: string;
  name: string;
  industry: string;
  stage: CompanyStage;
  website: string;
  careerPageUrl: string;
  location: string;
  techStack: string[];
  hiringStatus: string;
  summary: string;
  sourceRefs: SourceReference[];
  discoveredAt: string;
}

export interface JobRequirementRecord {
  id: string;
  jobId: string;
  skillName: string;
  isRequired: boolean;
  isMatchedByCandidate: boolean;
}

export interface JobListingRecord {
  id: string;
  userId: string;
  companyId: string;
  companyName: string;
  title: string;
  roleType: RoleType;
  workMode: WorkMode;
  location: string;
  eligibility: string;
  deadline: string;
  description: string;
  applyUrl: string;
  applyEmail: string | null;
  sourceUrl: string;
  compatibilityScore: number;
  matchedSkills: string[];
  missingSkills: string[];
  matchExplanation: string;
  scoreBreakdown: {
    technicalOverlap: number;
    eligibilityFit: number;
    projectAlignment: number;
    locationAndMode: number;
  };
  discoveredAt: string;
}

export interface ApplicationRecord {
  id: string;
  userId: string;
  jobId: string;
  companyId: string;
  resumeId: string;
  companyName: string;
  jobTitle: string;
  recipientEmail: string | null;
  applyUrl: string;
  tailoredSummary: string;
  coverLetter: string;
  emailSubject: string;
  emailBody: string;
  attachedResumeName: string;
  status: ApplicationStatus;
  gmailMessageId: string | null;
  deliveryMethod: 'gmail' | 'portal_prepared';
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmailMessageRecord {
  id: string;
  userId: string;
  gmailId: string;
  threadId: string;
  fromEmail: string;
  fromName: string;
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: string;
  classification: EmailClassification;
  confidence: number;
  companyName: string | null;
  jobTitle: string | null;
  summary: string;
  processedAt: string;
}

export interface InterviewSlotOption {
  startIso: string;
  endIso: string;
  label: string;
  fitsPreferences: boolean;
  hasCalendarConflict: boolean;
  conflictDetail: string | null;
  score: number;
}

export interface InterviewInvitationRecord {
  id: string;
  userId: string;
  emailMessageId: string;
  applicationId: string | null;
  companyName: string;
  jobTitle: string;
  interviewDate: string;
  availableSlots: InterviewSlotOption[];
  interviewType: 'online' | 'offline';
  meetingLinkOrLocation: string;
  selectionDeadline: string | null;
  recipientEmail: string | null;
  status: InvitationStatus;
  recommendedSlot: InterviewSlotOption | null;
  alternativeRecommendation: string | null;
  createdAt: string;
}

export interface InterviewScheduleRecord {
  id: string;
  userId: string;
  invitationId: string | null;
  companyName: string;
  jobTitle: string;
  interviewRound: string;
  startTimeIso: string;
  endTimeIso: string;
  timezone: string;
  interviewType: 'online' | 'offline';
  meetingLinkOrLocation: string;
  status: InterviewScheduleStatus;
  calendarEventId: string | null;
  calendarHtmlLink: string | null;
  reminderSent: boolean;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  relatedEntityId: string | null;
  createdAt: string;
}

export interface AgentExecutionLogRecord {
  id: string;
  userId: string;
  crewRunId: string;
  agentName:
    | 'Resume Analyzer Agent'
    | 'Company Discovery Agent'
    | 'Skill Matching Agent'
    | 'Application Automation Agent'
    | 'Email & Interview Agent'
    | 'Notification & Assistant Agent';
  taskName: string;
  status: 'started' | 'completed' | 'failed';
  inputSummary: string;
  outputSummary: string;
  durationMs: number;
  errorMessage: string | null;
  createdAt: string;
}

export interface UserPreferencesRecord {
  id: string;
  userId: string;
  timezone: string;
  preferredDays: string[];
  windowStartHour: string;
  windowEndHour: string;
  minNoticeHours: number;
  autoSchedulePreApproved: boolean;
  voiceResponsesEnabled: boolean;
  preferredLanguage: 'en' | 'ta' | 'auto';
  updatedAt: string;
}

export interface CalendarEventRecord {
  id: string;
  userId: string;
  googleEventId: string;
  summary: string;
  startIso: string;
  endIso: string;
  location: string | null;
  htmlLink: string | null;
  source: 'google_calendar' | 'career_agent';
  syncedAt: string;
}

export interface DashboardSnapshot {
  user: UserRecord;
  profile: CandidateProfileRecord | null;
  latestResume: ResumeRecord | null;
  skills: ExtractedSkillRecord[];
  companies: CompanyRecord[];
  jobs: JobListingRecord[];
  jobRequirements: JobRequirementRecord[];
  applications: ApplicationRecord[];
  emails: EmailMessageRecord[];
  invitations: InterviewInvitationRecord[];
  schedules: InterviewScheduleRecord[];
  notifications: NotificationRecord[];
  agentLogs: AgentExecutionLogRecord[];
  preferences: UserPreferencesRecord;
  calendarEvents: CalendarEventRecord[];
  stats: {
    totalApplications: number;
    submittedApplications: number;
    shortlistedApplications: number;
    interviewInvitations: number;
    upcomingInterviews: number;
    resumeMatchScore: number;
    unreadNotifications: number;
  };
}

export interface CrewCommandResponse {
  crewRunId: string;
  intent: string;
  detectedLanguage: 'en' | 'ta';
  assistantReply: string;
  stepsExecuted: AgentExecutionLogRecord[];
  suggestedTab?: string;
  dataChanged: boolean;
}
