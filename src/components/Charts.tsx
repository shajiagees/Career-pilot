import type {
  ApplicationRecord,
  ExtractedSkillRecord,
  JobListingRecord,
} from '../types/career';

export function CompatibilityBreakdownBar({
  job,
}: {
  job: JobListingRecord;
}) {
  const b = job.scoreBreakdown;
  const total = Math.max(1, job.compatibilityScore);
  const segments = [
    { label: 'Skills', val: b.technicalOverlap, max: 50, color: 'bg-indigo-600' },
    { label: 'Eligibility', val: b.eligibilityFit, max: 20, color: 'bg-blue-500' },
    { label: 'Projects', val: b.projectAlignment, max: 20, color: 'bg-violet-500' },
    { label: 'Location', val: b.locationAndMode, max: 10, color: 'bg-sky-400' },
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex h-2 w-full overflow-hidden rounded bg-slate-100">
        {segments.map((seg) => (
          <div
            key={seg.label}
            style={{ width: `${Math.min(100, (seg.val / 100) * 100)}%` }}
            className={`${seg.color} transition-all duration-200`}
            title={`${seg.label}: ${seg.val}/${seg.max}`}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 font-mono tabular-nums">
        {segments.map((seg) => (
          <span key={seg.label}>
            {seg.label} {seg.val}/{seg.max}
          </span>
        ))}
        <span className="ml-auto font-semibold text-slate-900">{total}%</span>
      </div>
    </div>
  );
}

export function PipelineFunnelChart({
  applications,
  jobsCount,
  interviewsCount,
}: {
  applications: ApplicationRecord[];
  jobsCount: number;
  interviewsCount: number;
}) {
  const submitted = applications.filter((a) => a.status !== 'draft_pending_approval').length;
  const shortlisted = applications.filter(
    (a) => a.status === 'shortlisted' || a.status === 'interview_invited'
  ).length;

  const stages = [
    { label: 'Discovered Roles', value: jobsCount, color: '#6366F1' },
    { label: 'Drafts & Sent', value: applications.length, color: '#3B82F6' },
    { label: 'Submitted', value: submitted, color: '#2563EB' },
    { label: 'Shortlisted', value: shortlisted, color: '#7C3AED' },
    { label: 'Interviews', value: interviewsCount, color: '#16A34A' },
  ];
  const maxVal = Math.max(1, ...stages.map((s) => s.value));

  return (
    <div className="space-y-3">
      {stages.map((stage) => {
        const pct = Math.round((stage.value / maxVal) * 100);
        return (
          <div key={stage.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">{stage.label}</span>
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {stage.value}
              </span>
            </div>
            <div className="h-2.5 w-full rounded bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded transition-all duration-300"
                style={{
                  width: `${stage.value === 0 ? 0 : Math.max(4, pct)}%`,
                  backgroundColor: stage.color,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SkillDistributionChart({
  skills,
}: {
  skills: ExtractedSkillRecord[];
}) {
  const categories: Array<{ key: ExtractedSkillRecord['category']; label: string }> = [
    { key: 'language', label: 'Languages' },
    { key: 'framework', label: 'Frameworks' },
    { key: 'database', label: 'Databases' },
    { key: 'cloud_devops', label: 'Cloud & DevOps' },
    { key: 'ai_ml', label: 'AI / ML' },
    { key: 'tool', label: 'Tools' },
    { key: 'soft_skill', label: 'Soft Skills' },
  ];

  const counts = categories.map((cat) => ({
    ...cat,
    count: skills.filter((s) => s.category === cat.key).length,
  }));
  const maxCount = Math.max(1, ...counts.map((c) => c.count));

  if (skills.length === 0) {
    return (
      <p className="text-sm text-slate-500 py-6 text-center">
        Upload a resume to visualize extracted skill distribution.
      </p>
    );
  }

  return (
    <div className="space-y-2.5">
      {counts.map((c) => (
        <div key={c.key} className="grid grid-cols-[120px_1fr_36px] items-center gap-3 text-xs">
          <span className="text-slate-600 truncate">{c.label}</span>
          <div className="h-2 rounded bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded bg-indigo-600 transition-all duration-300"
              style={{ width: `${c.count === 0 ? 0 : Math.max(6, (c.count / maxCount) * 100)}%` }}
            />
          </div>
          <span className="text-right font-mono tabular-nums font-medium text-slate-800">
            {c.count}
          </span>
        </div>
      ))}
    </div>
  );
}
