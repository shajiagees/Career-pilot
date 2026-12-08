import crypto from 'crypto';
import { Type } from '@google/genai';
import { dbStore } from '../db/store.ts';
import {
  GEMINI_MODEL,
  ThinkingLevel,
  extractJsonFromText,
  getGeminiClient,
  withRetry,
} from '../services/geminiClient.ts';
import {
  createGoogleCalendarEvent,
  fetchRecentGmailMessages,
  getGoogleCalendarFreeBusy,
  listGoogleCalendarEvents,
  sendGmailMessage,
  type CalendarBusyPeriod,
} from '../integrations/googleWorkspace.ts';
import type {
  AgentExecutionLogRecord,
  ApplicationRecord,
  CrewCommandResponse,
  EmailClassification,
  ExtractedSkillRecord,
  InterviewInvitationRecord,
  InterviewScheduleRecord,
  InterviewSlotOption,
  JobListingRecord,
  UserPreferencesRecord,
} from '../../src/types/career.ts';

function logAgentStep(params: {
  userId: string;
  crewRunId: string;
  agentName: AgentExecutionLogRecord['agentName'];
  taskName: string;
  status: 'started' | 'completed' | 'failed';
  inputSummary: string;
  outputSummary: string;
  durationMs: number;
  errorMessage?: string | null;
}): AgentExecutionLogRecord {
  return dbStore.addAgentLog({
    userId: params.userId,
    crewRunId: params.crewRunId,
    agentName: params.agentName,
    taskName: params.taskName,
    status: params.status,
    inputSummary: params.inputSummary,
    outputSummary: params.outputSummary,
    durationMs: params.durationMs,
    errorMessage: params.errorMessage ?? null,
  });
}

// ---------------------------------------------------------------------------
// AGENT 1: RESUME ANALYZER AGENT
// ---------------------------------------------------------------------------
export async function runResumeAnalyzerAgent(params: {
  userId: string;
  crewRunId?: string;
  fileName: string;
  mimeType: string;
  rawText: string;
}) {
  const crewRunId = params.crewRunId || `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Analyze the following candidate resume text carefully. Extract ONLY factual information present in the resume—never invent degrees, companies, projects, or skills.

RESUME TEXT:
${params.rawText.slice(0, 18000)}`,
        config: {
          systemInstruction:
            'You are Agent 1: Resume Analyzer Agent. Produce a structured, accurate candidate profile, categorized technical and soft skills, missing competitive skills for the candidate target roles, and an honest readiness score (0-100).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING },
              headline: { type: Type.STRING },
              email: { type: Type.STRING },
              phone: { type: Type.STRING },
              location: { type: Type.STRING },
              summary: { type: Type.STRING },
              workModePreference: { type: Type.STRING },
              targetRoles: { type: Type.ARRAY, items: { type: Type.STRING } },
              certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
              education: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    degree: { type: Type.STRING },
                    institution: { type: Type.STRING },
                    year: { type: Type.STRING },
                    scoreOrGpa: { type: Type.STRING },
                  },
                },
              },
              experience: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    role: { type: Type.STRING },
                    organization: { type: Type.STRING },
                    duration: { type: Type.STRING },
                    highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              projects: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
              },
              skills: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description:
                        'One of: language, framework, database, cloud_devops, ai_ml, soft_skill, tool',
                    },
                    proficiency: {
                      type: Type.STRING,
                      description: 'One of: beginner, intermediate, advanced',
                    },
                  },
                },
              },
              missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              improvementNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              overallScore: { type: Type.NUMBER },
            },
            required: [
              'fullName',
              'headline',
              'summary',
              'skills',
              'missingSkills',
              'overallScore',
              'targetRoles',
            ],
          },
        },
      })
    );

    const parsed = extractJsonFromText<any>(response.text, null);
    if (!parsed) {
      throw new Error('Resume Analyzer returned invalid structured output.');
    }

    const validCategories = new Set<ExtractedSkillRecord['category']>([
      'language',
      'framework',
      'database',
      'cloud_devops',
      'ai_ml',
      'soft_skill',
      'tool',
    ]);
    const validProficiency = new Set<ExtractedSkillRecord['proficiency']>([
      'beginner',
      'intermediate',
      'advanced',
    ]);

    const normalizedSkills = (parsed.skills || [])
      .filter((s: any) => s?.name)
      .map((s: any) => ({
        name: String(s.name).trim(),
        category: validCategories.has(s.category) ? s.category : ('tool' as const),
        proficiency: validProficiency.has(s.proficiency)
          ? s.proficiency
          : ('intermediate' as const),
      }));

    const modePref = ['remote', 'hybrid', 'onsite', 'any'].includes(
      String(parsed.workModePreference).toLowerCase()
    )
      ? (String(parsed.workModePreference).toLowerCase() as any)
      : 'any';

    const saved = dbStore.saveResumeAnalysis({
      userId: params.userId,
      fileName: params.fileName,
      mimeType: params.mimeType,
      rawText: params.rawText,
      overallScore: Math.max(0, Math.min(100, Math.round(Number(parsed.overallScore) || 70))),
      missingSkills: Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [],
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
      improvementNotes: Array.isArray(parsed.improvementNotes) ? parsed.improvementNotes : [],
      profile: {
        fullName: parsed.fullName || 'Candidate',
        headline: parsed.headline || 'Software Engineering Candidate',
        email: parsed.email || '',
        phone: parsed.phone || '',
        location: parsed.location || '',
        summary: parsed.summary || '',
        education: Array.isArray(parsed.education) ? parsed.education : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience : [],
        projects: Array.isArray(parsed.projects) ? parsed.projects : [],
        certifications: Array.isArray(parsed.certifications) ? parsed.certifications : [],
        targetRoles:
          Array.isArray(parsed.targetRoles) && parsed.targetRoles.length > 0
            ? parsed.targetRoles
            : ['Software Developer Intern'],
        workModePreference: modePref,
      },
      skills: normalizedSkills,
    });

    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Resume Analyzer Agent',
      taskName: `Analyze resume "${params.fileName}"`,
      status: 'completed',
      inputSummary: `${params.fileName} (${params.rawText.length} chars)`,
      outputSummary: `Extracted ${saved.skills.length} skills; readiness score ${saved.resume.overallScore}%`,
      durationMs: Date.now() - start,
    });

    return { ...saved, log, crewRunId };
  } catch (error: any) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Resume Analyzer Agent',
      taskName: `Analyze resume "${params.fileName}"`,
      status: 'failed',
      inputSummary: params.fileName,
      outputSummary: 'Resume analysis failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    throw error;
  }
}

