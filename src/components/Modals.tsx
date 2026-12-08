import { useState } from 'react';
import { X, Send, ExternalLink, Calendar, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ApplicationRecord, InterviewInvitationRecord } from '../types/career';

export function ApplicationApprovalModal({
  application,
  hasGmailConnected,
  isSubmitting,
  onClose,
  onApproveSubmit,
}: {
  application: ApplicationRecord;
  hasGmailConnected: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onApproveSubmit: (payload: {
    recipientEmail: string;
    emailSubject: string;
    emailBody: string;
    deliveryMode: 'gmail' | 'portal_confirmed';
  }) => Promise<void>;
}) {
  const [recipientEmail, setRecipientEmail] = useState(application.recipientEmail || '');
  const [emailSubject, setEmailSubject] = useState(application.emailSubject);
  const [emailBody, setEmailBody] = useState(application.emailBody);
  const [deliveryMode, setDeliveryMode] = useState<'gmail' | 'portal_confirmed'>(
    application.recipientEmail && hasGmailConnected ? 'gmail' : 'portal_confirmed'
  );
  const [localError, setLocalError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setLocalError(null);
    if (deliveryMode === 'gmail') {
      if (!hasGmailConnected) {
        setLocalError(
          'Please connect your Google Account in the top bar first to send via Gmail, or confirm submission via the company portal.'
        );
        return;
      }
      if (!recipientEmail.includes('@')) {
        setLocalError('Enter a valid recruiter or hiring email address to send via Gmail.');
        return;
      }
    }
    try {
      await onApproveSubmit({
        recipientEmail: recipientEmail.trim(),
        emailSubject: emailSubject.trim(),
        emailBody: emailBody.trim(),
        deliveryMode,
      });
    } catch (err: any) {
      setLocalError(err?.message || 'Submission failed.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="approval-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="approval-modal-title" className="text-lg font-semibold text-slate-900">
              Review &amp; Approve Application
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {application.companyName} · {application.jobTitle} · Resume: {application.attachedResumeName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2">
            <div className="text-xs font-semibold text-slate-700">
              Tailored Resume Summary (Factual Only)
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">{application.tailoredSummary}</p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">Delivery Method</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setDeliveryMode('gmail')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  deliveryMode === 'gmail'
                    ? 'border-indigo-600 bg-indigo-50/60'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">Send via Gmail</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {hasGmailConnected
                    ? 'Sends directly from your connected Gmail account.'
                    : 'Requires Google Sign-In with Gmail permission.'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setDeliveryMode('portal_confirmed')}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  deliveryMode === 'portal_confirmed'
                    ? 'border-indigo-600 bg-indigo-50/60'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="text-sm font-semibold text-slate-900">Apply via Career Portal</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Open official career page and record confirmed submission.
                </div>
              </button>
            </div>
          </div>

          {deliveryMode === 'portal_confirmed' && application.applyUrl && (
            <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3">
              <div className="text-xs text-slate-700">
                Official portal: <span className="font-mono">{application.applyUrl}</span>
              </div>
              <a
                href={application.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0 ml-3"
              >
                Open Portal <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          )}

          {deliveryMode === 'gmail' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Recipient Hiring Email
              </label>
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="careers@company.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Subject / Cover Letter Title
            </label>
            <input
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Application Email &amp; Cover Letter Content
            </label>
            <textarea
              rows={8}
              value={emailBody}
              onChange={(e) => setEmailBody(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 leading-relaxed focus:border-indigo-600 focus:outline-none"
            />
          </div>

          {localError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {localError}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            {isSubmitting
              ? 'Submitting...'
              : deliveryMode === 'gmail'
                ? 'Approve & Send via Gmail'
                : 'Approve & Mark Submitted'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function InterviewSlotConfirmModal({
  invitation,
  hasGoogleConnected,
  isConfirming,
  onClose,
  onConfirm,
}: {
  invitation: InterviewInvitationRecord;
  hasGoogleConnected: boolean;
  isConfirming: boolean;
  onClose: () => void;
  onConfirm: (payload: {
    invitationId: string;
    slotStartIso: string;
    slotEndIso: string;
    interviewRound: string;
    sendReplyEmail: boolean;
  }) => Promise<void>;
}) {
  const defaultSlot = invitation.recommendedSlot || invitation.availableSlots[0] || null;
  const [selectedStart, setSelectedStart] = useState(defaultSlot?.startIso || '');
  const [interviewRound, setInterviewRound] = useState('Technical Interview');
  const [sendReplyEmail, setSendReplyEmail] = useState(
    Boolean(hasGoogleConnected && invitation.recipientEmail)
  );
  const [error, setError] = useState<string | null>(null);

  const selectedSlot = invitation.availableSlots.find((s) => s.startIso === selectedStart);

  const handleConfirm = async () => {
    setError(null);
    if (!selectedSlot) {
      setError('Please select an interview time slot.');
      return;
    }
    try {
      await onConfirm({
        invitationId: invitation.id,
        slotStartIso: selectedSlot.startIso,
        slotEndIso: selectedSlot.endIso,
        interviewRound: interviewRound.trim() || 'Interview Round',
        sendReplyEmail,
      });
    } catch (err: any) {
      setError(err?.message || 'Could not confirm interview slot.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="slot-modal-title"
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="slot-modal-title" className="text-lg font-semibold text-slate-900">
              Confirm Interview Slot
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {invitation.companyName} · {invitation.jobTitle} · {invitation.interviewType}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="text-xs text-slate-600 space-y-1">
            <div>
              <span className="font-semibold text-slate-800">Location / Meeting Link:</span>{' '}
              {invitation.meetingLinkOrLocation}
            </div>
            {invitation.selectionDeadline && (
              <div>
                <span className="font-semibold text-slate-800">Selection Deadline:</span>{' '}
                {invitation.selectionDeadline}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">Available Time Slots</div>
            {invitation.availableSlots.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                No explicit ISO slots were found in the invitation. Review the original email in Email Responses.
              </div>
            ) : (
              <div className="space-y-2">
                {invitation.availableSlots.map((slot) => (
                  <label
                    key={slot.startIso}
                    className={`flex items-start justify-between gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${
                      selectedStart === slot.startIso
                        ? 'border-indigo-600 bg-indigo-50/60'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <input
                        type="radio"
                        name="interviewSlot"
                        checked={selectedStart === slot.startIso}
                        onChange={() => setSelectedStart(slot.startIso)}
                        className="mt-0.5"
                      />
                      <div>
                        <div className="text-sm font-medium text-slate-900 font-mono tabular-nums">
                          {slot.label}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {slot.hasCalendarConflict
                            ? `Conflict: ${slot.conflictDetail}`
                            : slot.fitsPreferences
                              ? 'Matches your preferred days & hours · No conflict'
                              : 'No calendar conflict (outside preferred window)'}
                        </div>
                      </div>
                    </div>
                    <div className="text-xs font-semibold shrink-0">
                      {slot.hasCalendarConflict ? (
                        <span className="inline-flex items-center gap-1 text-red-600">
                          <AlertTriangle className="h-3.5 w-3.5" /> Conflict
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Fit {slot.score}%
                        </span>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Interview Round Label
            </label>
            <input
              type="text"
              value={interviewRound}
              onChange={(e) => setInterviewRound(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={sendReplyEmail}
              disabled={!hasGoogleConnected || !invitation.recipientEmail}
              onChange={(e) => setSendReplyEmail(e.target.checked)}
            />
            <span>
              Send slot confirmation reply via Gmail{' '}
              {invitation.recipientEmail ? `to ${invitation.recipientEmail}` : '(no sender email)'}
            </span>
          </label>

          {!hasGoogleConnected && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
              Google Calendar is not connected in this session. Confirming will save the interview to your dashboard schedule; connect Google in the top bar to push to Google Calendar.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirming}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isConfirming || !selectedSlot}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Calendar className="h-3.5 w-3.5" />
            {isConfirming ? 'Booking...' : 'Confirm & Schedule Interview'}
          </button>
        </div>
      </div>
    </div>
  );
}
