import { getAuthHeaders } from './firebaseAuth';
import type {
  CrewCommandResponse,
  DashboardSnapshot,
  UserPreferencesRecord,
} from '../types/career';

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const careerApi = {
  getDashboard(): Promise<DashboardSnapshot> {
    return apiRequest<DashboardSnapshot>('/dashboard');
  },

  analyzeResume(payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    plainText?: string;
  }): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/resumes/analyze', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  discoverCompanies(payload: {
    query: string;
    roleType?: 'internship' | 'full_time' | 'contract' | 'any';
    location?: string;
    workMode?: 'remote' | 'hybrid' | 'onsite' | 'any';
  }): Promise<{ crewRunId: string; snapshot: DashboardSnapshot }> {
    return apiRequest('/agents/discover', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  recalculateSkillMatches(jobIds?: string[]): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/agents/match', {
      method: 'POST',
      body: JSON.stringify({ jobIds }),
    });
  },

  prepareApplication(payload: {
    jobId: string;
    recipientEmail?: string | null;
  }): Promise<{ application: any; duplicate: boolean; snapshot: DashboardSnapshot }> {
    return apiRequest('/applications/prepare', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitApplication(
    applicationId: string,
    payload: {
      recipientEmail?: string | null;
      emailSubject?: string;
      emailBody?: string;
      deliveryMode: 'gmail' | 'portal_confirmed';
    }
  ): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest(`/applications/${applicationId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateApplicationStatus(
    applicationId: string,
    status: string
  ): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest(`/applications/${applicationId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  syncGmailInbox(): Promise<{
    processedCount: number;
    invitationsExtracted: number;
    autoScheduledCount: number;
    snapshot: DashboardSnapshot;
  }> {
    return apiRequest('/emails/sync', { method: 'POST' });
  },

  analyzeEmailText(payload: {
    fromName: string;
    fromEmail: string;
    subject: string;
    bodyText: string;
  }): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/emails/analyze-text', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  confirmInterviewSlot(payload: {
    invitationId: string;
    slotStartIso: string;
    slotEndIso: string;
    interviewRound?: string;
    sendReplyEmail: boolean;
  }): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/interviews/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateScheduleStatus(
    scheduleId: string,
    status: string
  ): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest(`/interviews/schedules/${scheduleId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  syncCalendar(): Promise<{ eventsCount: number; snapshot: DashboardSnapshot }> {
    return apiRequest('/calendar/sync', { method: 'POST' });
  },

  sendAssistantCommand(
    command: string
  ): Promise<CrewCommandResponse & { snapshot: DashboardSnapshot }> {
    return apiRequest('/assistant/command', {
      method: 'POST',
      body: JSON.stringify({ command }),
    });
  },

  generateDailySummary(): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/notifications/daily-summary', { method: 'POST' });
  },

  markNotificationsRead(notificationId?: string): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/notifications/read', {
      method: 'POST',
      body: JSON.stringify({ notificationId }),
    });
  },

  updatePreferences(
    patch: Partial<UserPreferencesRecord>
  ): Promise<{ snapshot: DashboardSnapshot }> {
    return apiRequest('/preferences', {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
  },
};
