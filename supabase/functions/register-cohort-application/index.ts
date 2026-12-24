// Public application form on /fde-cohort: store, confirm to the applicant, notify the inbox.
// Secrets: FDE_COHORT_EMAIL_ENABLED (applicant confirmation), FDE_COHORT_NOTIFY_ENABLED
// (inbox notification), FDE_COHORT_INBOX (defaults to support@skillsurger.com),
// FDE_COHORT_FULL=true (stop applications early, once 30 seats are paid).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { applicationsOpen, applicantEmail, inboxEmail, parseApplication } from '../_shared/cohortApplication.ts';
import { emailConfigured, EmailSendError, sendEmail, type EmailSwitch } from '../_shared/twilio-email.ts';

const origins = (Deno.env.get('WEBINAR_ALLOWED_ORIGINS') || 'https://skillsurger.com,https://www.skillsurger.com').split(',');
const clip = (value: unknown, max = 100) => String(value ?? '').trim().slice(0, max);

// Claims the send first, so a retried request can never email twice.
async function deliver(
  admin: SupabaseClient, id: string, column: 'confirmation_status' | 'notification_status', enabledSwitch: EmailSwitch,
  to: string, message: { subject: string; text: string; html: string },
): Promise<void> {
  try {
    const claim = await admin.from('fde_cohort_applications')
      .update({ [column]: emailConfigured(enabledSwitch) ? 'sending' : 'unconfigured' })
      .eq('id', id).eq(column, 'pending').select('id');
    if (claim.error) throw new Error('claim_failed');
    if (claim.data.length !== 1 || !emailConfigured(enabledSwitch)) return;
    let status = 'accepted';
    try { await sendEmail({ to: { address: to }, ...message }, enabledSwitch); }
    catch (error) {
      status = error instanceof EmailSendError && error.uncertain ? 'unknown' : 'failed';
      console.error(JSON.stringify({ area: 'cohort-application', code: `${column}_${status}`, id, httpStatus: error instanceof EmailSendError ? error.httpStatus : undefined }));
    }
    const saved = await admin.from('fde_cohort_applications').update({ [column]: status }).eq('id', id);
    if (saved.error) throw new Error('status_failed');
  } catch {
    // The application is already stored; an email problem must not fail it.
    console.error(JSON.stringify({ area: 'cohort-application', code: `${column}_not_recorded`, id }));
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('origin') || '';
  if (!origins.includes(origin)) return new Response('Forbidden', { status: 403 });
  const headers = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', Vary: 'Origin', 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  const open = applicationsOpen(Date.now(), Deno.env.get('FDE_COHORT_FULL') === 'true');
  if (request.method === 'GET') return respond({ open });
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
  if (!open) return respond({ error: 'Applications for this cohort are closed.', closed: true }, 410);
  const reference = crypto.randomUUID();
  try {
    const raw = await request.text();
    if (raw.length > 20000) return respond({ error: 'Request too large' }, 413);
    let input;
    try { input = JSON.parse(raw); } catch { return respond({ error: 'Invalid request' }, 400); }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return respond({ error: 'Invalid request' }, 400);
    const { application, errors } = parseApplication(input);
    if (Object.keys(errors).length) return respond({ errors }, 400);
    if (!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(String(input.requestId || ''))) return respond({ error: 'Invalid request' }, 400);

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${Deno.env.get('RATE_LIMIT_SALT') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}:${ip}`));
    const limit = await admin.rpc('webinar_rate_limit', { p_key: 'cohort:' + Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('') });
    if (limit.error) throw new Error('rate_limit_failed');
    if (!limit.data) return respond({ error: 'Too many attempts. Please retry in 10 minutes.' }, 429);

    const source = input.attribution && typeof input.attribution === 'object' && !Array.isArray(input.attribution) ? input.attribution : {};
    const attribution = Object.fromEntries(['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'utmTerm', 'gclid', 'landingPage', 'referrer'].map(key => [key, clip(source[key], 200)]));
    const saved = await admin.from('fde_cohort_applications').upsert({
      request_id: input.requestId, name: application.name, email: application.email,
      role_and_experience: application.roleAndExperience, code_url: application.codeUrl,
      production_incident: application.productionIncident, attribution,
    }, { onConflict: 'request_id', ignoreDuplicates: true }).select('id');
    if (saved.error) throw new Error('save_failed');
    const isNew = (saved.data?.length ?? 0) > 0;
    const row = await admin.from('fde_cohort_applications').select('id').eq('request_id', input.requestId).single();
    if (row.error) throw new Error('read_failed');
    const id = row.data.id as string;

    await Promise.all([
      deliver(admin, id, 'confirmation_status', 'FDE_COHORT_EMAIL_ENABLED', application.email, applicantEmail(application)),
      deliver(admin, id, 'notification_status', 'FDE_COHORT_NOTIFY_ENABLED', Deno.env.get('FDE_COHORT_INBOX')?.trim() || 'support@skillsurger.com', inboxEmail(application, id)),
    ]);
    if (isNew) {
      // Mirror to the shared Google Sheet ("FDE Cohort Applications" tab). Best-effort:
      // Supabase stays the record, so a Sheets problem must not fail a saved application.
      const sync = fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/sheets-sync`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ formType: 'fde_cohort_application', applicationId: id, requestId: input.requestId, ...application, ...attribution }),
      }).then(async response => {
        if (!response.ok || (await response.json())?.success !== true) throw new Error('sync_failed');
      }).catch(() => console.error(JSON.stringify({ area: 'cohort-sheets', code: 'sheets_sync_failed', id })));
      // deno-lint-ignore no-explicit-any
      const runtime = (globalThis as any).EdgeRuntime;
      if (runtime?.waitUntil) runtime.waitUntil(sync); else await sync;
    }
    const status = await admin.from('fde_cohort_applications').select('confirmation_status').eq('id', id).single();
    return respond({ applicationId: id, confirmationSent: status.data?.confirmation_status === 'accepted' });
  } catch (error) {
    console.error(JSON.stringify({ area: 'cohort-application', code: error instanceof Error ? error.message.slice(0, 60) : 'request_failed', reference }));
    return respond({ error: 'We could not save your application. Please try again.', reference }, 500);
  }
});
