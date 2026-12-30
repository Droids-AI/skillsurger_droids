// Options for the "Download Brochure" form on /fde-cohort. Kept free of the Supabase
// client so the page can be prerendered; the server checks the same lists.
export const WORK_EXPERIENCE = ['0-1 years', '1-2 years', '2-5 years', '5-10 years', '10+ years'];
export const PROGRAMMING_EXPERIENCE = ['No programming experience', 'Beginner', 'Intermediate', 'Advanced'];
export const COUNTRY_CODES = ['+91', '+1', '+44', '+61', '+65', '+971'];
export const BROCHURE_URL = '/fde-cohort-brochure.pdf';

export type BrochureLeadInput = {
  name: string; email: string; countryCode: string; mobile: string; workExperience: string; programmingExperience: string;
};
