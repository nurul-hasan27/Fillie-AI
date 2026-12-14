export interface CloudUser {
  id: string;
  email: string;
  provider?: string;
}

export interface CloudSession {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms. */
  expiresAt: number;
  user: CloudUser;
}

export type OAuthProvider = 'google' | 'github' | 'apple';

export type ApplicationStatus = 'drafted' | 'filled' | 'needs_human' | 'applied' | 'interview' | 'offer' | 'rejected' | 'ghosted' | 'withdrawn';

export const APPLICATION_STATUSES: ApplicationStatus[] = ['drafted', 'filled', 'needs_human', 'applied', 'interview', 'offer', 'rejected', 'ghosted', 'withdrawn'];

/** Prepared by the job agent but not sent yet. */
export const UNSENT_STATUSES: ApplicationStatus[] = ['drafted', 'filled', 'needs_human'];

export interface MailRecord {
  direction: 'sent' | 'received' | 'draft';
  to?: string;
  from?: string;
  subject: string;
  body: string;
  at: string;
  attachment?: string;
}

/** The rest of the record: what happened, what was decided and what went out. */
export interface ApplicationDetails {
  location?: string;
  applyUrl?: string;
  submittedAt?: string;
  resumeTrack?: string;
  resumeText?: string;
  fitVerdict?: string;
  gaps?: string[];
  emails?: MailRecord[];
  timeline?: Array<{ at: string; text: string }>;
  decisions?: Array<{ what: string; answer: string }>;
  /** What was actually typed into the form. */
  filled?: Array<{ label: string; value: string }>;
  blanks?: string[];
  warnings?: string[];
  /** Skills waiting for a yes or no. */
  pendingSkills?: string[];
}

/** One of the job agent's picks for the day. */
export interface ShortlistItem {
  id: string;
  company: string;
  title: string;
  location: string;
  url: string;
  why: string;
  score: number;
  mode: 'fill' | 'package';
  choice: '' | 'want' | 'skip';
}

/** What the job agent records about an application. Saving a row never touches these. */
export interface AgentDetails {
  source: string;
  jdSnapshot: string;
  coverLetter: string;
  answers: Record<string, string>;
  fitScore: number | null;
  recruiterEmail: string;
  followUpAt: string | null;
  resumePath: string;
  details: ApplicationDetails;
}

import type { SavedAnswer } from './saved-answers';

export interface Application {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  /** ISO date-time of the scheduled interview, when status is "interview". */
  interviewAt: string | null;
  /** Offered package in lakhs per annum, when status is "offer". */
  offerLpa: number | null;
  /** ISO date (YYYY-MM-DD). */
  appliedAt: string;
  /** Short bullet points, e.g. "2 year bond". */
  notes: string[];
  /** 1-5, or null when unknown. The user always has the last word. */
  rating: number | null;
  ratingSource: 'ai' | 'user' | null;
  url: string;
  host: string;
  /** Name of the resume used to fill the form; shown when the role could not be read. */
  resumeName: string;
  /** Pay stated in the posting, copied as written (e.g. "8-12 LPA"). Empty when the posting does not say. */
  offeredCtc: string;
  /** Questions and answers the user hearted on the form, for reading again before the interview. */
  savedAnswers?: SavedAnswer[];
  /** Present on rows the job agent wrote. */
  agent?: AgentDetails;
  updatedAt: number;
}

export interface AccessState {
  allowed: boolean;
  plan: 'paid' | 'trial';
  /** Free fills left this week (trial only). */
  remaining: number;
  limit: number;
  signedIn: boolean;
  email?: string;
  /** Why access was refused, or a note such as "offline". */
  reason?: string;
}

export interface DeviceSignals {
  /** Random id created at install time. */
  install: string;
  /** Hash of hardware-level traits; the same across browsers on one machine. */
  hw: string;
  /** Hash of browser-level traits. */
  br: string;
}
