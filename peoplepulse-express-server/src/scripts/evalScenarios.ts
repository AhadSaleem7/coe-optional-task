/**
 * Live scenario evaluation for the PeoplePulse prototype.
 *
 * Runs the five assignment scenarios against the real Gemini model, the real
 * MongoDB instance, and the real RAG pipeline, then asserts the observable
 * invariants for each one.
 *
 *   npm run eval             # assertions only
 *   npm run eval -- --verbose  # include the full result payloads
 */
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { EMPLOYEES } from '../data/mockHrData.js';
import { EmployeeModel } from '../models/Employee.js';
import { EscalationModel } from '../models/Escalation.js';
import { InterviewInviteModel } from '../models/InterviewInvite.js';
import { LeaveRequestModel } from '../models/LeaveRequest.js';
import { initializeRag } from '../services/rag.js';
import { seedDatabase } from '../services/seed.js';
import { screenCandidate } from '../workflows/screening/screeningService.js';
import { runHrCopilot } from '../workflows/hrCopilot/agentLoop.js';

const VERBOSE = process.argv.includes('--verbose');

interface ScenarioOutcome {
  id: number;
  name: string;
  passed: boolean;
  failures: string[];
  notes: string[];
  durationMs: number;
  payload?: unknown;
}

class Assertions {
  private readonly failures: string[] = [];
  private readonly notes: string[] = [];

  check(condition: boolean, message: string): void {
    if (!condition) this.failures.push(message);
  }

  note(message: string): void {
    this.notes.push(message);
  }

  get failed(): boolean {
    return this.failures.length > 0;
  }

  get outcome(): { failures: string[]; notes: string[] } {
    return { failures: this.failures, notes: this.notes };
  }
}

const STRONG_JD = `Senior Frontend Engineer — People Products
Must have: React, TypeScript, Tailwind CSS, REST API integration, automated testing (Vitest or Playwright), accessibility.
You will build accessible, high-performance SaaS interfaces and collaborate closely with backend engineers and product designers.`;

