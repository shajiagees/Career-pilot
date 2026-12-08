import { useState, type FormEvent } from 'react';
import {
  Mail,
  RefreshCw,
  Calendar as CalendarIcon,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  Bell,
  Check,
  AlertTriangle,
  ExternalLink,
  Clock,
} from 'lucide-react';
import type {
  CrewCommandResponse,
  DashboardSnapshot,
  EmailClassification,
  InterviewInvitationRecord,
  UserPreferencesRecord,
} from '../types/career';
import { useVoiceAssistant } from '../voice/useVoiceAssistant';

const CLASSIFICATION_LABELS: Record<EmailClassification, string> = {
  application_received: 'Application Received',
  application_shortlisted: 'Shortlisted',
  interview_invitation: 'Interview Invitation',
  rejection: 'Rejection',
  additional_info_requested: 'Additional Info Requested',
  assessment_invitation: 'Assessment / Coding Test',
  other: 'Other',
};

export function EmailResponsesView({
  snapshot,
  hasGoogleConnected,
  onSyncGmail,
  onAnalyzeEmailText,
  onOpenSlotModal,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  hasGoogleConnected: boolean;
  onSyncGmail: () => Promise<void>;
  onAnalyzeEmailText: (payload: {
    fromName: string;
    fromEmail: string;
    subject: string;
    bodyText: string;
  }) => Promise<void>;
  onOpenSlotModal: (inv: InterviewInvitationRecord) => void;
  isBusy: boolean;
}) {
  const [filter, setFilter] = useState<string>('recruitment');
  const [showManualParser, setShowManualParser] = useState(false);
  const [fromName, setFromName] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [bodyText, setBodyText] = useState('');

  const visibleEmails = snapshot.emails.filter((e) => {
    if (filter === 'recruitment') return e.classification !== 'other';
    if (filter === 'all') return true;
    return e.classification === filter;
  });

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !bodyText.trim()) return;
    await onAnalyzeEmailText({
      fromName: fromName.trim() || 'Recruiting Team',
      fromEmail: fromEmail.trim(),
      subject: subject.trim(),
      bodyText: bodyText.trim(),
    });
    setFromName('');
    setFromEmail('');
    setSubject('');
    setBodyText('');
    setShowManualParser(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agent 5: Gmail Responses &amp; Classification
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Reads your connected Gmail inbox with permission to classify company replies and extract interview invitations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManualParser((v) => !v)}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {showManualParser ? 'Hide Email Analyzer' : 'Analyze Email Text'}
          </button>
          <button
            type="button"
            onClick={onSyncGmail}
            disabled={isBusy || !hasGoogleConnected}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {isBusy ? 'Syncing Gmail...' : 'Sync Gmail Inbox'}
          </button>
        </div>
      </div>

      {!hasGoogleConnected && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
          Gmail integration is not connected yet. Sign in with Google in the header to scan your real inbox, or use &ldquo;Analyze Email Text&rdquo; to parse a company email directly.
        </div>
      )}

      {showManualParser && (
        <form
          onSubmit={handleManualSubmit}
          className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Analyze Pasted Recruiter Email
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Sender Name (e.g. Acme Talent)"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="email"
              placeholder="Sender Email (optional)"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
            <input
              type="text"
              placeholder="Subject *"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </div>
          <textarea
            rows={5}
            required
            placeholder="Paste full email content including interview dates, available time slots, and meeting link/location..."
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isBusy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              Classify &amp; Extract Invitation
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {[
          { id: 'recruitment', label: 'Company Replies' },
          { id: 'interview_invitation', label: 'Interview Invites' },
          { id: 'application_shortlisted', label: 'Shortlisted' },
          { id: 'assessment_invitation', label: 'Assessments' },
          { id: 'all', label: 'All Scanned' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              filter === tab.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {visibleEmails.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-2">
          <Mail className="h-7 w-7 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700">No classified emails yet.</p>
          <p className="text-xs text-slate-500">
            Sync your Gmail inbox or paste a recruiter message to classify replies automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleEmails.map((email) => {
            const linkedInv = snapshot.invitations.find((i) => i.emailMessageId === email.id);
            return (
              <div
                key={email.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{email.subject}</h3>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {email.fromName} ({email.fromEmail || 'manual input'}) ·{' '}
                      {CLASSIFICATION_LABELS[email.classification]} · Confidence{' '}
                      <span className="font-mono tabular-nums">
                        {Math.round(email.confidence * 100)}%
                      </span>{' '}
                      · {new Date(email.receivedAt).toLocaleString()}
                    </div>
                  </div>
                  {linkedInv && linkedInv.status !== 'scheduled' && (
                    <button
                      type="button"
                      onClick={() => onOpenSlotModal(linkedInv)}
                      className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
                    >
                      Select Interview Slot
                    </button>
                  )}
                </div>
                <p className="text-sm text-slate-700">{email.summary}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function InterviewSchedulerView({
  snapshot,
  onOpenSlotModal,
  onUpdateScheduleStatus,
  onNavigateSettings,
}: {
  snapshot: DashboardSnapshot;
  onOpenSlotModal: (inv: InterviewInvitationRecord) => void;
  onUpdateScheduleStatus: (scheduleId: string, status: string) => Promise<void>;
  onNavigateSettings: () => void;
}) {
  const [tab, setTab] = useState<'upcoming' | 'pending' | 'conflicts' | 'completed'>('upcoming');

  const pendingInvitations = snapshot.invitations.filter(
    (i) => i.status === 'pending_review' || i.status === 'slot_selected_pending_confirm'
  );
  const conflictingInvitations = snapshot.invitations.filter(
    (i) => i.status === 'conflict_detected'
  );
  const upcomingSchedules = snapshot.schedules.filter((s) => s.status === 'upcoming');
  const rescheduleSchedules = snapshot.schedules.filter(
    (s) => s.status === 'reschedule_requested'
  );
  const completedSchedules = snapshot.schedules.filter((s) => s.status === 'completed');

  const prefs = snapshot.preferences;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Interview Automation &amp; Scheduling
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Timezone: <span className="font-mono">{prefs.timezone}</span> · Window:{' '}
            <span className="font-mono tabular-nums">
              {prefs.windowStartHour}–{prefs.windowEndHour}
            </span>{' '}
            · Preferred: {prefs.preferredDays.join(', ')} · Min notice:{' '}
            <span className="font-mono tabular-nums">{prefs.minNoticeHours}h</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateSettings}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          Configure Rules &amp; Auto-Schedule
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {[
          { id: 'upcoming', label: `Upcoming (${upcomingSchedules.length})` },
          { id: 'pending', label: `Pending Invites (${pendingInvitations.length})` },
          {
            id: 'conflicts',
            label: `Conflicts & Reschedules (${conflictingInvitations.length + rescheduleSchedules.length})`,
          },
          { id: 'completed', label: `Completed (${completedSchedules.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as any)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
              tab === item.id
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'upcoming' && (
        <div className="space-y-4">
          {upcomingSchedules.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
              No upcoming interviews scheduled yet.
            </div>
          ) : (
            upcomingSchedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    {sch.companyName} — {sch.jobTitle}
                  </h2>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    {new Intl.DateTimeFormat('en-IN', {
                      timeZone: sch.timezone || 'Asia/Kolkata',
                      dateStyle: 'full',
                      timeStyle: 'short',
                    }).format(new Date(sch.startTimeIso))}{' '}
                    ({sch.timezone})
                  </div>
                  <div className="text-xs text-slate-500">
                    Round: {sch.interviewRound} · Format: {sch.interviewType} · Location/Link:{' '}
                    {sch.meetingLinkOrLocation} · Calendar:{' '}
                    {sch.calendarEventId ? 'Synced to Google Calendar' : 'Local Schedule'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {sch.calendarHtmlLink && (
                    <a
                      href={sch.calendarHtmlLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Calendar <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onUpdateScheduleStatus(sch.id, 'reschedule_requested')}
                    className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap shrink-0"
                  >
                    Request Reschedule
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateScheduleStatus(sch.id, 'completed')}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
                  >
                    Mark Completed
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'pending' && (
        <div className="space-y-4">
          {pendingInvitations.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
              No pending interview invitations awaiting slot confirmation.
            </div>
          ) : (
            pendingInvitations.map((inv) => (
              <div
                key={inv.id}
                className="rounded-xl border border-slate-200 bg-white p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="space-y-1">
                  <h2 className="text-lg font-bold text-slate-900">
                    {inv.companyName} — {inv.jobTitle}
                  </h2>
                  <div className="text-xs text-slate-500">
                    Date: {inv.interviewDate} · Format: {inv.interviewType} ·{' '}
                    {inv.selectionDeadline ? `Deadline: ${inv.selectionDeadline}` : 'No deadline stated'}
                  </div>
                  {inv.recommendedSlot && (
                    <div className="text-xs font-medium text-indigo-700 mt-1">
                      Recommended Slot: {inv.recommendedSlot.label} (Score {inv.recommendedSlot.score}%)
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenSlotModal(inv)}
                  className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
                >
                  Review &amp; Confirm Slot
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'conflicts' && (
        <div className="space-y-4">
          {conflictingInvitations.length === 0 && rescheduleSchedules.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
              No scheduling conflicts or reschedule requests detected.
            </div>
          ) : (
            <>
              {conflictingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="rounded-xl border border-red-200 bg-white p-6 space-y-3"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5" /> Calendar Conflict Detected
                      </div>
                      <h2 className="text-lg font-bold text-slate-900 mt-1">
                        {inv.companyName} — {inv.jobTitle}
                      </h2>
                      <p className="text-xs text-slate-600 mt-1">
                        {inv.alternativeRecommendation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSlotModal(inv)}
                      className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Inspect Slots
                    </button>
                  </div>
                </div>
              ))}
              {rescheduleSchedules.map((sch) => (
                <div
                  key={sch.id}
                  className="rounded-xl border border-amber-200 bg-white p-6 flex items-center justify-between gap-4"
                >
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      {sch.companyName} — {sch.jobTitle}
                    </h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      Reschedule requested · Original:{' '}
                      {new Date(sch.startTimeIso).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateScheduleStatus(sch.id, 'upcoming')}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    Restore to Upcoming
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {tab === 'completed' && (
        <div className="space-y-4">
          {completedSchedules.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600">
              No completed interviews yet.
            </div>
          ) : (
            completedSchedules.map((sch) => (
              <div
                key={sch.id}
                className="rounded-xl border border-slate-200 bg-white p-5 flex items-center justify-between"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {sch.companyName} — {sch.jobTitle}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    {sch.interviewRound} · {new Date(sch.startTimeIso).toLocaleString()}
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700">Completed</span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function CalendarView({
  snapshot,
  hasGoogleConnected,
  onSyncCalendar,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  hasGoogleConnected: boolean;
  onSyncCalendar: () => Promise<void>;
  isBusy: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Google Calendar &amp; Availability
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Displays synced events from your primary Google Calendar ({snapshot.preferences.timezone}) alongside scheduled interviews.
          </p>
        </div>
        <button
          type="button"
          onClick={onSyncCalendar}
          disabled={isBusy || !hasGoogleConnected}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          {isBusy ? 'Syncing...' : 'Sync Google Calendar'}
        </button>
      </div>

      {!hasGoogleConnected && (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 text-xs text-slate-700">
          Connect your Google Account in the top bar to read your real calendar availability and create interview events automatically.
        </div>
      )}

      {snapshot.calendarEvents.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-2">
          <CalendarIcon className="h-7 w-7 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-700">No calendar events synced yet.</p>
          <p className="text-xs text-slate-500">
            Click Sync Google Calendar after signing in with Google to inspect your schedule.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {snapshot.calendarEvents.map((ev) => (
            <div key={ev.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-slate-900">{ev.summary}</div>
                <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {new Intl.DateTimeFormat('en-IN', {
                    timeZone: snapshot.preferences.timezone || 'Asia/Kolkata',
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  }).format(new Date(ev.startIso))}{' '}
                  –{' '}
                  {new Intl.DateTimeFormat('en-IN', {
                    timeZone: snapshot.preferences.timezone || 'Asia/Kolkata',
                    timeStyle: 'short',
                  }).format(new Date(ev.endIso))}
                  {ev.location ? ` · ${ev.location}` : ''}
                </div>
              </div>
              {ev.htmlLink && (
                <a
                  href={ev.htmlLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline shrink-0"
                >
                  Open <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AssistantView({
  snapshot,
  onRunCommand,
  isBusy,
  onNavigate,
}: {
  snapshot: DashboardSnapshot;
  onRunCommand: (command: string) => Promise<CrewCommandResponse>;
  isBusy: boolean;
  onNavigate: (tab: string) => void;
}) {
  const [commandInput, setCommandInput] = useState('');
  const [history, setHistory] = useState<
    Array<{
      role: 'user' | 'assistant';
      text: string;
      lang?: 'en' | 'ta';
      crew?: CrewCommandResponse;
    }>
  >([]);
  const voice = useVoiceAssistant();

  const submitCommand = async (rawCmd: string) => {
    const cmd = rawCmd.trim();
    if (!cmd || isBusy) return;
    setCommandInput('');
    setHistory((prev) => [...prev, { role: 'user', text: cmd }]);
    try {
      const result = await onRunCommand(cmd);
      setHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: result.assistantReply,
          lang: result.detectedLanguage,
          crew: result,
        },
      ]);
      if (snapshot.preferences.voiceResponsesEnabled) {
        voice.speakText(result.assistantReply, result.detectedLanguage);
      }
    } catch (err: any) {
      setHistory((prev) => [
        ...prev,
        { role: 'assistant', text: err?.message || 'Command failed.' },
      ]);
    }
  };

  const quickCommands = [
    'Find internships suitable for my resume.',
    'Find companies hiring Python developers.',
    'Compare companies based on my technical skills.',
    'Check whether any company has replied.',
    'Show my upcoming interviews.',
    'என் resume-க்கு ஏற்ற internship கண்டுபிடி.',
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Career Assistant &amp; Multi-Agent Crew Console
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Issue natural language commands by voice or text in English or Tamil to orchestrate all six agents.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => voice.setSpeechLang('en-IN')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                voice.speechLang === 'en-IN'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              English Voice
            </button>
            <button
              type="button"
              onClick={() => voice.setSpeechLang('ta-IN')}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                voice.speechLang === 'ta-IN'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600'
              }`}
            >
              தமிழ் Voice
            </button>
          </div>
          {voice.isSpeaking && (
            <button
              type="button"
              onClick={voice.stopSpeaking}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0"
            >
              <VolumeX className="h-3.5 w-3.5" /> Stop Audio
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white flex flex-col min-h-[460px]">
          <div className="p-4 border-b border-slate-100 flex flex-wrap gap-2">
            {quickCommands.map((qc) => (
              <button
                key={qc}
                type="button"
                disabled={isBusy}
                onClick={() => submitCommand(qc)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/40 text-left"
              >
                {qc}
              </button>
            ))}
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px]">
            {history.length === 0 ? (
              <div className="text-center py-12 text-sm text-slate-500">
                Click the microphone or type a command to orchestrate Resume Analysis, Company Discovery, Skill Matching, Applications, or Interview Scheduling.
              </div>
            ) : (
              history.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl p-4 text-sm ${
                    item.role === 'user'
                      ? 'bg-indigo-600 text-white ml-10'
                      : 'bg-slate-50 border border-slate-200 text-slate-800 mr-6 space-y-2'
                  }`}
                >
                  <div className="leading-relaxed">{item.text}</div>
                  {item.crew && (
                    <div className="border-t border-slate-200 pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        Crew Run {item.crew.crewRunId} · {item.crew.stepsExecuted.length} agent steps
                      </span>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => voice.speakText(item.text, item.lang || 'en')}
                          className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                        >
                          <Volume2 className="h-3.5 w-3.5" /> Speak
                        </button>
                        {item.crew.suggestedTab && (
                          <button
                            type="button"
                            onClick={() => onNavigate(item.crew!.suggestedTab!)}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            View Results
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {voice.voiceError && (
            <div className="px-4 py-2 text-xs text-red-700 bg-red-50 border-t border-red-200">
              {voice.voiceError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitCommand(commandInput);
            }}
            className="border-t border-slate-200 p-3 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={() =>
                voice.isListening
                  ? voice.stopListening()
                  : voice.startListening((finalText) => submitCommand(finalText))
              }
              className={`rounded-lg p-2.5 border transition-colors shrink-0 ${
                voice.isListening
                  ? 'border-red-500 bg-red-50 text-red-600'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title={voice.isListening ? 'Stop listening' : 'Speak voice command'}
              aria-label="Toggle voice input"
            >
              {voice.isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
            <input
              type="text"
              value={voice.isListening && voice.transcript ? voice.transcript : commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder={
                voice.isListening
                  ? 'Listening... speak in English or Tamil'
                  : 'Type or speak a career command...'
              }
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Send className="h-3.5 w-3.5" />
              {isBusy ? 'Running...' : 'Run Crew'}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Sequential Crew Execution Logs
          </h2>
          {snapshot.agentLogs.length === 0 ? (
            <p className="text-xs text-slate-500">
              No agent executions recorded yet. Issue a command to trace collaboration across agents.
            </p>
          ) : (
            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
              {snapshot.agentLogs.slice(0, 15).map((log) => (
                <div
                  key={log.id}
                  className="border-b border-slate-100 pb-2.5 last:border-0 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{log.agentName}</span>
                    <span
                      className={`font-mono tabular-nums ${
                        log.status === 'failed' ? 'text-red-600' : 'text-emerald-700'
                      }`}
                    >
                      {log.durationMs}ms
                    </span>
                  </div>
                  <div className="text-slate-700">{log.taskName}</div>
                  <div className="text-slate-500">{log.outputSummary}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function NotificationsView({
  snapshot,
  onMarkAllRead,
  onGenerateSummary,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  onMarkAllRead: () => Promise<void>;
  onGenerateSummary: () => Promise<void>;
  isBusy: boolean;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agent 6: Notifications &amp; Reminders
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time alerts for new matched openings, submitted applications, company responses, and upcoming interviews.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGenerateSummary}
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Clock className="h-3.5 w-3.5" /> Daily Summary
          </button>
          <button
            type="button"
            onClick={onMarkAllRead}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      {snapshot.notifications.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-2">
          <Bell className="h-7 w-7 text-slate-400 mx-auto" />
          <p className="text-sm text-slate-600">No notifications yet.</p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {snapshot.notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex items-start justify-between gap-4 ${
                n.isRead ? 'bg-white' : 'bg-indigo-50/35'
              }`}
            >
              <div className="space-y-1">
                <div className="text-sm font-semibold text-slate-900">
                  {n.title} {!n.isRead && <span className="text-indigo-600">· New</span>}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">{n.message}</p>
              </div>
              <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
                {new Date(n.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SettingsView({
  snapshot,
  hasGoogleConnected,
  onSavePreferences,
  onSignInGoogle,
  onSignOutGoogle,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  hasGoogleConnected: boolean;
  onSavePreferences: (patch: Partial<UserPreferencesRecord>) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOutGoogle: () => Promise<void>;
  isBusy: boolean;
}) {
  const [prefs, setPrefs] = useState(snapshot.preferences);
  const allDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const toggleDay = (day: string) => {
    setPrefs((prev) => ({
      ...prev,
      preferredDays: prev.preferredDays.includes(day)
        ? prev.preferredDays.filter((d) => d !== day)
        : [...prev.preferredDays, day],
    }));
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings, Permissions &amp; Scheduling Controls
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your Google Workspace connection, interview availability rules, timezone, and automation guardrails.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">
          Google Account, Gmail &amp; Calendar Permissions
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="text-sm text-slate-700">
            {hasGoogleConnected ? (
              <div>
                Connected as <span className="font-semibold">{snapshot.user.email}</span> · Gmail Read/Send &amp; Google Calendar Read/Write active.
              </div>
            ) : (
              <div>
                Not connected to Google Workspace. Sign in to enable Gmail reply monitoring, email sending, and Calendar booking.
              </div>
            )}
          </div>
          {hasGoogleConnected ? (
            <button
              type="button"
              onClick={onSignOutGoogle}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Disconnect Google
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignInGoogle}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
            >
              Connect Google Account
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <h2 className="text-base font-semibold text-slate-900">
          Interview Scheduling Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Timezone
            </label>
            <select
              value={prefs.timezone}
              onChange={(e) => setPrefs({ ...prefs, timezone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
              <option value="UTC">UTC</option>
              <option value="America/New_York">America/New_York (EST/EDT)</option>
              <option value="America/Los_Angeles">America/Los_Angeles (PST/PDT)</option>
              <option value="Europe/London">Europe/London (GMT/BST)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Minimum Notice Period (hours)
            </label>
            <input
              type="number"
              min={1}
              max={168}
              value={prefs.minNoticeHours}
              onChange={(e) =>
                setPrefs({ ...prefs, minNoticeHours: Number(e.target.value) || 24 })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preferred Start Time
            </label>
            <input
              type="time"
              value={prefs.windowStartHour}
              onChange={(e) => setPrefs({ ...prefs, windowStartHour: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Preferred End Time
            </label>
            <input
              type="time"
              value={prefs.windowEndHour}
              onChange={(e) => setPrefs({ ...prefs, windowEndHour: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 font-mono"
            />
          </div>
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-700 mb-2">Preferred Interview Days</div>
          <div className="flex flex-wrap gap-2">
            {allDays.map((day) => {
              const active = prefs.preferredDays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-100 pt-4 space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.autoSchedulePreApproved}
              onChange={(e) =>
                setPrefs({ ...prefs, autoSchedulePreApproved: e.target.checked })
              }
              className="mt-1"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Enable Pre-Approved Automatic Interview Scheduling
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                When enabled, conflict-free interview invitations fitting your preferred days, hours, and notice window are booked automatically on Google Calendar. Job applications still always require explicit manual approval before submission.
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.voiceResponsesEnabled}
              onChange={(e) =>
                setPrefs({ ...prefs, voiceResponsesEnabled: e.target.checked })
              }
              className="mt-1"
            />
            <div>
              <div className="text-sm font-semibold text-slate-900">
                Speak Assistant Replies Aloud (Text-to-Speech)
              </div>
              <div className="text-xs text-slate-500 mt-0.5">
                Automatically read responses from Agent 6 in English or Tamil.
              </div>
            </div>
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onSavePreferences(prefs)}
            className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isBusy ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>
    </div>
  );
}