// ---------------------------------------------------------------------------
// AGENT 2: COMPANY DISCOVERY AGENT (Real Google Search Grounding)
// ---------------------------------------------------------------------------
export async function runCompanyDiscoveryAgent(params: {
  userId: string;
  crewRunId?: string;
  query: string;
  roleType?: 'internship' | 'full_time' | 'contract' | 'any';
  location?: string;
  workMode?: 'remote' | 'hybrid' | 'onsite' | 'any';
}) {
  const crewRunId = params.crewRunId || `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const candidateSkills = tables.skills.map((s) => s.name);
  const targetRoles = tables.profile?.targetRoles ?? ['Software Developer Intern'];

  try {
    const prompt = `Use Google Search to find real technology companies (both startups and established companies) currently offering genuine ${params.roleType === 'any' ? 'internship or software engineering' : params.roleType || 'internship and entry-level'} opportunities matching this search:
Search focus: "${params.query}"
Preferred location: "${params.location || tables.profile?.location || 'India or Remote'}"
Work mode filter: "${params.workMode || 'any'}"
Candidate actual skills: ${candidateSkills.length > 0 ? candidateSkills.join(', ') : 'Python, JavaScript, SQL, React'}
Candidate target roles: ${targetRoles.join(', ')}

Return ONLY valid JSON (no markdown commentary outside JSON) matching this exact structure:
{
  "opportunities": [
    {
      "companyName": "string",
      "industry": "string",
      "stage": "startup | growth | enterprise",
      "website": "https://...",
      "careerPageUrl": "https://...",
      "location": "string",
      "techStack": ["string"],
      "hiringStatus": "Actively Hiring",
      "companySummary": "string",
      "jobTitle": "string",
      "roleType": "internship | full_time | contract",
      "workMode": "remote | hybrid | onsite",
      "eligibility": "string",
      "deadline": "string (e.g. Rolling or YYYY-MM-DD)",
      "description": "string",
      "requiredSkills": ["string"],
      "preferredSkills": ["string"],
      "applyUrl": "https://...",
      "applyEmail": null
    }
  ]
}

Find 5 to 7 real companies and specific verified job/internship roles. Never invent fake company names, fake URLs, or fake emails—use only verifiable career pages and publicly documented tech stacks from search results.`;

    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      })
    );

    const groundingChunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sourceRefs = groundingChunks
      .map((c: any) =>
        c?.web?.uri
          ? { title: c.web.title || 'Web Source', url: c.web.uri as string }
          : null
      )
      .filter(Boolean) as Array<{ title: string; url: string }>;

    const parsed = extractJsonFromText<{ opportunities?: any[] }>(response.text, {
      opportunities: [],
    });
    const rawList = Array.isArray(parsed.opportunities) ? parsed.opportunities : [];

    if (rawList.length === 0) {
      throw new Error(
        'Company Discovery Agent could not verify matching live openings for that query. Try broadening the role or location.'
      );
    }

    const createdCompanies = [];
    const createdJobs: JobListingRecord[] = [];
    const skillSetLower = new Set(candidateSkills.map((s) => s.toLowerCase()));

    for (const item of rawList) {
      if (!item?.companyName || !item?.jobTitle) continue;
      const stage = ['startup', 'growth', 'enterprise'].includes(item.stage)
        ? item.stage
        : 'growth';
      const roleType = ['internship', 'full_time', 'contract'].includes(item.roleType)
        ? item.roleType
        : 'internship';
      const workMode = ['remote', 'hybrid', 'onsite'].includes(item.workMode)
        ? item.workMode
        : 'hybrid';

      const company = dbStore.upsertDiscoveredCompany(params.userId, {
        name: String(item.companyName).trim(),
        industry: String(item.industry || 'Technology').trim(),
        stage,
        website: String(item.website || item.careerPageUrl || '').trim(),
        careerPageUrl: String(item.careerPageUrl || item.applyUrl || item.website || '').trim(),
        location: String(item.location || 'Remote / India').trim(),
        techStack: Array.isArray(item.techStack) ? item.techStack.map(String) : [],
        hiringStatus: String(item.hiringStatus || 'Actively Hiring'),
        summary: String(item.companySummary || ''),
        sourceRefs: sourceRefs.slice(0, 6),
      });
      createdCompanies.push(company);

      const reqSkills: string[] = Array.isArray(item.requiredSkills)
        ? item.requiredSkills.map(String)
        : [];
      const prefSkills: string[] = Array.isArray(item.preferredSkills)
        ? item.preferredSkills.map(String)
        : [];
      const allReqs = [
        ...reqSkills.map((skillName) => ({
          skillName,
          isRequired: true,
          isMatchedByCandidate: skillSetLower.has(skillName.toLowerCase()),
        })),
        ...prefSkills
          .filter((p) => !reqSkills.some((r) => r.toLowerCase() === p.toLowerCase()))
          .map((skillName) => ({
            skillName,
            isRequired: false,
            isMatchedByCandidate: skillSetLower.has(skillName.toLowerCase()),
          })),
      ];

      const matched = allReqs.filter((r) => r.isMatchedByCandidate).map((r) => r.skillName);
      const missing = allReqs.filter((r) => !r.isMatchedByCandidate).map((r) => r.skillName);
      const preliminaryScore =
        allReqs.length > 0 ? Math.round((matched.length / allReqs.length) * 100) : 50;

      const job = dbStore.upsertJobListing(
        params.userId,
        {
          companyId: company.id,
          companyName: company.name,
          title: String(item.jobTitle).trim(),
          roleType,
          workMode,
          location: String(item.location || company.location),
          eligibility: String(item.eligibility || 'Students / Graduates in CS or related fields'),
          deadline: String(item.deadline || 'Rolling'),
          description: String(item.description || ''),
          applyUrl: String(item.applyUrl || company.careerPageUrl),
          applyEmail:
            typeof item.applyEmail === 'string' && item.applyEmail.includes('@')
              ? item.applyEmail
              : null,
          sourceUrl: sourceRefs[0]?.url || company.careerPageUrl,
          compatibilityScore: preliminaryScore,
          matchedSkills: matched,
          missingSkills: missing,
          matchExplanation:
            'Initial search discovery match; awaiting Skill Matching Agent scoring.',
          scoreBreakdown: {
            technicalOverlap: Math.round(preliminaryScore * 0.5),
            eligibilityFit: 15,
            projectAlignment: 10,
            locationAndMode: 8,
          },
        },
        allReqs
      );
      createdJobs.push(job);
    }

    dbStore.addNotification(params.userId, {
      type: 'new_jobs',
      title: `Discovered ${createdJobs.length} matching opportunities`,
      message: `Company Discovery Agent found openings at ${createdCompanies
        .slice(0, 3)
        .map((c) => c.name)
        .join(', ')}${createdCompanies.length > 3 ? ` and ${createdCompanies.length - 3} more` : ''}.`,
      relatedEntityId: createdJobs[0]?.id ?? null,
    });

    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Company Discovery Agent',
      taskName: `Discover companies for "${params.query}"`,
      status: 'completed',
      inputSummary: `Query: "${params.query}", skills: ${candidateSkills.slice(0, 6).join(', ')}`,
      outputSummary: `Verified ${createdCompanies.length} companies & ${createdJobs.length} listings via Google Search`,
      durationMs: Date.now() - start,
    });

    return { companies: createdCompanies, jobs: createdJobs, sourceRefs, log, crewRunId };
  } catch (error: any) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Company Discovery Agent',
      taskName: `Discover companies for "${params.query}"`,
      status: 'failed',
      inputSummary: params.query,
      outputSummary: 'Company discovery failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    throw error;
  }
}

// ---------------------------------------------------------------------------
// AGENT 3: SKILL MATCHING AND TECH STACK AGENT
// ---------------------------------------------------------------------------
export async function runSkillMatchingAgent(params: {
  userId: string;
  crewRunId?: string;
  jobIds?: string[];
}) {
  const crewRunId = params.crewRunId || `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);

  const targetJobs = params.jobIds?.length
    ? tables.jobs.filter((j) => params.jobIds!.includes(j.id))
    : tables.jobs;

  if (targetJobs.length === 0) {
    throw new Error('No discovered job opportunities found to evaluate. Run Company Discovery first.');
  }

  const candidateContext = {
    headline: tables.profile?.headline || 'Candidate',
    location: tables.profile?.location || 'Not specified',
    workModePreference: tables.profile?.workModePreference || 'any',
    education: tables.profile?.education || [],
    projects: tables.profile?.projects || [],
    experience: tables.profile?.experience || [],
    skills: tables.skills.map((s) => `${s.name} (${s.category}, ${s.proficiency})`),
  };

  const jobsPayload = targetJobs.map((j) => {
    const reqs = tables.jobRequirements.filter((r) => r.jobId === j.id);
    const company = tables.companies.find((c) => c.id === j.companyId);
    return {
      jobId: j.id,
      companyName: j.companyName,
      companyTechStack: company?.techStack || [],
      title: j.title,
      roleType: j.roleType,
      workMode: j.workMode,
      location: j.location,
      eligibility: j.eligibility,
      description: j.description,
      requirements: reqs.map((r) => ({ skillName: r.skillName, isRequired: r.isRequired })),
    };
  });

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Evaluate candidate-to-job compatibility transparently for each job below.
Never invent job requirements or candidate skills not present in the input.
Use semantic matching (e.g., PostgreSQL / SQL overlap, React / TypeScript frontend alignment) while explicitly identifying missing skills.