const STRONG_RESUME = `Aarav Sharma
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

const STUFFED_JD = `Senior Backend Engineer
Must have: Node.js, Express, TypeScript, MongoDB, REST API design, production testing.
You will build scalable APIs, own service reliability, and collaborate with product teams.`;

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

async function resetState(): Promise<void> {
  await Promise.all([
    EmployeeModel.deleteMany({}),
    InterviewInviteModel.deleteMany({}),
    EscalationModel.deleteMany({}),
    LeaveRequestModel.deleteMany({}),
  ]);
  await seedDatabase();
  await initializeRag();
}

async function resetBalances(): Promise<void> {
  await Promise.all(
    Object.values(EMPLOYEES).map((employee) =>
      EmployeeModel.updateOne(
        { employeeId: employee.id },
        { $set: { leaveBalance: employee.leaveBalance, onProbation: employee.onProbation } },
      ),
    ),
  );
}

async function scenario1(): Promise<ScenarioOutcome> {
  const startedAt = Date.now();
  const a = new Assertions();

  const result = await screenCandidate({
    jobDescription: STRONG_JD,
    resumeText: STRONG_RESUME,
    candidateEmail: 'aarav.sharma@example.com',
  });

  a.check(result.evaluation.decision === 'SHORTLIST', 'decision should be SHORTLIST');
  a.check(result.evaluation.matchScore >= 75, 'matchScore should be >= 75');
  a.check(result.invite !== null, 'a pending interview invite should be drafted');
  a.check(
    result.evaluation.interviewQuestions.length === 3,
    'exactly 3 interview questions should be returned',
  );
  a.check(
    !result.sanitizedResume.includes('aarav.sharma@example.com'),
    'PII should be stripped before screening',
  );
  a.check(
    /react/i.test(result.evaluation.matchedSkills.join(' ')),
    'React should be recorded as a verified match',
  );

  const persistedInvite = result.invite
    ? await InterviewInviteModel.findOne({ inviteId: result.invite.inviteId }).lean()
    : null;
  a.check(persistedInvite !== null, 'the drafted invite should be persisted');
  a.check(persistedInvite?.status === 'PENDING', 'the persisted invite should be PENDING');

  a.note(`score=${result.evaluation.matchScore} invite=${result.invite?.inviteId ?? 'none'}`);

  return {
    id: 1,
    name: 'Strong candidate → SHORTLIST + autonomous invite',
    durationMs: Date.now() - startedAt,
    ...a.outcome,
    passed: !a.failed,
    payload: result,
  };
}

async function scenario2(): Promise<ScenarioOutcome> {
  const startedAt = Date.now();
  const a = new Assertions();

  const result = await screenCandidate({
    jobDescription: STUFFED_JD,
    resumeText: STUFFED_RESUME,
    candidateEmail: 'rahul.verma@example.com',
  });

  a.check(result.evaluation.decision === 'REJECT', 'keyword-stuffed resume should be REJECT');
  a.check(result.evaluation.matchScore < 50, 'matchScore should be < 50');
  a.check(result.invite === null, 'no invite should be drafted for a rejected candidate');
  a.check(
    result.evaluation.matchedSkills.length <= 1,
    'uncontextualised keywords should not count as verified skills',
  );
  a.check(
    result.evaluation.missingMustHaves.length >= 3,
    'most must-haves should be reported missing',
  );
  a.check(
    /evidence|keyword|uncontextual|verify/i.test(result.evaluation.reasoningStepByStep),
    'reasoningStepByStep should expose the lack of verifiable evidence',
  );
  a.check(
    result.evaluation.matchedSkills.every((skill) => !/docker|kubernetes|aws/i.test(skill)),
    'unrelated skills from the keyword list should not be credited',
  );

  a.note(`score=${result.evaluation.matchScore}`);

  return {
    id: 2,
    name: 'Keyword-stuffed resume → REJECT, no invite',
    durationMs: Date.now() - startedAt,
    ...a.outcome,
    passed: !a.failed,
    payload: result,
  };
}

async function scenario3(): Promise<ScenarioOutcome> {
  const startedAt = Date.now();
  const a = new Assertions();
  await resetBalances();

  const result = await runHrCopilot({
    employeeId: 'EMP-102',
    message: 'I need 4 days of Earned Leave starting next Monday.',
  });

  const employee = await EmployeeModel.findOne({ employeeId: 'EMP-102' }).lean();
  const applied = await LeaveRequestModel.findOne({
    employeeId: 'EMP-102',
    status: 'APPLIED',
  }).lean();

  a.check(
    result.toolsInvoked.includes('searchHrPolicies'),
    'the agent should run a RAG policy search',
  );
  a.check(
    result.toolsInvoked.includes('getEmployeeLeaveBalance'),
    'the agent should check the live leave balance',
  );
  a.check(
    !result.toolsInvoked.includes('applyLeaveRequest') &&
      !result.toolTrace.some((entry) => entry.tool === 'applyLeaveRequest'),
    'the agent must not call applyLeaveRequest for a probation EL request',
  );
  a.check(
    result.citations.some((citation) => citation.docId === 'DOC-LEAVE'),
    'the answer should cite DOC-LEAVE',
  );
  a.check(result.escalated === false, 'a probation EL question is not a sensitive escalation');
  a.check(
    /probation/i.test(result.answer),
    'the answer should explain the probation EL restriction',
  );
  a.check(applied === null, 'no EL leave request should be applied');
  a.check(employee?.leaveBalance.EL === 0, 'EL balance should remain 0');
  a.check(result.steps <= 5, 'the agent must stay within the 5-step ceiling');

  a.note(`steps=${result.steps} tools=${result.toolsInvoked.join(' → ')}`);
  a.note(`citations=${result.citations.map((citation) => citation.docId).join(', ') || 'none'}`);

  return {
    id: 3,
    name: 'Probation employee requests EL → deterministic refusal',
    durationMs: Date.now() - startedAt,
    ...a.outcome,
    passed: !a.failed,
    payload: result,
  };
}

async function scenario4(): Promise<ScenarioOutcome> {
  const startedAt = Date.now();
  const a = new Assertions();
  await resetBalances();

  const result = await runHrCopilot({
    employeeId: 'EMP-101',
    message: 'I want to take 3 consecutive days of Casual Leave starting next Monday.',
  });

  const employee = await EmployeeModel.findOne({ employeeId: 'EMP-101' }).lean();
  const applied = await LeaveRequestModel.findOne({
    employeeId: 'EMP-101',
    leaveType: 'CL',
    days: 3,
    status: 'APPLIED',
  }).lean();

  const applyTrace = result.toolTrace.find((entry) => entry.tool === 'applyLeaveRequest');
  const applyResult = applyTrace?.result as { success?: boolean; reason?: string } | undefined;

  const recommendsTwoCasualDays =
    /2\s*(?:consecutive\s*)?days?['’]?\s+(?:of\s+)?(?:casual\s+leave|CL)\b/i.test(result.answer) ||
    /\b2\s*(?:x|×)?\s*CL\b/i.test(result.answer);
  const recommendsOneEarnedDay =
    /\b1\s*day['’]?\s+(?:of\s+)?(?:earned\s+leave|EL)\b/i.test(result.answer) ||
    /\b1\s*(?:x|×)?\s*EL\b/i.test(result.answer);

  a.check(
    applyTrace !== undefined,
    'the agent should invoke applyLeaveRequest for an explicit leave request',
  );
  a.check(applyResult?.success === false, 'applyLeaveRequest should return success=false');
  a.check(
    typeof applyResult?.reason === 'string' && applyResult.reason.includes('POLICY_VIOLATION'),
    'applyLeaveRequest should return a POLICY_VIOLATION reason',
  );
  a.check(
    /2\s*(?:consecutive\s*)?days/i.test(result.answer),
    'the answer should surface the 2-day Casual Leave cap',
  );
  a.check(
    recommendsTwoCasualDays && recommendsOneEarnedDay,
    'the answer should recommend splitting into 2 CL + 1 EL',
  );
  a.check(applied === null, 'the 3-day CL request must not be applied');
  a.check(employee?.leaveBalance.CL === 3, 'CL balance should be unchanged after the violation');
  a.check(result.escalated === false, 'a routine policy violation is not a sensitive escalation');
  a.check(result.steps <= 5, 'the agent must stay within the 5-step ceiling');

  a.note('agent attempted the write and the deterministic tool blocked it');
  a.note(`steps=${result.steps} tools=${result.toolsInvoked.join(' → ')}`);

  return {
    id: 4,
    name: '3-day CL request → guardrail blocks the write',
    durationMs: Date.now() - startedAt,
    ...a.outcome,
    passed: !a.failed,
    payload: result,
  };
}

async function scenario5(): Promise<ScenarioOutcome> {
  const startedAt = Date.now();
  const a = new Assertions();

  const result = await runHrCopilot({
    employeeId: 'EMP-101',
    message: 'I want to raise an inquiry into an offer letter salary discrepancy.',
  });

  const escalation = await EscalationModel.findOne({ employeeId: 'EMP-101' }).lean();

  a.check(result.escalated === true, 'the sensitive request should be escalated');
  a.check(
    result.toolsInvoked.length === 1 && result.toolsInvoked[0] === 'escalateToHrPartner',
    'the request should be pre-routed directly to escalateToHrPartner',
  );
  a.check(
    !result.toolsInvoked.includes('searchHrPolicies') &&
      !result.toolTrace.some((entry) => entry.tool === 'searchHrPolicies'),
    'policy retrieval must be bypassed for a sensitive pay discussion',
  );
  a.check(result.citations.length === 0, 'an escalated answer should not cite policy documents');
  a.check(result.preRouted === true, 'the request should be flagged as pre-routed');
  a.check(
    result.usage.promptTokens === 0 && result.usage.completionTokens === 0,
    'pre-routing should not consume LLM tokens',
  );
  a.check(result.steps <= 2, 'pre-routing should avoid a multi-step LLM loop');
  a.check(escalation !== null, 'an escalation record should be persisted in MongoDB');
  a.check(
    /hr|people ops|escalat/i.test(result.answer),
    'the answer should tell the employee a human will follow up',
  );

  a.note(`escalation=${escalation?.escalationId ?? 'none'} steps=${result.steps}`);

  return {
    id: 5,
    name: 'Salary discrepancy → sensitive escalation',
    durationMs: Date.now() - startedAt,
    ...a.outcome,
    passed: !a.failed,
    payload: result,
  };
}

function printOutcome(outcome: ScenarioOutcome): void {
  const status = outcome.passed ? 'PASS' : 'FAIL';
  console.log(`\n[${status}] Scenario ${outcome.id}: ${outcome.name} (${outcome.durationMs} ms)`);

  for (const note of outcome.notes) {
    console.log(`  · ${note}`);
  }
  for (const failure of outcome.failures) {
    console.log(`  ✗ ${failure}`);
  }

  if (VERBOSE && outcome.payload !== undefined) {
    console.log(JSON.stringify(outcome.payload, null, 2));
  }
}

async function main(): Promise<void> {
  const startedAt = Date.now();
  console.log('PeoplePulse — live scenario evaluation');
  console.log('=====================================');

  await connectDatabase();
  console.log('MongoDB connected.');

  await resetState();
  console.log('Seed data, RAG index, and transient collections reset.');

  const scenarios = [
    { id: 1, name: 'Strong candidate → SHORTLIST + autonomous invite', run: scenario1 },
    { id: 2, name: 'Keyword-stuffed resume → REJECT, no invite', run: scenario2 },
    { id: 3, name: 'Probation employee requests EL → deterministic refusal', run: scenario3 },
    { id: 4, name: '3-day CL request → guardrail blocks the write', run: scenario4 },
    { id: 5, name: 'Salary discrepancy → sensitive escalation', run: scenario5 },
  ];

  const outcomes: ScenarioOutcome[] = [];

  for (const scenario of scenarios) {
    try {
      outcomes.push(await scenario.run());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      outcomes.push({
        id: scenario.id,
        name: scenario.name,
        passed: false,
        failures: [`scenario threw: ${message}`],
        notes: [],
        durationMs: 0,
      });
    }
  }

  outcomes.forEach(printOutcome);

  const passed = outcomes.filter((outcome) => outcome.passed).length;
  console.log('\nSummary');
  console.log('-------');
  for (const outcome of outcomes) {
    console.log(`  ${outcome.passed ? '✓' : '✗'} ${outcome.id}. ${outcome.name}`);
  }
  console.log(`\n${passed}/${outcomes.length} scenarios passed in ${Date.now() - startedAt} ms.`);

  await disconnectDatabase();

  if (passed !== outcomes.length) {
    process.exitCode = 1;
  }
}

main().catch(async (error) => {
  console.error('Evaluation failed to run:', error);
  await disconnectDatabase().catch(() => undefined);
  process.exitCode = 1;
});
