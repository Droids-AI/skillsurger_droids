import { supabase } from './supabase';
import { getAttribution } from './attribution';

export type CohortApplicationInput = {
  name: string; email: string; roleAndExperience: string; codeUrl: string; productionIncident: string;
};
export type CohortApplicationResult =
  | { ok: true; confirmationSent: boolean }
  | { ok: false; closed: boolean; message: string; fields: Partial<Record<keyof CohortApplicationInput, string>> };

export async function submitCohortApplication(input: CohortApplicationInput, requestId: string): Promise<CohortApplicationResult> {
  const { data, error } = await supabase.functions.invoke('register-cohort-application', {
    body: { ...input, requestId, attribution: getAttribution() },
  });
  if (!error && data?.applicationId) return { ok: true, confirmationSent: data.confirmationSent === true };
  let body = data;
  if (error && 'context' in error && error.context instanceof Response) {
    try { body = await error.context.clone().json(); } catch { /* Use the fallback message. */ }
  }
  return {
    ok: false,
    closed: body?.closed === true,
    message: body?.errors ? 'Check the highlighted fields.' : body?.error || 'We could not save your application. Please try again.',
    fields: body?.errors || {},
  };
}

/** False only when the server says applications are closed; a failed check leaves the form usable. */
export async function cohortApplicationsOpen(): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke('register-cohort-application', { method: 'GET' });
  return !!error || data?.open !== false;
}
