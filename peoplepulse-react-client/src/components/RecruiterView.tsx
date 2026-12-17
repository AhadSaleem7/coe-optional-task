import { useState, type FormEvent } from 'react';
import { ApiError, screenCandidate, type ScreeningData } from '../services/api';
import { ScoreCard } from './ScoreCard';

const SAMPLE_JD = `Senior Frontend Engineer — People Products
Must have: React, TypeScript, Tailwind CSS, REST API integration, automated testing (Vitest or Playwright), accessibility.
You will build accessible, high-performance SaaS interfaces and collaborate closely with backend engineers and product designers.`;

const SAMPLE_RESUME = `Aarav Sharma
Email: aarav.sharma@example.com | Phone: +91 98765 43210
LinkedIn: linkedin.com/in/aarav-sharma
Address: 22 MG Road, Gurgaon, Haryana 122001
Graduated 2019 with a B.Tech in Computer Science. Age: 27.

Experience
Frontend Engineer — Acme Cloud (2021–2025)
- Built a React and TypeScript analytics dashboard used by 4,000+ customers.
- Styled the product with Tailwind CSS and implemented REST API integrations.
- Added Vitest and Playwright coverage, reducing UI regressions by 30%.
- Partnered with backend engineers to define API contracts and error states.

Skills
React, TypeScript, Tailwind CSS, REST APIs, Vitest, Playwright, Accessibility.`;

const STUFFED_RESUME = `Rahul Verma
Email: rahul.verma@example.com | Phone: 9876543210
Address: 44 Park Street, Kolkata 700016
Graduated 2022. Age: 24.

Skills
Node.js, Express, TypeScript, MongoDB, REST API, Testing, Docker, Kubernetes, AWS, React, Tailwind CSS.

Experience
Sales Associate — RetailCo (2022–2025)
- Managed customer enquiries and store inventory.
- Prepared weekly sales reports and coordinated with the store manager.`;

const STUFFED_JD = `Senior Backend Engineer
Must have: Node.js, Express, TypeScript, MongoDB, REST API design, production testing.
You will build scalable APIs, own service reliability, and collaborate with product teams.`;

type Sample = 'shortlist' | 'stuffed';

export function RecruiterView() {
  const [jobDescription, setJobDescription] = useState(SAMPLE_JD);
  const [resumeText, setResumeText] = useState(SAMPLE_RESUME);
  const [candidateEmail, setCandidateEmail] = useState('aarav.sharma@example.com');
  const [result, setResult] = useState<ScreeningData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function loadSample(sample: Sample) {
    if (sample === 'shortlist') {
      setJobDescription(SAMPLE_JD);
      setResumeText(SAMPLE_RESUME);
      setCandidateEmail('aarav.sharma@example.com');
    } else {
      setJobDescription(STUFFED_JD);
      setResumeText(STUFFED_RESUME);
      setCandidateEmail('rahul.verma@example.com');
    }
    setResult(null);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (jobDescription.trim().length < 30 || resumeText.trim().length < 30) {
      setError('Add a job description and resume with at least 30 characters each.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail.trim())) {
      setError('Enter a valid candidate email address.');
      return;
    }

    setLoading(true);
    try {
      const data = await screenCandidate({
        jobDescription: jobDescription.trim(),
        resumeText: resumeText.trim(),
        candidateEmail: candidateEmail.trim(),
      });
      setResult(data);
    } catch (caught) {
      setError(
        caught instanceof ApiError ? caught.message : 'Screening failed. Please try again.',
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <section className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Candidate screening
              </h2>
              <p className="mt-1 text-sm leading-6 text-slate-500">
                Paste the role and resume. Contact details and bias signals are removed before
                Gemini evaluates the evidence.
              </p>
            </div>
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100">
              Workflow A
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadSample('shortlist')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-indigo-200 hover:text-indigo-700"
            >
              Load shortlist example
            </button>
            <button
              type="button"
              onClick={() => loadSample('stuffed')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-200 hover:text-rose-700"
            >
              Load keyword-stuffing example
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <label htmlFor="candidate-email" className="text-sm font-semibold text-slate-900">
              Candidate email
            </label>
            <p className="mt-1 text-xs text-slate-400">
              Used only for the invite action; never sent to the screening model.
            </p>
            <input
              id="candidate-email"
              type="email"
              value={candidateEmail}
              onChange={(event) => setCandidateEmail(event.target.value)}
              className="mt-3 w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
              placeholder="candidate@example.com"
              required
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="job-description" className="text-sm font-semibold text-slate-900">
                Job description
              </label>
              <span className="text-xs text-slate-400">{jobDescription.length} chars</span>
            </div>
            <textarea
              id="job-description"
              value={jobDescription}
              onChange={(event) => setJobDescription(event.target.value)}
              rows={8}
              className="mt-3 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
              required
            />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="resume-text" className="text-sm font-semibold text-slate-900">
                Resume text
              </label>
              <span className="text-xs text-slate-400">{resumeText.length} chars</span>
            </div>
            <textarea
              id="resume-text"
              value={resumeText}
              onChange={(event) => setResumeText(event.target.value)}
              rows={14}
              className="mt-3 w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm leading-6 text-slate-800 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-50"
              required
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {error}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-indigo-300"
          >
            {loading ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                Screening candidate…
              </>
            ) : (
              <>
                Screen candidate
                <span aria-hidden="true">→</span>
              </>
            )}
          </button>
        </form>
      </section>

      <section className="min-w-0">
        {loading ? (
          <div className="space-y-4">
            <div className="h-40 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
              <div className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            </div>
            <div className="h-52 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          </div>
        ) : result ? (
          <ScoreCard evaluation={result.evaluation} invite={result.invite} meta={result.meta} />
        ) : (
          <div className="flex min-h-[28rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/70 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-xl text-indigo-600 ring-1 ring-inset ring-indigo-100">
              ✦
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900">Results appear here</h3>
            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
              Run a screening to see the match score, verified skills, missing must-haves, three
              probe questions, and the autonomous invite action.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
