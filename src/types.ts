export type Track =
  | 'All'
  | 'GenAI / Agentic AI'
  | 'Java / Spring Boot'
  | 'Full-Stack / SDE-1'
  | 'Backend (Python)';

export type WorkMode = 'All' | 'Remote' | 'Hybrid' | 'On-site' | 'Not Specified';

export type ExperienceLevel =
  | 'All'
  | 'Fresher'
  | 'Entry Level'
  | 'Early Career'
  | 'Senior'
  | 'Manager';

export type ThemeMode = 'light' | 'dark';

export type ApplicationStatus = 'Saved' | 'Applied' | 'Interviewing' | 'Offer' | 'Rejected';

export type UserPlan = 'free' | 'pro';

export type ViewTab = 'explore' | 'tracker' | 'pricing' | 'post';

export interface Job {
  id: string;
  dbId?: string;
  dateFound: string;
  timeFound: string;
  postedDate: string;
  company: string;
  roleTitle: string;
  track: string;
  location: string;
  city: string;
  workMode: string;
  experience: string;
  experienceLevel?: Exclude<ExperienceLevel, 'All'>;
  salary: string;
  salaryDisclosed: boolean;
  source: string;
  matchScore: number;
  skills: string[];
  responsibilities: string;
  fitNotes: string;
  jobUrl: string;
  notes: string;
  isFeatured: boolean;
  isEmployerPosted: boolean;
}

export interface SavedJob {
  jobId: string;
  status: ApplicationStatus;
  dateApplied: string;
  notes: string;
  updatedAt: string;
}

export interface JobAlert {
  id: string;
  name: string;
  track: string;
  city: string;
  workMode: string;
  minScore: number;
  frequency: 'instant' | 'daily' | 'weekly';
  isActive: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  collegeName?: string;
  companyName?: string;
  experienceYears?: string;
  techStack?: string[];
  profileCompleted?: boolean;
  plan: UserPlan;
  isDemoUser: boolean;
}

export interface EmployerSubmission {
  id: string;
  company: string;
  roleTitle: string;
  track: string;
  location: string;
  workMode: string;
  experience: string;
  salary: string;
  skills: string;
  responsibilities: string;
  applyUrl: string;
  contactEmail: string;
  pkg: 'standard' | 'featured';
  createdAt: string;
}

export interface SeedMeta {
  totalJobs: number;
  totalScraperRuns: number;
  lastRunTimestamp: string;
  lastRunPortals: string;
}