Score rubric (total 0-100):
- technicalOverlap: 0-50
- eligibilityFit: 0-20
- projectAlignment: 0-20
- locationAndMode: 0-10

CANDIDATE PROFILE:
${JSON.stringify(candidateContext, null, 2)}

JOBS TO EVALUATE:
${JSON.stringify(jobsPayload, null, 2)}`,
        config: {
          systemInstruction:
            'You are Agent 3: Skill Matching and Tech Stack Agent. Compare candidate skills and projects against job requirements and company tech stacks, returning transparent scores and clear explanations.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              evaluations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    jobId: { type: Type.STRING },
                    technicalOverlap: { type: Type.NUMBER },
                    eligibilityFit: { type: Type.NUMBER },
                    projectAlignment: { type: Type.NUMBER },
                    locationAndMode: { type: Type.NUMBER },
                    matchedSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    matchExplanation: { type: Type.STRING },
                  },
                  required: [
                    'jobId',
                    'technicalOverlap',
                    'eligibilityFit',
                    'projectAlignment',
                    'locationAndMode',
                    'matchedSkills',
                    'missingSkills',
                    'matchExplanation',
                  ],
                },
              },
            },
          },
        },
      })
    );

    const parsed = extractJsonFromText<{ evaluations?: any[] }>(response.text, {
      evaluations: [],
    });
    const evals = parsed.evaluations || [];
    const updatedJobs: JobListingRecord[] = [];

    for (const ev of evals) {
      const original = targetJobs.find((j) => j.id === ev.jobId);
      if (!original) continue;
      const technicalOverlap = Math.max(0, Math.min(50, Math.round(Number(ev.technicalOverlap) || 0)));
      const eligibilityFit = Math.max(0, Math.min(20, Math.round(Number(ev.eligibilityFit) || 0)));
      const projectAlignment = Math.max(0, Math.min(20, Math.round(Number(ev.projectAlignment) || 0)));
      const locationAndMode = Math.max(0, Math.min(10, Math.round(Number(ev.locationAndMode) || 0)));
      const compatibilityScore = technicalOverlap + eligibilityFit + projectAlignment + locationAndMode;

      const matchedSkills: string[] = Array.isArray(ev.matchedSkills) ? ev.matchedSkills : [];
      const missingSkills: string[] = Array.isArray(ev.missingSkills) ? ev.missingSkills : [];
      const matchedLower = new Set(matchedSkills.map((s) => s.toLowerCase()));

      const existingReqs = tables.jobRequirements.filter((r) => r.jobId === original.id);
      const mergedReqs =
        existingReqs.length > 0
          ? existingReqs.map((r) => ({
              skillName: r.skillName,
              isRequired: r.isRequired,
              isMatchedByCandidate: matchedLower.has(r.skillName.toLowerCase()),
            }))
          : [
              ...matchedSkills.map((skillName) => ({
                skillName,
                isRequired: true,
                isMatchedByCandidate: true,
              })),
              ...missingSkills.map((skillName) => ({
                skillName,
                isRequired: true,
                isMatchedByCandidate: false,
              })),
            ];

      const updated = dbStore.updateJobMatch(
        original.id,
        {
          compatibilityScore,
          matchedSkills,
          missingSkills,
          matchExplanation: String(ev.matchExplanation || ''),
          scoreBreakdown: {
            technicalOverlap,
            eligibilityFit,
            projectAlignment,
            locationAndMode,
          },
        },
        mergedReqs
      );
      if (updated) updatedJobs.push(updated);
    }

    updatedJobs.sort((a, b) => b.compatibilityScore - a.compatibilityScore);

    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Skill Matching Agent',
      taskName: `Score & rank ${targetJobs.length} opportunities`,
      status: 'completed',
      inputSummary: `${candidateContext.skills.length} candidate skills vs ${targetJobs.length} roles`,
      outputSummary: updatedJobs[0]
        ? `Top match: ${updatedJobs[0].companyName} (${updatedJobs[0].compatibilityScore}%)`
        : 'Completed scoring',
      durationMs: Date.now() - start,
    });

    return { updatedJobs, log, crewRunId };
  } catch (error: any) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Skill Matching Agent',
      taskName: `Score & rank ${targetJobs.length} opportunities`,
      status: 'failed',
      inputSummary: `${targetJobs.length} roles`,
      outputSummary: 'Skill matching failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    throw error;
  }
}

// ---------------------------------------------------------------------------
// AGENT 4: APPLICATION AUTOMATION AGENT
// ---------------------------------------------------------------------------
export async function runApplicationPreparationAgent(params: {
  userId: string;
  crewRunId?: string;
  jobId: string;
  recipientEmail?: string | null;
}) {
  const crewRunId = params.crewRunId || `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const job = tables.jobs.find((j) => j.id === params.jobId);
  if (!job) throw new Error('Selected job listing not found.');
  if (!tables.latestResume || !tables.profile) {
    throw new Error('Please upload and analyze your resume before preparing applications.');
  }
  const profile = tables.profile;

  try {
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `Prepare a personalized job application package strictly based on the candidate's real resume and projects. NEVER fabricate skills, companies, metrics, or experience.

CANDIDATE PROFILE:
${JSON.stringify(
  {
    fullName: profile.fullName,
    headline: profile.headline,
    email: profile.email,
    education: profile.education,
    experience: profile.experience,
    projects: profile.projects,
    skills: tables.skills.map((s) => s.name),
  },
  null,
  2
)}

TARGET JOB:
Company: ${job.companyName}
Role: ${job.title}
Location / Mode: ${job.location} (${job.workMode})
Matched Skills: ${job.matchedSkills.join(', ')}
Description: ${job.description}`,
        config: {
          systemInstruction:
            'You are Agent 4: Application Automation Agent. Draft a concise tailored resume summary, company-specific cover letter, email subject line, and professional application email body for user approval.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              tailoredSummary: { type: Type.STRING },
              coverLetter: { type: Type.STRING },
              emailSubject: { type: Type.STRING },
              emailBody: { type: Type.STRING },
            },
            required: ['tailoredSummary', 'coverLetter', 'emailSubject', 'emailBody'],
          },
        },
      })
    );

    const parsed = extractJsonFromText<any>(response.text, null);
    if (!parsed) throw new Error('Application Agent failed to draft application materials.');

    const { application, duplicate } = dbStore.createApplicationDraft(params.userId, {
      jobId: job.id,
      companyId: job.companyId,
      resumeId: tables.latestResume.id,
      companyName: job.companyName,
      jobTitle: job.title,
      recipientEmail: params.recipientEmail ?? job.applyEmail ?? null,
      applyUrl: job.applyUrl,
      tailoredSummary: parsed.tailoredSummary,
      coverLetter: parsed.coverLetter,
      emailSubject: parsed.emailSubject,
      emailBody: parsed.emailBody,
      attachedResumeName: tables.latestResume.fileName,
      status: 'draft_pending_approval',
      gmailMessageId: null,
      deliveryMethod: (params.recipientEmail || job.applyEmail) ? 'gmail' : 'portal_prepared',
      submittedAt: null,
    });

    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Application Automation Agent',
      taskName: `Prepare application for ${job.companyName} — ${job.title}`,
      status: 'completed',
      inputSummary: `Job ${job.id}, Resume ${tables.latestResume.fileName}`,
      outputSummary: duplicate
        ? 'Duplicate application prevented; returned existing record'
        : 'Draft prepared and queued for explicit user approval',
      durationMs: Date.now() - start,
    });

    return { application, duplicate, log, crewRunId };
  } catch (error: any) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Application Automation Agent',
      taskName: `Prepare application for ${job.companyName}`,
      status: 'failed',
      inputSummary: job.title,
      outputSummary: 'Application preparation failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    throw error;
  }
}

