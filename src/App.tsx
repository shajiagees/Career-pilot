import { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  FileText,
  Building2,
  Briefcase,
  ClipboardCheck,
  Mail,
  CalendarClock,
  CalendarDays,
  Bot,
  Bell,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import type {
  ApplicationRecord,
  CrewCommandResponse,
  DashboardSnapshot,
  InterviewInvitationRecord,
  JobListingRecord,
  UserPreferencesRecord,
} from './types/career';
import {
  initFirebaseAuthListener,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  type AuthSessionState,
} from './services/firebaseAuth';
import { careerApi } from './services/apiClient';
import {
  ApplicationTrackerView,
  JobOpportunitiesView,
  OverviewView,
  RecommendedCompaniesView,
  ResumeAnalyzerView,
} from './pages/ViewsPrimary';
import {
  AssistantView,
  CalendarView,
  EmailResponsesView,
  InterviewSchedulerView,
  NotificationsView,
  SettingsView,
} from './pages/ViewsSecondary';
import {
  ApplicationApprovalModal,
  InterviewSlotConfirmModal,
} from './components/Modals';

type NavTab =
  | 'overview'
  | 'resume'
  | 'companies'
  | 'jobs'
  | 'applications'
  | 'emails'
  | 'interviews'
  | 'calendar'
  | 'assistant'
  | 'notifications'
  | 'settings';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'resume', label: 'Resume Analyzer', icon: FileText },
  { id: 'companies', label: 'Recommended Companies', icon: Building2 },
  { id: 'jobs', label: 'Job Opportunities', icon: Briefcase },
  { id: 'applications', label: 'Application Tracker', icon: ClipboardCheck },
  { id: 'emails', label: 'Email Responses', icon: Mail },
  { id: 'interviews', label: 'Interview Scheduler', icon: CalendarClock },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'assistant', label: 'AI Career Assistant', icon: Bot },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const DEFAULT_AVATAR = '/src/assets/images/avatar_candidate_1795771160781.jpg';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSessionState | null>(null);
  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isBusy, setIsBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [approvalModalApp, setApprovalModalApp] = useState<ApplicationRecord | null>(null);
  const [slotModalInvitation, setSlotModalInvitation] =
    useState<InterviewInvitationRecord | null>(null);

  const showSuccess = useCallback((text: string) => {
    setBanner({ type: 'success', text });
  }, []);

  const showError = useCallback((err: any) => {
    setBanner({ type: 'error', text: err?.message || String(err) });
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await careerApi.getDashboard();
      setSnapshot(data);
    } catch (err) {
      showError(err);
    } finally {
      setIsLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    const unsubscribe = initFirebaseAuthListener((session) => {
      setAuthSession(session);
      refreshDashboard();
    });
    return () => unsubscribe();
  }, [refreshDashboard]);

  const hasGoogleConnected = Boolean(
    authSession?.firebaseUser && authSession?.googleAccessToken
  );

  const handleGoogleSignIn = async () => {
    setIsBusy(true);
    try {
      const session = await signInWithGoogleWorkspace();
      setAuthSession(session);
      await refreshDashboard();
      showSuccess(
        `Signed in as ${session.firebaseUser?.email}. Gmail and Google Calendar permissions are active.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    setIsBusy(true);
    try {
      const session = await signOutGoogleWorkspace();
      setAuthSession(session);
      await refreshDashboard();
      showSuccess('Signed out of Google Workspace.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleAnalyzeResume = async (payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    plainText?: string;
  }) => {
    setIsBusy(true);
    try {
      const res = await careerApi.analyzeResume(payload);
      setSnapshot(res.snapshot);
      showSuccess(
        `Analyzed "${payload.fileName}" — extracted ${res.snapshot.skills.length} skills.`
      );
    } catch (err) {
      showError(err);
      throw err;
    } finally {
      setIsBusy(false);
    }
  };

  const handleDiscover = async (
    query: string,
    roleType = 'any',
    location?: string
  ) => {
    setIsBusy(true);
    try {
      const res = await careerApi.discoverCompanies({
        query,
        roleType: roleType as any,
        location,
      });
      setSnapshot(res.snapshot);
      showSuccess(
        `Discovered ${res.snapshot.companies.length} companies and ranked ${res.snapshot.jobs.length} roles.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRecalculateMatch = async () => {
    setIsBusy(true);
    try {
      const res = await careerApi.recalculateSkillMatches();
      setSnapshot(res.snapshot);
      showSuccess('Updated compatibility scores across all discovered roles.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePrepareApplication = async (job: JobListingRecord) => {
    setIsBusy(true);
    try {
      const res = await careerApi.prepareApplication({
        jobId: job.id,
        recipientEmail: job.applyEmail,
      });
      setSnapshot(res.snapshot);
      setApprovalModalApp(res.application);
      showSuccess(
        res.duplicate
          ? 'Loaded existing application draft.'
          : `Application draft prepared for ${job.companyName}. Review before submitting.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleApproveSubmitApplication = async (payload: {
    recipientEmail: string;
    emailSubject: string;
    emailBody: string;
    deliveryMode: 'gmail' | 'portal_confirmed';
  }) => {
    if (!approvalModalApp) return;
    setIsBusy(true);
    try {
      const res = await careerApi.submitApplication(approvalModalApp.id, payload);
      setSnapshot(res.snapshot);
      setApprovalModalApp(null);
      showSuccess(`Approved and submitted application to ${approvalModalApp.companyName}.`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateAppStatus = async (appId: string, status: string) => {
    setIsBusy(true);
    try {
      const res = await careerApi.updateApplicationStatus(appId, status);
      setSnapshot(res.snapshot);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncGmail = async () => {
    setIsBusy(true);
    try {
      const res = await careerApi.syncGmailInbox();
      setSnapshot(res.snapshot);
      showSuccess(
        `Scanned ${res.processedCount} inbox messages · Extracted ${res.invitationsExtracted} interview invitations.`
      );
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleAnalyzeEmailText = async (payload: {
    fromName: string;
    fromEmail: string;
    subject: string;
    bodyText: string;
  }) => {
    setIsBusy(true);
    try {
      const res = await careerApi.analyzeEmailText(payload);
      setSnapshot(res.snapshot);
      showSuccess('Email analyzed and classified successfully.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmSlot = async (payload: {
    invitationId: string;
    slotStartIso: string;
    slotEndIso: string;
    interviewRound: string;
    sendReplyEmail: boolean;
  }) => {
    setIsBusy(true);
    try {
      const res = await careerApi.confirmInterviewSlot(payload);
      setSnapshot(res.snapshot);
      setSlotModalInvitation(null);
      showSuccess('Interview confirmed and added to your schedule.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateScheduleStatus = async (scheduleId: string, status: string) => {
    setIsBusy(true);
    try {
      const res = await careerApi.updateScheduleStatus(scheduleId, status);
      setSnapshot(res.snapshot);
      showSuccess('Interview status updated.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSyncCalendar = async () => {
    setIsBusy(true);
    try {
      const res = await careerApi.syncCalendar();
      setSnapshot(res.snapshot);
      showSuccess(`Synced ${res.eventsCount} events from Google Calendar.`);
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleRunCommand = async (command: string): Promise<CrewCommandResponse> => {
    setIsBusy(true);
    try {
      const res = await careerApi.sendAssistantCommand(command);
      setSnapshot(res.snapshot);
      return res;
    } catch (err) {
      showError(err);
      throw err;
    } finally {
      setIsBusy(false);
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      const res = await careerApi.markNotificationsRead();
      setSnapshot(res.snapshot);
    } catch (err) {
      showError(err);
    }
  };

  const handleGenerateDailySummary = async () => {
    setIsBusy(true);
    try {
      const res = await careerApi.generateDailySummary();
      setSnapshot(res.snapshot);
      showSuccess('Daily career summary notification generated.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const handleSavePreferences = async (patch: Partial<UserPreferencesRecord>) => {
    setIsBusy(true);
    try {
      const res = await careerApi.updatePreferences(patch);
      setSnapshot(res.snapshot);
      showSuccess('Scheduling and assistant preferences saved.');
    } catch (err) {
      showError(err);
    } finally {
      setIsBusy(false);
    }
  };

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="h-16 flex items-center px-6 border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap">
            CareerPilot AI
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badgeCount =
              item.id === 'notifications'
                ? snapshot?.stats.unreadNotifications || 0
                : item.id === 'applications'
                  ? snapshot?.applications.filter((a) => a.status === 'draft_pending_approval')
                      .length || 0
                  : item.id === 'interviews'
                    ? snapshot?.invitations.filter((i) => i.status !== 'scheduled').length || 0
                    : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeCount > 0 && (
                  <span className="text-xs font-mono tabular-nums font-semibold text-indigo-700 shrink-0">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3">
            <img
              src={authSession?.firebaseUser?.photoURL || DEFAULT_AVATAR}
              alt="Candidate profile avatar"
              referrerPolicy="no-referrer"
              className="h-9 w-9 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {authSession?.firebaseUser?.displayName ||
                  snapshot?.profile?.fullName ||
                  'Workspace Candidate'}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {hasGoogleConnected ? 'Google Connected' : 'Local Session'}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col z-50">
            <div className="h-16 flex items-center justify-between px-5 border-b border-slate-200">
              <span className="text-lg font-bold text-slate-900 font-display">
                CareerPilot AI
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                        : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 bg-white/95 backdrop-blur px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span className="hidden sm:inline">CareerPilot AI / </span>
              <span className="font-semibold text-slate-900">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasGoogleConnected ? (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                {authSession?.firebaseUser?.email}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isBusy}
                className="gsi-material-button"
              >
                <div className="gsi-material-button-content-wrapper">
                  <div className="gsi-material-button-icon">
                    <svg
                      version="1.1"
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 48 48"
                      style={{ display: 'block' }}
                    >
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                  </div>
                  <span>Sign in with Google</span>
                </div>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-[1360px] w-full mx-auto space-y-6">
          {banner && (
            <div
              className={`flex items-center justify-between gap-4 rounded-xl border px-4 py-3 text-xs font-medium ${
                banner.type === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              <span>{banner.text}</span>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="text-slate-500 hover:text-slate-900 shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {isLoading || !snapshot ? (
            <div className="space-y-4">
              <div className="h-10 w-64 rounded-lg bg-slate-200" />
              <div className="grid grid-cols-2 md:grid-cols-6 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-xl border border-slate-200 bg-white" />
                ))}
              </div>
              <div className="h-72 rounded-xl border border-slate-200 bg-white" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  snapshot={snapshot}
                  onNavigate={(t) => setActiveTab(t as NavTab)}
                  onRunDiscovery={(q) => handleDiscover(q)}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'resume' && (
                <ResumeAnalyzerView
                  snapshot={snapshot}
                  onAnalyzeResume={handleAnalyzeResume}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'companies' && (
                <RecommendedCompaniesView
                  snapshot={snapshot}
                  onDiscover={handleDiscover}
                  onRecalculateMatch={handleRecalculateMatch}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'jobs' && (
                <JobOpportunitiesView
                  snapshot={snapshot}
                  onPrepareApplication={handlePrepareApplication}
                  onDiscover={(q) => handleDiscover(q)}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'applications' && (
                <ApplicationTrackerView
                  snapshot={snapshot}
                  onOpenApproval={(app) => setApprovalModalApp(app)}
                  onUpdateStatus={handleUpdateAppStatus}
                />
              )}
              {activeTab === 'emails' && (
                <EmailResponsesView
                  snapshot={snapshot}
                  hasGoogleConnected={hasGoogleConnected}
                  onSyncGmail={handleSyncGmail}
                  onAnalyzeEmailText={handleAnalyzeEmailText}
                  onOpenSlotModal={(inv) => setSlotModalInvitation(inv)}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'interviews' && (
                <InterviewSchedulerView
                  snapshot={snapshot}
                  onOpenSlotModal={(inv) => setSlotModalInvitation(inv)}
                  onUpdateScheduleStatus={handleUpdateScheduleStatus}
                  onNavigateSettings={() => setActiveTab('settings')}
                />
              )}
              {activeTab === 'calendar' && (
                <CalendarView
                  snapshot={snapshot}
                  hasGoogleConnected={hasGoogleConnected}
                  onSyncCalendar={handleSyncCalendar}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'assistant' && (
                <AssistantView
                  snapshot={snapshot}
                  onRunCommand={handleRunCommand}
                  isBusy={isBusy}
                  onNavigate={(t) => setActiveTab(t as NavTab)}
                />
              )}
              {activeTab === 'notifications' && (
                <NotificationsView
                  snapshot={snapshot}
                  onMarkAllRead={handleMarkNotificationsRead}
                  onGenerateSummary={handleGenerateDailySummary}
                  isBusy={isBusy}
                />
              )}
              {activeTab === 'settings' && (
                <SettingsView
                  snapshot={snapshot}
                  hasGoogleConnected={hasGoogleConnected}
                  onSavePreferences={handleSavePreferences}
                  onSignInGoogle={handleGoogleSignIn}
                  onSignOutGoogle={handleGoogleSignOut}
                  isBusy={isBusy}
                />
              )}
            </>
          )}
        </main>
      </div>

      {approvalModalApp && (
        <ApplicationApprovalModal
          application={approvalModalApp}
          hasGmailConnected={hasGoogleConnected}
          isSubmitting={isBusy}
          onClose={() => setApprovalModalApp(null)}
          onApproveSubmit={handleApproveSubmitApplication}
        />
      )}

      {slotModalInvitation && (
        <InterviewSlotConfirmModal
          invitation={slotModalInvitation}
          hasGoogleConnected={hasGoogleConnected}
          isConfirming={isBusy}
          onClose={() => setSlotModalInvitation(null)}
          onConfirm={handleConfirmSlot}
        />
      )}
    </div>
  );
}
