import { escapeHtml } from './twilio-email.ts';

export interface CohortApplication {
  name: string;
  email: string;
  roleAndExperience: string;
  codeUrl: string;
  productionIncident: string;
}

// End of Friday 8 January 2027, India time.
export const APPLICATIONS_CLOSE = Date.parse('2027-01-09T00:00:00+05:30');
export const applicationsOpen = (now = Date.now(), closedEarly = false) => !closedEarly && now < APPLICATIONS_CLOSE;

const line = (value: unknown) => String(value ?? '').replace(/\s+/g, ' ').trim();

/** Accepts "github.com/me/repo" as well as a full address; returns '' if it is not a web link. */
export function normalizeCodeUrl(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw || /\s/.test(raw)) return '';
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') && !url.username ? url.href : '';
  } catch { return ''; }
}

export function parseApplication(input: Record<string, unknown>): { application: CohortApplication; errors: Record<string, string> } {
  const application = {
    name: line(input.name),
    email: line(input.email).toLowerCase(),
    roleAndExperience: line(input.roleAndExperience),
    codeUrl: normalizeCodeUrl(input.codeUrl),
    productionIncident: String(input.productionIncident ?? '').trim(),
  };
  const errors: Record<string, string> = {};
  if (!application.name || application.name.length > 120) errors.name = 'Enter your name.';
  if (application.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(application.email)) errors.email = 'Enter a valid email address.';
  if (!application.roleAndExperience || application.roleAndExperience.length > 300) errors.roleAndExperience = 'Enter your current role and years of professional coding.';
  if (!application.codeUrl || application.codeUrl.length > 500) errors.codeUrl = 'Enter a link to a repository or portfolio.';
  if (!application.productionIncident) errors.productionIncident = 'Tell us what broke and what you did about it.';
  else if (application.productionIncident.length > 3000) errors.productionIncident = 'Keep this under 3,000 characters.';
  return { application, errors };
}

const toHtml = (text: string) => `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033;white-space:pre-wrap">${escapeHtml(text)}</div>`;

// DRAFT wording: sent only after FDE_COHORT_EMAIL_ENABLED is switched on.
export function applicantEmail(application: CohortApplication) {
  const text = `Hi ${application.name},

Your application for the six-week FDE Cohort is in.

There is no payment yet. The next step is a twenty-minute call, within two working days. We will email you to arrange it.

The cohort starts on Saturday 9 January 2027: Saturdays and Sundays, 10:00 to 12:00 IST, for six weekends.

Questions? Email support@skillsurger.com.

Skillsurger
https://skillsurger.com/fde-cohort`;
  return { subject: 'Your FDE Cohort application is in', text, html: toHtml(text) };
}

export function inboxEmail(application: CohortApplication, id: string) {
  const text = `New FDE Cohort application

Name: ${application.name}
Email: ${application.email}
Current role and years of professional coding: ${application.roleAndExperience}
Code: ${application.codeUrl}

The last thing that broke in production, and what they did about it:
${application.productionIncident}

Next step: a twenty-minute call within two working days.
Application ID: ${id}`;
  return { subject: `FDE Cohort application: ${application.name}`, text, html: toHtml(text) };
}

// "Download Brochure" form on /fde-cohort: a lighter lead than a full application.
export const WORK_EXPERIENCE = ['0-1 years', '1-2 years', '2-5 years', '5-10 years', '10+ years'] as const;
export const PROGRAMMING_EXPERIENCE = ['No programming experience', 'Beginner', 'Intermediate', 'Advanced'] as const;
export const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+65', '+971'] as const;

export interface BrochureLead {
  name: string;
  email: string;
  countryCode: string;
  mobile: string;
  workExperience: string;
  programmingExperience: string;
}

export function parseBrochureLead(input: Record<string, unknown>): { lead: BrochureLead; errors: Record<string, string> } {
  const lead = {
    name: line(input.name),
    email: line(input.email).toLowerCase(),
    countryCode: line(input.countryCode),
    mobile: line(input.mobile).replace(/[\s()-]/g, ''),
    workExperience: line(input.workExperience),
    programmingExperience: line(input.programmingExperience),
  };
  const errors: Record<string, string> = {};
  if (!lead.name || lead.name.length > 120) errors.name = 'Enter your name.';
  if (lead.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) errors.email = 'Enter a valid email address.';
  if (!(COUNTRY_CODES as readonly string[]).includes(lead.countryCode)) errors.mobile = 'Choose a country code.';
  else if (lead.countryCode === '+91' ? !/^[6-9]\d{9}$/.test(lead.mobile) : !/^\d{6,14}$/.test(lead.mobile)) errors.mobile = 'Enter a valid mobile number.';
  if (!(WORK_EXPERIENCE as readonly string[]).includes(lead.workExperience)) errors.workExperience = 'Choose your work experience.';
  if (!(PROGRAMMING_EXPERIENCE as readonly string[]).includes(lead.programmingExperience)) errors.programmingExperience = 'Choose your programming experience.';
  return { lead, errors };
}