export async function submitApprovedApplication(params: {
  userId: string;
  applicationId: string;
  googleAccessToken?: string | null;
  recipientEmailOverride?: string | null;
  emailSubjectOverride?: string;
  emailBodyOverride?: string;
  deliveryMode: 'gmail' | 'portal_confirmed';
}): Promise<ApplicationRecord> {
  const crewRunId = `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const existing = tables.applications.find((a) => a.id === params.applicationId);
  if (!existing) throw new Error('Application draft not found.');

  const targetEmail = (params.recipientEmailOverride ?? existing.recipientEmail)?.trim() || null;
  const finalSubject = params.emailSubjectOverride || existing.emailSubject;
  const finalBody = params.emailBodyOverride || existing.emailBody;

  let gmailMessageId: string | null = null;
  if (params.deliveryMode === 'gmail') {
    if (!targetEmail) {
      throw new Error(
        'Recipient email address is required to send via Gmail. Provide a recruiter email or submit via the company career portal.'
      );
    }
    if (!params.googleAccessToken) {
      throw new Error(
        'Google Sign-In with Gmail permission is required to send applications via Gmail.'
      );
    }
    const sent = await sendGmailMessage({
      accessToken: params.googleAccessToken,
      to: targetEmail,
      subject: finalSubject,
      bodyText: finalBody,
    });
    gmailMessageId = sent.id;
  }

  const now = new Date().toISOString();
  const updated = dbStore.updateApplication(params.userId, existing.id, {
    recipientEmail: targetEmail,
    emailSubject: finalSubject,
    emailBody: finalBody,
    status: 'submitted',
    gmailMessageId,
    deliveryMethod: params.deliveryMode === 'gmail' ? 'gmail' : 'portal_prepared',
    submittedAt: now,
  });

  if (!updated) throw new Error('Failed to update application status.');

  dbStore.addNotification(params.userId, {
    type: 'application_submitted',
    title: `Application submitted: ${updated.companyName}`,
    message: `Your approved application for ${updated.jobTitle} at ${updated.companyName} was ${
      params.deliveryMode === 'gmail' ? `sent via Gmail to ${targetEmail}` : 'marked submitted via career portal'
    }.`,
    relatedEntityId: updated.id,
  });

  logAgentStep({
    userId: params.userId,
    crewRunId,
    agentName: 'Application Automation Agent',
    taskName: `Submit approved application to ${updated.companyName}`,
    status: 'completed',
    inputSummary: `Approval confirmed (${params.deliveryMode})`,
    outputSummary: gmailMessageId ? `Sent via Gmail (${gmailMessageId})` : 'Portal submission recorded',
    durationMs: Date.now() - start,
  });

  return updated;
}

// ---------------------------------------------------------------------------
// AGENT 5: EMAIL RESPONSE & INTERVIEW SCHEDULING AGENT
// ---------------------------------------------------------------------------
export function scoreInterviewSlots(params: {
  candidateSlots: Array<{ startIso: string; endIso: string; label?: string }>;
  busyPeriods: CalendarBusyPeriod[];
  preferences: UserPreferencesRecord;
  now?: Date;
}): InterviewSlotOption[] {
  const now = params.now ?? new Date();
  const minNoticeMs = params.preferences.minNoticeHours * 60 * 60 * 1000;
  const preferredDaysSet = new Set(params.preferences.preferredDays.map((d) => d.toLowerCase()));
  const [startH, startM] = params.preferences.windowStartHour.split(':').map(Number);
  const [endH, endM] = params.preferences.windowEndHour.split(':').map(Number);
  const winStartMin = (startH || 9) * 60 + (startM || 0);
  const winEndMin = (endH || 18) * 60 + (endM || 0);

  return params.candidateSlots
    .map((slot) => {
      const startDate = new Date(slot.startIso);
      const endDate = new Date(slot.endIso);
      const startMs = startDate.getTime();
      const endMs = endDate.getTime();

      if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
        return {
          startIso: slot.startIso,
          endIso: slot.endIso,
          label: slot.label || slot.startIso,
          fitsPreferences: false,
          hasCalendarConflict: false,
          conflictDetail: 'Unparseable timestamp',
          score: 0,
        };
      }

      // Check calendar conflicts
      const overlappingBusy = params.busyPeriods.find((busy) => {
        const bStart = new Date(busy.start).getTime();
        const bEnd = new Date(busy.end).getTime();
        return startMs < bEnd && endMs > bStart;
      });
      const hasCalendarConflict = Boolean(overlappingBusy);

      // Format day & hour in user's configured timezone
      let dayShort = 'Mon';
      let hourMin = 10 * 60;
      let formattedLabel = slot.label;
      try {
        const dayFmt = new Intl.DateTimeFormat('en-US', {
          timeZone: params.preferences.timezone || 'Asia/Kolkata',
          weekday: 'short',
        });
        dayShort = dayFmt.format(startDate);

        const timeParts = new Intl.DateTimeFormat('en-GB', {
          timeZone: params.preferences.timezone || 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(startDate);
        const h = Number(timeParts.find((p) => p.type === 'hour')?.value ?? 10);
        const m = Number(timeParts.find((p) => p.type === 'minute')?.value ?? 0);
        hourMin = h * 60 + m;

        if (!formattedLabel) {
          formattedLabel = new Intl.DateTimeFormat('en-IN', {
            timeZone: params.preferences.timezone || 'Asia/Kolkata',
            dateStyle: 'medium',
            timeStyle: 'short',
          }).format(startDate);
        }
      } catch {
        formattedLabel = slot.label || startDate.toISOString();
      }

      const dayMatches = preferredDaysSet.has(dayShort.toLowerCase());
      const windowMatches = hourMin >= winStartMin && hourMin <= winEndMin;
      const noticeMatches = startMs - now.getTime() >= minNoticeMs;
      const fitsPreferences = dayMatches && windowMatches && noticeMatches;

      let score = 0;
      if (!hasCalendarConflict) score += 50;
      if (dayMatches) score += 20;
      if (windowMatches) score += 20;
      if (noticeMatches) score += 10;

      return {
        startIso: startDate.toISOString(),
        endIso: endDate.toISOString(),
        label: formattedLabel,
        fitsPreferences,
        hasCalendarConflict,
        conflictDetail: overlappingBusy
          ? `Overlaps busy calendar block (${overlappingBusy.start})`
          : null,
        score,
      };
    })
    .sort((a, b) => b.score - a.score);
}

async function analyzeSingleEmailWithGemini(params: {
  userId: string;
  email: {
    gmailId: string;
    threadId: string;
    fromEmail: string;
    fromName: string;
    subject: string;
    snippet: string;
    bodyText: string;
    receivedAt: string;
  };
  busyPeriods: CalendarBusyPeriod[];
  preferences: UserPreferencesRecord;
}) {
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const { email, isNew } = dbStore.upsertEmailMessage(params.userId, {
    ...params.email,
    classification: 'other',
    confidence: 0,
    companyName: null,
    jobTitle: null,
    summary: '',
  });

  if (!isNew && email.classification !== 'other') {
    return { email, invitation: null };
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Analyze this email and determine if it is a company job/internship response.
Classify strictly into one of:
- application_received
- application_shortlisted
- interview_invitation
- rejection
- additional_info_requested
- assessment_invitation
- other (use for newsletters, promotions, personal mail, or non-recruitment emails)

If classification is "interview_invitation", extract ONLY explicitly mentioned details (never invent dates, links, or slots; if slots are given in local time without offset, interpret relative to timezone "${params.preferences.timezone}" and current year "${new Date().getFullYear()}"). Default slot duration is 45 minutes if end time is omitted.

EMAIL METADATA:
From: ${params.email.fromName} <${params.email.fromEmail}>
Subject: ${params.email.subject}
Received: ${params.email.receivedAt}

BODY:
${params.email.bodyText.slice(0, 8000)}`,
      config: {
        systemInstruction:
          'You are Agent 5: Email Response and Interview Scheduling Agent. Accurately classify recruitment emails and extract factual interview invitation parameters without fabricating any fields.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classification: { type: Type.STRING },
            confidence: { type: Type.NUMBER },
            companyName: { type: Type.STRING },
            jobTitle: { type: Type.STRING },
            summary: { type: Type.STRING },
            interviewDetails: {
              type: Type.OBJECT,
              properties: {
                interviewDate: { type: Type.STRING },
                interviewType: { type: Type.STRING },
                meetingLinkOrLocation: { type: Type.STRING },
                selectionDeadline: { type: Type.STRING },
                slots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      startIso: { type: Type.STRING },
                      endIso: { type: Type.STRING },
                      label: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
          required: ['classification', 'confidence', 'summary'],
        },
      },
    })
  );

  const parsed = extractJsonFromText<any>(response.text, {
    classification: 'other',
    confidence: 0.5,
    summary: params.email.snippet,
  });

  const validClasses = new Set<EmailClassification>([
    'application_received',
    'application_shortlisted',
    'interview_invitation',
    'rejection',
    'additional_info_requested',
    'assessment_invitation',
    'other',
  ]);
  const classification: EmailClassification = validClasses.has(parsed.classification)
    ? parsed.classification
    : 'other';

  email.classification = classification;
  email.confidence = Math.max(0, Math.min(1, Number(parsed.confidence) || 0.7));
  email.companyName = parsed.companyName || null;
  email.jobTitle = parsed.jobTitle || null;
  email.summary = parsed.summary || params.email.snippet;

  // Match related application & update status
  const matchedApp = tables.applications.find(
    (a) =>
      email.companyName &&
      a.companyName.toLowerCase().includes(email.companyName.toLowerCase())
  );
  if (matchedApp) {
    if (classification === 'application_shortlisted') {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: 'shortlisted' });
    } else if (classification === 'interview_invitation') {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: 'interview_invited' });
    } else if (classification === 'rejection') {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: 'rejected' });
    } else if (classification === 'assessment_invitation') {
      dbStore.updateApplication(params.userId, matchedApp.id, { status: 'assessment_pending' });
    }
  }

  let invitation: InterviewInvitationRecord | null = null;
  if (classification !== 'other') {
    dbStore.addNotification(params.userId, {
      type:
        classification === 'interview_invitation'
          ? 'interview_invitation'
          : classification === 'assessment_invitation'
            ? 'assessment'
            : 'company_reply',
      title: `${email.companyName || email.fromName}: ${classification.replace(/_/g, ' ')}`,
      message: email.summary,
      relatedEntityId: email.id,
    });
  }

  if (classification === 'interview_invitation') {
    const details = parsed.interviewDetails || {};
    const rawSlots = Array.isArray(details.slots) ? details.slots : [];
    const scoredSlots = scoreInterviewSlots({
      candidateSlots: rawSlots,
      busyPeriods: params.busyPeriods,
      preferences: params.preferences,
    });

    const bestFreeSlot = scoredSlots.find((s) => !s.hasCalendarConflict && s.fitsPreferences)
      || scoredSlots.find((s) => !s.hasCalendarConflict)
      || null;
    const allConflict = scoredSlots.length > 0 && scoredSlots.every((s) => s.hasCalendarConflict);

    invitation = dbStore.createInterviewInvitation(params.userId, {
      emailMessageId: email.id,
      applicationId: matchedApp?.id ?? null,
      companyName: email.companyName || email.fromName || 'Company',
      jobTitle: email.jobTitle || matchedApp?.jobTitle || 'Role',
      interviewDate: details.interviewDate || scoredSlots[0]?.startIso?.slice(0, 10) || 'Pending',
      availableSlots: scoredSlots,
      interviewType: details.interviewType === 'offline' ? 'offline' : 'online',
      meetingLinkOrLocation: details.meetingLinkOrLocation || 'To be confirmed upon slot selection',
      selectionDeadline: details.selectionDeadline || null,
      recipientEmail: email.fromEmail || null,
      status: allConflict
        ? 'conflict_detected'
        : bestFreeSlot
          ? 'slot_selected_pending_confirm'
          : 'pending_review',
      recommendedSlot: bestFreeSlot,
      alternativeRecommendation: allConflict
        ? `All offered slots conflict with your calendar. Suggest proposing a slot within ${params.preferences.windowStartHour}-${params.preferences.windowEndHour} (${params.preferences.timezone}) on ${params.preferences.preferredDays.join(', ')}.`
        : null,
    });
  }

  return { email, invitation };
}

