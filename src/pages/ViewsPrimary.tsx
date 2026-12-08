import { useState, type ChangeEvent } from 'react';
import {
  Upload,
  FileText,
  Search,
  ExternalLink,
  CheckCircle2,
  XCircle,
  ArrowUpRight,
  Sparkles,
  Send,
  RefreshCw,
} from 'lucide-react';
import type {
  ApplicationRecord,
  DashboardSnapshot,
  JobListingRecord,
} from '../types/career';
import {
  CompatibilityBreakdownBar,
  PipelineFunnelChart,
  SkillDistributionChart,
} from '../components/Charts';

export function OverviewView({
  snapshot,
  onNavigate,
  onRunDiscovery,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  onNavigate: (tab: string) => void;
  onRunDiscovery: (query: string) => Promise<void>;
  isBusy: boolean;
}) {
  const [quickQuery, setQuickQuery] = useState('');
  const { stats } = snapshot;

  const statItems = [
    { label: 'Total Applications', value: stats.totalApplications, tab: 'applications' },
    { label: 'Submitted', value: stats.submittedApplications, tab: 'applications' },
    { label: 'Shortlisted', value: stats.shortlistedApplications, tab: 'applications' },
    { label: 'Interview Invitations', value: stats.interviewInvitations, tab: 'interviews' },
    { label: 'Upcoming Interviews', value: stats.upcomingInterviews, tab: 'interviews' },
    { label: 'Resume Match Score', value: `${stats.resumeMatchScore}%`, tab: 'resume' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Career Automation Overview
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Six specialized Gemini agents orchestrating resume analysis, live company discovery, applications, and interview scheduling.
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (quickQuery.trim()) onRunDiscovery(quickQuery.trim());
          }}
          className="flex items-center gap-2 w-full lg:w-auto"
        >
          <input
            type="text"
            value={quickQuery}
            onChange={(e) => setQuickQuery(e.target.value)}
            placeholder="Discover roles (e.g. Python Intern Bengaluru)"
            className="w-full lg:w-72 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isBusy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Search className="h-3.5 w-3.5" />
            {isBusy ? 'Running...' : 'Discover'}
          </button>
        </form>
      </div>

      {/* Live Computed Statistics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {statItems.map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={() => onNavigate(item.tab)}
            className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 transition-colors"
          >
            <div className="text-xs font-medium text-slate-500">{item.label}</div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 font-mono tabular-nums">
              {item.value}
            </div>
          </button>
        ))}
      </div>

      {/* Main Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Application Funnel</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live conversion across discovery, drafts, submissions, and interviews
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('applications')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              Open Tracker
            </button>
          </div>
          <PipelineFunnelChart
            applications={snapshot.applications}
            jobsCount={snapshot.jobs.length}
            interviewsCount={snapshot.schedules.length}
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Skill Inventory Breakdown</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {snapshot.latestResume
                  ? `Extracted from ${snapshot.latestResume.fileName}`
                  : 'No resume uploaded yet'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('resume')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              Resume Analyzer
            </button>
          </div>
          <SkillDistributionChart skills={snapshot.skills} />
        </div>
      </div>

      {/* Top Ranked Roles & Recent Agent Crew Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Top Compatible Roles</h2>
            <button
              type="button"
              onClick={() => onNavigate('jobs')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              View All ({snapshot.jobs.length})
            </button>
          </div>
          {snapshot.jobs.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-slate-500">
                No companies or internships discovered yet. Upload your resume and run Company Discovery.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('resume')}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Upload Resume First
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {snapshot.jobs.slice(0, 4).map((job) => (
                <div key={job.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {job.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {job.companyName} · {job.workMode} · {job.location}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-bold text-indigo-700 font-mono tabular-nums">
                      {job.compatibilityScore}%
                    </div>
                    <div className="text-[11px] text-slate-400">match</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900">Recent Agent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap shrink-0"
            >
              Open Crew Console
            </button>
          </div>
          {snapshot.agentLogs.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500">
                Agent execution logs will appear here as you run resume analysis, discovery, matching, or inbox sync.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {snapshot.agentLogs.slice(0, 5).map((log) => (
                <div key={log.id} className="py-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">{log.agentName}</span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {log.durationMs}ms · {log.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 truncate">{log.outputSummary}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function ResumeAnalyzerView({
  snapshot,
  onAnalyzeResume,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  onAnalyzeResume: (payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    plainText?: string;
  }) => Promise<void>;
  isBusy: boolean;
}) {
  const [pastedText, setPastedText] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setFileError('Resume file must be smaller than 10 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64Data = result.includes(',') ? result.split(',')[1] : result;
      try {
        await onAnalyzeResume({
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
        });
      } catch (err: any) {
        setFileError(err?.message || 'Resume analysis failed.');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAnalyzeText = async () => {
    setFileError(null);
    if (pastedText.trim().length < 40) {
      setFileError('Please paste at least a short resume summary and skills list (40+ characters).');
      return;
    }
    try {
      await onAnalyzeResume({
        fileName: 'pasted_resume.txt',
        mimeType: 'text/plain',
        plainText: pastedText.trim(),
      });
      setPastedText('');
    } catch (err: any) {
      setFileError(err?.message || 'Resume analysis failed.');
    }
  };

  const { latestResume, profile, skills } = snapshot;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Agent 1: Resume Analyzer
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Upload a PDF, DOCX, or TXT resume—or paste resume text—to build your structured candidate profile and skill matrix.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Upload PDF or DOCX Resume</h2>
          <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors">
            <Upload className="h-7 w-7 text-indigo-600 mb-3" />
            <span className="text-sm font-semibold text-slate-900">
              {isBusy ? 'Analyzing resume with Gemini...' : 'Select PDF, DOCX, or TXT file'}
            </span>
            <span className="text-xs text-slate-500 mt-1">
              Supports multi-column PDFs and Word documents up to 10 MB
            </span>
            <input
              type="file"
              accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              onChange={handleFileUpload}
              disabled={isBusy}
              className="hidden"
            />
          </label>
          {latestResume && (
            <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                <FileText className="h-4 w-4 text-indigo-600" />
                Active: {latestResume.fileName}
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {new Date(latestResume.uploadedAt).toLocaleString()}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Or Paste Resume Content</h2>
          <textarea
            rows={5}
            value={pastedText}
            onChange={(e) => setPastedText(e.target.value)}
            placeholder="Paste your skills, education, projects, and experience here..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-indigo-600 focus:outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAnalyzeText}
              disabled={isBusy}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isBusy ? 'Analyzing...' : 'Analyze Resume Text'}
            </button>
          </div>
        </div>
      </div>

      {fileError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {fileError}
        </div>
      )}

      {profile && latestResume ? (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">{profile.fullName}</h2>
                <p className="text-sm text-slate-600 mt-0.5">{profile.headline}</p>
                <div className="text-xs text-slate-500 mt-2">
                  {[profile.email, profile.phone, profile.location, profile.workModePreference]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <div className="text-left md:text-right shrink-0">
                <div className="text-xs font-medium text-slate-500">Readiness Score</div>
                <div className="text-3xl font-bold text-indigo-600 font-mono tabular-nums">
                  {latestResume.overallScore}%
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Profile Summary</div>
                <p className="text-sm text-slate-700 leading-relaxed">{profile.summary}</p>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 mb-1">Target Roles</div>
                <p className="text-sm font-medium text-slate-800">
                  {profile.targetRoles.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-4">
                Extracted Skills ({skills.length})
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 pr-4 font-semibold">Skill</th>
                      <th className="py-2 pr-4 font-semibold">Category</th>
                      <th className="py-2 font-semibold text-right">Proficiency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {skills.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-4 font-medium text-slate-900">{s.name}</td>
                        <td className="py-2 pr-4 text-xs text-slate-600 capitalize">
                          {s.category.replace('_', ' ')}
                        </td>
                        <td className="py-2 text-right text-xs font-mono text-slate-700 capitalize">
                          {s.proficiency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div>
                <h3 className="text-base font-semibold text-slate-900 mb-2">
                  Recommended Skill Additions
                </h3>
                <p className="text-xs text-slate-500 mb-3">
                  Skills commonly requested for your target roles not yet visible on your resume:
                </p>
                {latestResume.missingSkills.length === 0 ? (
                  <p className="text-xs text-slate-500">No critical gaps flagged.</p>
                ) : (
                  <ul className="space-y-1.5 text-sm text-amber-800">
                    {latestResume.missingSkills.map((ms) => (
                      <li key={ms} className="flex items-center gap-2">
                        <span className="text-amber-600 font-mono">-</span> {ms}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {latestResume.improvementNotes.length > 0 && (
                <div className="border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">
                    Resume Improvement Notes
                  </h4>
                  <ul className="space-y-1.5 text-xs text-slate-600">
                    {latestResume.improvementNotes.map((note, idx) => (
                      <li key={idx}>• {note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Education &amp; Experience</h3>
              <div className="space-y-4">
                {profile.education.map((edu, i) => (
                  <div key={i} className="border-b border-slate-100 pb-3 last:border-0">
                    <div className="text-sm font-semibold text-slate-900">{edu.degree}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {edu.institution} · {edu.year} {edu.scoreOrGpa ? `· ${edu.scoreOrGpa}` : ''}
                    </div>
                  </div>
                ))}
                {profile.experience.map((exp, i) => (
                  <div key={i} className="border-b border-slate-100 pb-3 last:border-0">
                    <div className="text-sm font-semibold text-slate-900">
                      {exp.role} — {exp.organization}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">{exp.duration}</div>
                    <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                      {exp.highlights.map((h, hi) => (
                        <li key={hi}>• {h}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="text-base font-semibold text-slate-900 mb-3">Projects &amp; Certifications</h3>
              <div className="space-y-4">
                {profile.projects.map((proj, i) => (
                  <div key={i} className="border-b border-slate-100 pb-3 last:border-0">
                    <div className="text-sm font-semibold text-slate-900">{proj.title}</div>
                    <p className="text-xs text-slate-600 mt-1">{proj.description}</p>
                    <div className="text-[11px] font-mono text-indigo-700 mt-1.5">
                      {proj.technologies.join(' · ')}
                    </div>
                  </div>
                ))}
                {profile.certifications.length > 0 && (
                  <div className="pt-1">
                    <div className="text-xs font-semibold text-slate-700 mb-1">Certifications</div>
                    <div className="text-xs text-slate-600">
                      {profile.certifications.join(' · ')}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm text-slate-600">
            Upload your resume or paste your profile text above to run Agent 1 and populate your skill matrix.
          </p>
        </div>
      )}
    </div>
  );
}

export function RecommendedCompaniesView({
  snapshot,
  onDiscover,
  onRecalculateMatch,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  onDiscover: (query: string, roleType: string, location: string) => Promise<void>;
  onRecalculateMatch: () => Promise<void>;
  isBusy: boolean;
}) {
  const [query, setQuery] = useState('Python and React software engineering internships');
  const [roleType, setRoleType] = useState('internship');
  const [location, setLocation] = useState(snapshot.profile?.location || 'India / Remote');

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agent 2 &amp; 3: Recommended Companies &amp; Tech Stack Analysis
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Live company discovery grounded in Google Search with transparent tech stack comparison against your resume.
          </p>
        </div>
        {snapshot.jobs.length > 0 && (
          <button
            type="button"
            onClick={onRecalculateMatch}
            disabled={isBusy}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Re-Score Matches
          </button>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDiscover(query, roleType, location);
        }}
        className="rounded-xl border border-slate-200 bg-white p-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
      >
        <div className="md:col-span-5">
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Role / Skill Search Query
          </label>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Role Type</label>
          <select
            value={roleType}
            onChange={(e) => setRoleType(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          >
            <option value="internship">Internship</option>
            <option value="full_time">Full Time</option>
            <option value="any">Any</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Location</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={isBusy}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isBusy ? 'Searching...' : 'Find Companies'}
          </button>
        </div>
      </form>

      {snapshot.companies.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-2">
          <p className="text-sm font-medium text-slate-700">No companies discovered yet.</p>
          <p className="text-xs text-slate-500">
            Click Find Companies above to search live career pages and analyze public tech stacks.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {snapshot.companies.map((company) => {
            const companyJobs = snapshot.jobs.filter((j) => j.companyId === company.id);
            const topJob = companyJobs[0];
            return (
              <div
                key={company.id}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{company.name}</h2>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {company.industry} · {company.stage} · {company.location} · {company.hiringStatus}
                    </div>
                  </div>
                  {topJob && (
                    <div className="text-right shrink-0">
                      <div className="text-2xl font-bold text-indigo-600 font-mono tabular-nums">
                        {topJob.compatibilityScore}%
                      </div>
                      <div className="text-[11px] text-slate-500">compatibility</div>
                    </div>
                  )}
                </div>

                {company.summary && (
                  <p className="text-sm text-slate-700 leading-relaxed">{company.summary}</p>
                )}

                <div>
                  <div className="text-xs font-semibold text-slate-500 mb-1">
                    Verified Tech Stack
                  </div>
                  <div className="text-xs font-mono text-slate-800">
                    {company.techStack.length > 0 ? company.techStack.join(' · ') : 'Listed in role details'}
                  </div>
                </div>

                {topJob && (
                  <div className="border-t border-slate-100 pt-4 space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Why Recommended ({topJob.title})
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {topJob.matchExplanation}
                    </p>
                    <CompatibilityBreakdownBar job={topJob} />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                  {company.careerPageUrl && (
                    <a
                      href={company.careerPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                    >
                      Career Page <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                  {company.sourceRefs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-3 text-slate-500">
                      {company.sourceRefs.slice(0, 2).map((src, idx) => (
                        <a
                          key={idx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 hover:text-slate-900 truncate max-w-[180px]"
                        >
                          Source: {src.title} <ArrowUpRight className="h-3 w-3 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function JobOpportunitiesView({
  snapshot,
  onPrepareApplication,
  onDiscover,
  isBusy,
}: {
  snapshot: DashboardSnapshot;
  onPrepareApplication: (job: JobListingRecord) => Promise<void>;
  onDiscover: (query: string) => Promise<void>;
  isBusy: boolean;
}) {
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'all' | 'remote' | 'hybrid' | 'onsite'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'internship' | 'full_time'>('all');

  const filtered = snapshot.jobs.filter((job) => {
    if (modeFilter !== 'all' && job.workMode !== modeFilter) return false;
    if (typeFilter !== 'all' && job.roleType !== typeFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        job.title.toLowerCase().includes(q) ||
        job.companyName.toLowerCase().includes(q) ||
        job.matchedSkills.some((s) => s.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const alreadyAppliedJobIds = new Set(snapshot.applications.map((a) => a.jobId));

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ranked Job &amp; Internship Opportunities
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Sorted highest to lowest by transparent resume-to-role compatibility score.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter title, company, or skill..."
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:outline-none"
          />
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'remote', 'hybrid', 'onsite'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize whitespace-nowrap shrink-0 ${
                  modeFilter === m
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'internship', 'full_time'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                  typeFilter === t
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'all' ? 'All Roles' : t === 'internship' ? 'Internships' : 'Full-Time'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
          <p className="text-sm text-slate-600">
            {snapshot.jobs.length === 0
              ? 'No verified job opportunities discovered yet.'
              : 'No jobs match your current filters.'}
          </p>
          {snapshot.jobs.length === 0 && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() =>
                onDiscover(
                  snapshot.profile?.targetRoles?.[0] || 'Software Engineering Internships'
                )
              }
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isBusy ? 'Discovering...' : 'Run Company Discovery'}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((job) => {
            const isPrepared = alreadyAppliedJobIds.has(job.id);
            return (
              <div
                key={job.id}
                className="rounded-xl border border-slate-200 bg-white p-6 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{job.title}</h2>
                    <div className="text-xs text-slate-500 mt-1">
                      {job.companyName} · {job.roleType.replace('_', ' ')} · {job.workMode} ·{' '}
                      {job.location} · Deadline: {job.deadline}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div className="text-xl font-bold text-indigo-600 font-mono tabular-nums">
                        {job.compatibilityScore}%
                      </div>
                      <div className="text-[11px] text-slate-500">match</div>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy || isPrepared}
                      onClick={() => onPrepareApplication(job)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-600 whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isPrepared ? 'Draft Ready / Applied' : 'Prepare Application'}
                    </button>
                  </div>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed">{job.description}</p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 border-t border-slate-100 pt-4 text-xs">
                  <div>
                    <div className="font-semibold text-emerald-700 flex items-center gap-1.5 mb-1">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Matching Skills
                    </div>
                    <div className="text-slate-700 font-mono">
                      {job.matchedSkills.length > 0
                        ? job.matchedSkills.join(' · ')
                        : 'No direct overlap identified'}
                    </div>
                  </div>
                  <div>
                    <div className="font-semibold text-amber-700 flex items-center gap-1.5 mb-1">
                      <XCircle className="h-3.5 w-3.5" /> Missing / Gap Skills
                    </div>
                    <div className="text-slate-700 font-mono">
                      {job.missingSkills.length > 0 ? job.missingSkills.join(' · ') : 'None'}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 bg-slate-50 rounded-lg p-3">
                  <span className="font-semibold text-slate-800">Eligibility &amp; Rationale:</span>{' '}
                  {job.eligibility} — {job.matchExplanation}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ApplicationTrackerView({
  snapshot,
  onOpenApproval,
  onUpdateStatus,
}: {
  snapshot: DashboardSnapshot;
  onOpenApproval: (app: ApplicationRecord) => void;
  onUpdateStatus: (appId: string, status: string) => Promise<void>;
}) {
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const filtered = snapshot.applications.filter(
    (app) => statusFilter === 'all' || app.status === statusFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Agent 4: Application Tracker &amp; Approval Queue
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Applications are never sent without your explicit review and confirmation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'draft_pending_approval', label: 'Pending Approval' },
            { id: 'submitted', label: 'Submitted' },
            { id: 'shortlisted', label: 'Shortlisted' },
            { id: 'interview_invited', label: 'Interviewing' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <p className="text-sm text-slate-600">
            No applications in this state. Prepare an application from Job Opportunities first.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                <th className="py-3 px-4 font-semibold">Company &amp; Role</th>
                <th className="py-3 px-4 font-semibold">Resume</th>
                <th className="py-3 px-4 font-semibold">Channel</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold">Updated</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50/60">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{app.companyName}</div>
                    <div className="text-xs text-slate-500">{app.jobTitle}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-700 font-mono">
                    {app.attachedResumeName}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    {app.deliveryMethod === 'gmail' ? 'Gmail' : 'Career Portal'}
                  </td>
                  <td className="py-3.5 px-4">
                    <select
                      value={app.status}
                      onChange={(e) => onUpdateStatus(app.id, e.target.value)}
                      aria-label={`Status for ${app.companyName}`}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                    >
                      <option value="draft_pending_approval">Draft (Pending Approval)</option>
                      <option value="submitted">Submitted</option>
                      <option value="shortlisted">Shortlisted</option>
                      <option value="interview_invited">Interview Invited</option>
                      <option value="assessment_pending">Assessment Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 font-mono tabular-nums">
                    {new Date(app.updatedAt).toLocaleDateString()}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {app.status === 'draft_pending_approval' ? (
                      <button
                        type="button"
                        onClick={() => onOpenApproval(app)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 whitespace-nowrap shrink-0"
                      >
                        <Send className="h-3 w-3" /> Review &amp; Approve
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenApproval(app)}
                        className="text-xs font-semibold text-indigo-600 hover:underline whitespace-nowrap shrink-0"
                      >
                        View Draft
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
