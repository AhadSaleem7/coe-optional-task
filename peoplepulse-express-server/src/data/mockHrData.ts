export interface EmployeeSeed {
  id: string;
  name: string;
  role: string;
  department: string;
  onProbation: boolean;
  leaveBalance: {
    CL: number;
    EL: number;
  };
}

export interface PolicyDocSeed {
  id: string;
  title: string;
  content: string;
}

export const EMPLOYEES: Record<string, EmployeeSeed> = {
  'EMP-101': {
    id: 'EMP-101',
    name: 'Aarav Sharma',
    role: 'Frontend Engineer',
    department: 'Engineering',
    onProbation: false,
    leaveBalance: { CL: 3, EL: 10 },
  },
  'EMP-102': {
    id: 'EMP-102',
    name: 'Meera Nair',
    role: 'Product Analyst',
    department: 'Product',
    onProbation: true, // Policy: Probation employees cannot take paid EL
    leaveBalance: { CL: 2, EL: 0 },
  },
};

export const POLICY_DOCS: PolicyDocSeed[] = [
  {
    id: 'DOC-LEAVE',
    title: 'Leave & Time-Off Policy 2026',
    content:
      'Casual Leave (CL) is capped at 2 consecutive days per request. Earned Leave (EL) requires 7 days advance notice for requests exceeding 3 days. Employees on probation are eligible only for CL and cannot avail EL.',
  },
  {
    id: 'DOC-HYBRID',
    title: 'Hybrid Work & Attendance Policy',
    content:
      'Gurgaon office employees follow a 3-day in-office hybrid schedule (Tue, Wed, Thu mandatory). Remote work exceeding 5 consecutive days requires Department Head approval.',
  },
  {
    id: 'DOC-TRAVEL',
    title: 'Relocation & Travel Reimbursement',
    content:
      'Outstation candidates invited for offline interviews in Gurgaon are reimbursed up to ₹8,000 for economy flights or 2AC train tickets upon uploading valid GST invoices.',
  },
];