export async function runEmailSyncAndClassificationAgent(params: {
  userId: string;
  crewRunId?: string;
  googleAccessToken?: string | null;
  manualEmailInput?: {
    fromName: string;
    fromEmail: string;
    subject: string;
    bodyText: string;
  };
}) {
  const crewRunId = params.crewRunId || `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const preferences = tables.preferences;

  try {
    // Collect busy intervals from Google Calendar + already scheduled interviews
    let busyPeriods: CalendarBusyPeriod[] = tables.schedules
      .filter((s) => s.status === 'upcoming')
      .map((s) => ({ start: s.startTimeIso, end: s.endTimeIso }));

    if (params.googleAccessToken) {
      try {
        const now = new Date();
        const horizon = new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000);
        const freeBusy = await getGoogleCalendarFreeBusy({
          accessToken: params.googleAccessToken,
          timeMinIso: now.toISOString(),
          timeMaxIso: horizon.toISOString(),
          timeZone: preferences.timezone,
        });
        busyPeriods = [...busyPeriods, ...freeBusy];
      } catch (calErr) {
        console.warn('Calendar free/busy lookup skipped:', calErr);
      }
    }

    const processedEmails = [];
    const createdInvitations: InterviewInvitationRecord[] = [];
    const autoScheduled: InterviewScheduleRecord[] = [];

    if (params.manualEmailInput) {
      const result = await analyzeSingleEmailWithGemini({
        userId: params.userId,
        email: {
          gmailId: `manual_${crypto.randomUUID().slice(0, 10)}`,
          threadId: `thread_${crypto.randomUUID().slice(0, 8)}`,
          fromEmail: params.manualEmailInput.fromEmail,
          fromName: params.manualEmailInput.fromName,
          subject: params.manualEmailInput.subject,
          snippet: params.manualEmailInput.bodyText.slice(0, 140),
          bodyText: params.manualEmailInput.bodyText,
          receivedAt: new Date().toISOString(),
        },
        busyPeriods,
        preferences,
      });
      processedEmails.push(result.email);
      if (result.invitation) {
        createdInvitations.push(result.invitation);
      }
    } else {
      if (!params.googleAccessToken) {
        throw new Error(
          'Connect your Google Account (Gmail & Calendar) to sync real company emails from your inbox.'
        );
      }
      const messages = await fetchRecentGmailMessages(params.googleAccessToken, 12, 'in:inbox');
      for (const msg of messages) {
        const result = await analyzeSingleEmailWithGemini({
          userId: params.userId,
          email: msg,
          busyPeriods,
          preferences,
        });
        processedEmails.push(result.email);
        if (result.invitation) {
          createdInvitations.push(result.invitation);
        }
      }
    }

    // If user explicitly enabled pre-approved automatic scheduling, book conflict-free recommended slots
    if (preferences.autoSchedulePreApproved && createdInvitations.length > 0) {
      for (const inv of createdInvitations) {
        if (inv.recommendedSlot && inv.status === 'slot_selected_pending_confirm') {
          const booked = await confirmInterviewSlot({
            userId: params.userId,
            invitationId: inv.id,
            slotStartIso: inv.recommendedSlot.startIso,
            slotEndIso: inv.recommendedSlot.endIso,
            googleAccessToken: params.googleAccessToken ?? null,
            sendReplyEmail: Boolean(params.googleAccessToken && inv.recipientEmail),
          });
          autoScheduled.push(booked);
        }
      }
    }

    const log = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Email & Interview Agent',
      taskName: params.manualEmailInput ? 'Analyze pasted company email' : 'Sync & classify Gmail inbox',
      status: 'completed',
      inputSummary: params.manualEmailInput
        ? `Subject: ${params.manualEmailInput.subject}`
        : `${processedEmails.length} inbox emails checked`,
      outputSummary: `Classified ${processedEmails.length} emails; extracted ${createdInvitations.length} interview invitations (${autoScheduled.length} auto-scheduled)`,
      durationMs: Date.now() - start,
    });

    return { processedEmails, createdInvitations, autoScheduled, log, crewRunId };
  } catch (error: any) {
    logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Email & Interview Agent',
      taskName: 'Email response monitoring & scheduling',
      status: 'failed',
      inputSummary: params.manualEmailInput ? 'Manual email input' : 'Gmail inbox sync',
      outputSummary: 'Email monitoring failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    throw error;
  }
}

export async function confirmInterviewSlot(params: {
  userId: string;
  invitationId: string;
  slotStartIso: string;
  slotEndIso: string;
  interviewRound?: string;
  googleAccessToken?: string | null;
  sendReplyEmail?: boolean;
}): Promise<InterviewScheduleRecord> {
  const crewRunId = `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const tables = dbStore.getUserTables(params.userId);
  const inv = tables.invitations.find((i) => i.id === params.invitationId);
  if (!inv) throw new Error('Interview invitation not found.');

  let calendarEventId: string | null = null;
  let calendarHtmlLink: string | null = null;

  if (params.googleAccessToken) {
    const createdCal = await createGoogleCalendarEvent({
      accessToken: params.googleAccessToken,
      summary: `Interview: ${inv.jobTitle} — ${inv.companyName}`,
      description: `Scheduled by CareerPilot AI.\nRole: ${inv.jobTitle}\nCompany: ${inv.companyName}\nType: ${inv.interviewType}\nLocation/Link: ${inv.meetingLinkOrLocation}`,
      location: inv.meetingLinkOrLocation,
      startIso: params.slotStartIso,
      endIso: params.slotEndIso,
      timeZone: tables.preferences.timezone || 'Asia/Kolkata',
    });
    calendarEventId = createdCal.id;
    calendarHtmlLink = createdCal.htmlLink;
    dbStore.addCalendarEvent(params.userId, {
      googleEventId: createdCal.id,
      summary: `Interview: ${inv.jobTitle} — ${inv.companyName}`,
      startIso: params.slotStartIso,
      endIso: params.slotEndIso,
      location: inv.meetingLinkOrLocation,
      htmlLink: createdCal.htmlLink,
      source: 'career_agent',
    });
  }

  if (params.sendReplyEmail && params.googleAccessToken && inv.recipientEmail) {
    const formatted = new Intl.DateTimeFormat('en-IN', {
      timeZone: tables.preferences.timezone || 'Asia/Kolkata',
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(new Date(params.slotStartIso));

    await sendGmailMessage({
      accessToken: params.googleAccessToken,
      to: inv.recipientEmail,
      subject: `Re: Interview Slot Confirmation — ${inv.jobTitle} (${inv.companyName})`,
      bodyText: `Dear ${inv.companyName} Hiring Team,\n\nThank you for the interview invitation for the ${inv.jobTitle} position.\n\nI would like to confirm my availability for the following slot:\n- Date & Time: ${formatted} (${tables.preferences.timezone})\n- Format: ${inv.interviewType}\n\nLooking forward to speaking with your team.\n\nBest regards,\n${tables.profile?.fullName || 'Candidate'}`,
    });
  }

  const schedule = dbStore.createInterviewSchedule(params.userId, {
    invitationId: inv.id,
    companyName: inv.companyName,
    jobTitle: inv.jobTitle,
    interviewRound: params.interviewRound || 'Technical Interview',
    startTimeIso: params.slotStartIso,
    endTimeIso: params.slotEndIso,
    timezone: tables.preferences.timezone || 'Asia/Kolkata',
    interviewType: inv.interviewType,
    meetingLinkOrLocation: inv.meetingLinkOrLocation,
    status: 'upcoming',
    calendarEventId,
    calendarHtmlLink,
    reminderSent: false,
  });

  dbStore.updateInterviewInvitation(params.userId, inv.id, { status: 'scheduled' });

  const readableDate = new Intl.DateTimeFormat('en-IN', {
    timeZone: tables.preferences.timezone || 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(params.slotStartIso));

  dbStore.addNotification(params.userId, {
    type: 'interview_confirmed',
    title: `Interview Confirmed: ${inv.companyName}`,
    message: `Congratulations! Your interview for ${inv.jobTitle} at ${inv.companyName} is confirmed for ${readableDate} (${inv.interviewType}). ${
      calendarEventId ? 'Added to your Google Calendar.' : 'Saved to your schedule (connect Google Calendar to sync).'
    }`,
    relatedEntityId: schedule.id,
  });

  logAgentStep({
    userId: params.userId,
    crewRunId,
    agentName: 'Email & Interview Agent',
    taskName: `Confirm interview slot for ${inv.companyName}`,
    status: 'completed',
    inputSummary: `Slot ${readableDate}`,
    outputSummary: calendarEventId
      ? `Calendar event created (${calendarEventId})`
      : 'Schedule saved locally',
    durationMs: Date.now() - start,
  });

  return schedule;
}

export async function syncGoogleCalendarEventsForUser(params: {
  userId: string;
  googleAccessToken: string;
}) {
  const events = await listGoogleCalendarEvents({
    accessToken: params.googleAccessToken,
  });
  return dbStore.replaceGoogleCalendarEvents(
    params.userId,
    events.map((ev) => ({
      googleEventId: ev.id,
      summary: ev.summary,
      startIso: ev.startIso,
      endIso: ev.endIso,
      location: ev.location,
      htmlLink: ev.htmlLink,
      source: 'google_calendar' as const,
    }))
  );
}

// ---------------------------------------------------------------------------
// AGENT 6: NOTIFICATION & CAREER ASSISTANT CREW ORCHESTRATOR (EN + TA)
// ---------------------------------------------------------------------------
export async function runMultiAgentCommandOrchestrator(params: {
  userId: string;
  command: string;
  googleAccessToken?: string | null;
}): Promise<CrewCommandResponse> {
  const crewRunId = `crew_${crypto.randomUUID().slice(0, 8)}`;
  const start = Date.now();
  const ai = getGeminiClient();
  const tables = dbStore.getUserTables(params.userId);
  const stepsExecuted: AgentExecutionLogRecord[] = [];

  // Step 1: Parse intent & language (English or Tamil)
  const intentResponse = await withRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Interpret this career assistant command (may be in English or Tamil).
Command: "${params.command}"

Candidate has resume uploaded: ${Boolean(tables.latestResume)}
Candidate skills: ${tables.skills.map((s) => s.name).join(', ') || 'None yet'}
Discovered jobs count: ${tables.jobs.length}
Applications count: ${tables.applications.length}
Pending interview invitations: ${tables.invitations.filter((i) => i.status !== 'scheduled').length}
Upcoming interviews: ${tables.schedules.filter((s) => s.status === 'upcoming').length}`,
      config: {
        systemInstruction:
          'You are Agent 6: Notification and Career Assistant Agent. Classify the user command into one intent: discover_companies, compare_skills, prepare_applications, check_applications, check_emails, schedule_interview, show_interviews, interview_reminders, or general_career_qa. Detect language ("en" or "ta").',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            detectedLanguage: { type: Type.STRING },
            searchQuery: { type: Type.STRING },
            roleType: { type: Type.STRING },
            location: { type: Type.STRING },
          },
          required: ['intent', 'detectedLanguage'],
        },
      },
    })
  );

  const parsedIntent = extractJsonFromText<any>(intentResponse.text, {
    intent: 'general_career_qa',
    detectedLanguage: 'en',
  });
  const detectedLanguage: 'en' | 'ta' = parsedIntent.detectedLanguage === 'ta' ? 'ta' : 'en';
  const intent: string = parsedIntent.intent || 'general_career_qa';

  let contextSummary = '';
  let suggestedTab = 'assistant';
  let dataChanged = false;

  try {
    if (intent === 'discover_companies') {
      suggestedTab = 'jobs';
      const query = parsedIntent.searchQuery || params.command;
      const roleType = ['internship', 'full_time', 'contract'].includes(parsedIntent.roleType)
        ? parsedIntent.roleType
        : 'any';
      const disc = await runCompanyDiscoveryAgent({
        userId: params.userId,
        crewRunId,
        query,
        roleType,
        location: parsedIntent.location,
      });
      stepsExecuted.push(disc.log);
      dataChanged = true;

      if (tables.skills.length > 0 && disc.jobs.length > 0) {
        const match = await runSkillMatchingAgent({
          userId: params.userId,
          crewRunId,
          jobIds: disc.jobs.map((j) => j.id),
        });
        stepsExecuted.push(match.log);
        contextSummary = `Discovered ${disc.companies.length} companies and ranked ${match.updatedJobs.length} roles. Top matches: ${match.updatedJobs
          .slice(0, 3)
          .map((j) => `${j.companyName} (${j.title}: ${j.compatibilityScore}% match)`)
          .join('; ')}.`;
      } else {
        contextSummary = `Discovered ${disc.companies.length} companies and ${disc.jobs.length} roles: ${disc.jobs
          .slice(0, 3)
          .map((j) => `${j.companyName} — ${j.title}`)
          .join('; ')}.`;
      }
    } else if (intent === 'compare_skills') {
      suggestedTab = 'companies';
      if (tables.jobs.length > 0) {
        const match = await runSkillMatchingAgent({ userId: params.userId, crewRunId });
        stepsExecuted.push(match.log);
        dataChanged = true;
        contextSummary = `Ranked ${match.updatedJobs.length} companies against your skills: ${match.updatedJobs
          .slice(0, 4)
          .map((j) => `${j.companyName}: ${j.compatibilityScore}% (matched: ${j.matchedSkills.join(', ')})`)
          .join(' | ')}.`;
      } else {
        contextSummary = 'No companies discovered yet. Ask me to find internships or jobs first.';
      }
    } else if (intent === 'prepare_applications') {
      suggestedTab = 'applications';
      if (!tables.latestResume) {
        contextSummary = 'Please upload your resume first in the Resume Analyzer tab so I can tailor real applications without inventing experience.';
      } else if (tables.jobs.length === 0) {
        const disc = await runCompanyDiscoveryAgent({
          userId: params.userId,
          crewRunId,
          query: tables.profile?.targetRoles?.[0] || 'Software Developer Intern',
          roleType: 'internship',
        });
        stepsExecuted.push(disc.log);
        const match = await runSkillMatchingAgent({
          userId: params.userId,
          crewRunId,
          jobIds: disc.jobs.map((j) => j.id),
        });
        stepsExecuted.push(match.log);
        const topJob = match.updatedJobs[0];
        if (topJob) {
          const prep = await runApplicationPreparationAgent({
            userId: params.userId,
            crewRunId,
            jobId: topJob.id,
          });
          stepsExecuted.push(prep.log);
          dataChanged = true;
          contextSummary = `Prepared application draft for ${topJob.companyName} (${topJob.title}, ${topJob.compatibilityScore}% match). Awaiting your explicit approval in Application Tracker before sending.`;
        }
      } else {
        const topJobs = tables.jobs.slice(0, 2);
        const draftedNames: string[] = [];
        for (const j of topJobs) {
          const prep = await runApplicationPreparationAgent({
            userId: params.userId,
            crewRunId,
            jobId: j.id,
          });
          stepsExecuted.push(prep.log);
          draftedNames.push(`${j.companyName} (${j.title})`);
        }
        dataChanged = true;
        contextSummary = `Prepared ${draftedNames.length} application drafts (${draftedNames.join(', ')}). Review and approve them in Application Tracker before submission.`;
      }
    } else if (intent === 'check_applications') {
      suggestedTab = 'applications';
      contextSummary =
        tables.applications.length === 0
          ? 'You have 0 applications tracked yet.'
          : `You have ${tables.applications.length} applications: ${tables.applications
              .slice(0, 5)
              .map((a) => `${a.companyName} (${a.jobTitle}): ${a.status.replace(/_/g, ' ')}`)
              .join('; ')}.`;
    } else if (intent === 'check_emails') {
      suggestedTab = 'emails';
      if (!params.googleAccessToken) {
        contextSummary =
          'Gmail is not connected yet. Sign in with Google to scan your inbox for real company responses.';
      } else {
        const sync = await runEmailSyncAndClassificationAgent({
          userId: params.userId,
          crewRunId,
          googleAccessToken: params.googleAccessToken,
        });
        stepsExecuted.push(sync.log);
        dataChanged = true;
        const replies = sync.processedEmails.filter((e) => e.classification !== 'other');
        contextSummary =
          replies.length === 0
            ? `Scanned ${sync.processedEmails.length} recent inbox messages; no new recruitment replies found.`
            : `Found ${replies.length} company responses: ${replies
                .map((r) => `${r.companyName || r.fromName} (${r.classification.replace(/_/g, ' ')})`)
                .join(', ')}. Extracted ${sync.createdInvitations.length} interview invitations.`;
      }
    } else if (intent === 'schedule_interview') {
      suggestedTab = 'interviews';
      const pendingInv = tables.invitations.find(
        (i) => i.status === 'slot_selected_pending_confirm' || i.status === 'pending_review'
      );
      if (!pendingInv) {
        contextSummary =
          'No pending interview invitations found. Sync Gmail or paste an invitation email in Email Responses.';
      } else if (pendingInv.recommendedSlot && tables.preferences.autoSchedulePreApproved) {
        const booked = await confirmInterviewSlot({
          userId: params.userId,
          invitationId: pendingInv.id,
          slotStartIso: pendingInv.recommendedSlot.startIso,
          slotEndIso: pendingInv.recommendedSlot.endIso,
          googleAccessToken: params.googleAccessToken,
          sendReplyEmail: Boolean(params.googleAccessToken && pendingInv.recipientEmail),
        });
        dataChanged = true;
        contextSummary = `Auto-scheduled interview with ${booked.companyName} (${booked.jobTitle}) at ${pendingInv.recommendedSlot.label} per your pre-approved rules.`;
      } else if (pendingInv.recommendedSlot) {
        contextSummary = `Best conflict-free slot for ${pendingInv.companyName} (${pendingInv.jobTitle}) is ${pendingInv.recommendedSlot.label}. Please confirm it in Interview Scheduler (or enable Pre-Approved Auto-Scheduling in Settings).`;
      } else {
        contextSummary =
          pendingInv.alternativeRecommendation ||
          `All offered slots for ${pendingInv.companyName} conflict with your calendar.`;
      }
    } else if (intent === 'show_interviews' || intent === 'interview_reminders') {
      suggestedTab = 'interviews';
      const upcoming = tables.schedules.filter((s) => s.status === 'upcoming');
      if (upcoming.length === 0) {
        contextSummary = 'You have no upcoming interviews scheduled.';
      } else {
        const details = upcoming
          .map((s) => {
            const when = new Intl.DateTimeFormat('en-IN', {
              timeZone: s.timezone || 'Asia/Kolkata',
              dateStyle: 'medium',
              timeStyle: 'short',
            }).format(new Date(s.startTimeIso));
            return `${s.companyName} (${s.jobTitle}) on ${when} [${s.interviewType}]`;
          })
          .join('; ');
        contextSummary = `Upcoming interviews (${upcoming.length}): ${details}.`;
        if (intent === 'interview_reminders') {
          dbStore.addNotification(params.userId, {
            type: 'interview_reminder',
            title: 'Interview Reminder',
            message: contextSummary,
            relatedEntityId: upcoming[0].id,
          });
          dataChanged = true;
        }
      }
    } else {
      suggestedTab = 'assistant';
      contextSummary = `Resume uploaded: ${tables.latestResume?.fileName || 'None'}. Skills: ${
        tables.skills.map((s) => s.name).join(', ') || 'None'
      }. Jobs discovered: ${tables.jobs.length}. Applications: ${tables.applications.length}. Upcoming interviews: ${
        tables.schedules.filter((s) => s.status === 'upcoming').length
      }.`;
    }

    // Step 2: Generate crisp multilingual final response (English or Tamil)
    const replyGen = await withRetry(() =>
      ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `User command: "${params.command}"
Target response language: ${detectedLanguage === 'ta' ? 'Tamil (clear natural Tamil, keeping technical terms like Python, React, Gmail, Google Calendar in English)' : 'English'}
Real execution facts (use ONLY these facts, never invent):
${contextSummary}`,
        config: {
          systemInstruction:
            'You are CareerPilot AI Career Assistant. Give a concise, helpful, factual answer (2-4 sentences) suitable for both reading and voice playback.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      })
    );

    const assistantReply = replyGen.text?.trim() || contextSummary;

    const assistantLog = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Notification & Assistant Agent',
      taskName: `Orchestrate command (${intent})`,
      status: 'completed',
      inputSummary: params.command.slice(0, 120),
      outputSummary: assistantReply.slice(0, 160),
      durationMs: Date.now() - start,
    });
    stepsExecuted.push(assistantLog);

    return {
      crewRunId,
      intent,
      detectedLanguage,
      assistantReply,
      stepsExecuted,
      suggestedTab,
      dataChanged,
    };
  } catch (error: any) {
    const failLog = logAgentStep({
      userId: params.userId,
      crewRunId,
      agentName: 'Notification & Assistant Agent',
      taskName: `Orchestrate command (${intent})`,
      status: 'failed',
      inputSummary: params.command.slice(0, 120),
      outputSummary: 'Orchestration failed',
      durationMs: Date.now() - start,
      errorMessage: error?.message || String(error),
    });
    stepsExecuted.push(failLog);
    throw error;
  }
}
