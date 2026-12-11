import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Check, ChevronDown, Globe, Hand, Loader2, MessageSquare, Send, Sparkles, Square, Trash2, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { agentCall, RequestCard, SavedLogins, type AgentRequest } from './AgentApply';
import type { FlowJob } from './AgentApplyFlow';

// Autopilot: apply to many saved jobs in the background. The browsers stay hidden; Skillsurger talks
// to the user here, in a chat on the website: questions it can't answer (remembered for next time),
// sign-ins, CAPTCHAs (the user opens the browser only for those) and a quick review before each submit.
// Queued applications keep running on the server if this tab is closed.

const SK = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/skillsurger-agent`;
async function sk<T = unknown>(route: string, body: Record<string, unknown>): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');
  const response = await fetch(`${SK}${route}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error === 'ai_unavailable' ? 'The AI service is unavailable right now. Please try again in a little while.' : data?.error || 'Something went wrong. Please try again.');
  return data as T;
}

export interface InboxRun {
  id: string; batch: boolean; status: string; activity: string | null; job_title: string; company: string; saved_job_id: string | null;
  step_count: number; error: string | null; result: { message?: string; confirmation?: string | null } | null; created_at: string; ended_at: string | null;
  live_view_url: string | null; request: AgentRequest | null;
}
export interface Consent { ok: boolean; linkedin: boolean; google: boolean; google_connected?: boolean; google_connecting?: boolean }
export interface Inbox { runs: InboxRun[]; consent: Consent; parallel: number }
interface Answer { id: string; question: string; answer: string; last_used_at: string | null }

const SKIP_REASON: Record<string, string> = {
  linkedin_consent_required: 'LinkedIn job: allow LinkedIn first',
  application_url_required: 'no application link',
  reviewed_board_flow: 'uses the reviewed board flow',
  weekly_limit_reached: 'weekly limit reached',
  run_already_active: 'already in progress',
  already_applied: 'already applied',
  approval_required: 'needs approval',
};
const isLinkedIn = (u?: string | null) => { try { return !!u && /(^|\.)linkedin\.com$/i.test(new URL(u).hostname); } catch { return false; } };
const btn = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600';
const primary = `${btn} bg-violet-600 text-white hover:bg-violet-700`;
const secondary = `${btn} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;
const input = 'min-h-10 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200';

// ---------- preparing jobs (tailored CV + approved application) and queueing them ----------
export interface Prep { total: number; done: number; failed: { title: string; company: string; reason: string }[] }
let prep: Prep = { total: 0, done: 0, failed: [] };
const prepListeners = new Set<(p: Prep) => void>();
const setPrep = (next: Prep) => { prep = next; prepListeners.forEach((l) => l(prep)); };
const openPanel = () => window.dispatchEvent(new Event('autopilot-open'));
/** Live progress of jobs being prepared (CV tailoring + queueing). */
export function usePrep() {
  const [p, setP] = useState<Prep>(prep);
  useEffect(() => { prepListeners.add(setP); setP(prep); return () => { prepListeners.delete(setP); }; }, []);
  return p;
}

/** The approved CV and application for a job (tailors and approves what's missing). `fresh` closes the old draft first. */
async function prepareAction(job: FlowJob, fresh = false): Promise<string> {
  const cvs = await supabase.from('skillsurger_tailored_cvs').select('id,status').eq('saved_job_id', job.id).order('version', { ascending: false });
  if (cvs.error) throw new Error('could not load the CV');
  if (!(cvs.data || []).some((c) => c.status === 'approved')) {
    const latest = (cvs.data || [])[0];
    const draftId: string = latest?.status === 'draft' ? latest.id : (await sk<{ cv: { id: string } }>('/tailor', { savedJobId: job.id })).cv.id;
    await sk('/cv-decision', { cvId: draftId, decision: 'approved' });
  }
  const make = () => sk<{ action: { id: string; state: string; payload_hash: string; payload: { execution_mode?: string } } }>('/application', { savedJobId: job.id, applicationUrl: job.application_url || '' });
  let { action } = await make();
  if (fresh && ['queued', 'needs_you'].includes(action.state)) { await sk('/application-close', { actionId: action.id }).catch(() => undefined); ({ action } = await make()); }
  if (action.payload.execution_mode === 'anchor') throw new Error('uses the reviewed board flow');
  if (action.state === 'needs_approval') {
    const { error } = await supabase.rpc('agent_decide_approval', { p_action_id: action.id, p_decision: 'approved', p_payload_hash: action.payload_hash });
    if (error) throw new Error('could not approve the application');
  }
  return action.id;
}

/** Prepare and queue jobs, three at a time; each starts applying as soon as it's queued. */
export async function startAutopilot(jobs: FlowJob[], fresh = false) {
  openPanel();
  const base = prep.done < prep.total ? prep : { total: 0, done: 0, failed: [] };
  setPrep({ ...base, total: base.total + jobs.length });
  const todo = [...jobs];
  const worker = async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      let reason = '';
      try {
        const actionId = await prepareAction(job, fresh);
        const r = await agentCall('/queue', { actionIds: [actionId] }) as { queued: number; skipped: { reason: string }[] };
        if (!r.queued) reason = SKIP_REASON[r.skipped[0]?.reason] || 'could not be queued';
      } catch (e) { reason = e instanceof Error ? e.message : 'something went wrong'; }
      setPrep({ ...prep, done: prep.done + 1, failed: reason ? [...prep.failed, { title: job.title, company: job.company, reason }] : prep.failed });
      window.dispatchEvent(new Event('autopilot-refresh'));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  window.dispatchEvent(new Event('saved-jobs-changed'));
}

// ---------- launcher: permission + start for the selected jobs ----------
export function AutopilotLauncher({ jobs, onClose }: { jobs: FlowJob[]; onClose: () => void }) {
  const [consent, setConsent] = useState<Consent | null>(null);
  const [agree, setAgree] = useState(false);
  const [linkedin, setLinkedin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const anyLinkedIn = jobs.some((j) => isLinkedIn(j.application_url));
  useEffect(() => {
    void agentCall('/me', {}).then((m: { consent: Consent }) => { setConsent(m.consent); setAgree(m.consent.ok); setLinkedin(m.consent.linkedin); }).catch((e) => setError(e.message));
  }, []);
  const go = async () => {
    setBusy(true); setError('');
    try {
      if (!consent?.ok || (anyLinkedIn && linkedin && !consent.linkedin)) await agentCall('/consent', { enabled: true, linkedin, google: consent?.google ?? true });
      const list = anyLinkedIn && !linkedin ? jobs.filter((j) => !isLinkedIn(j.application_url)) : jobs;
      void startAutopilot(list);
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setBusy(false); }
  };
  return createPortal(<div role="dialog" aria-modal="true" aria-label="Apply with Autopilot" className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-gray-900/60 p-4 backdrop-blur-sm">
    <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-6 w-6" aria-hidden="true" /></span>
        <div><h2 className="text-lg font-semibold text-gray-900">Apply to {jobs.length} job{jobs.length === 1 ? '' : 's'} with Autopilot</h2>
          <p className="text-sm text-gray-600">Skillsurger works through them in the background, a few at a time.</p></div>
      </div>
      <ul className="space-y-2 text-sm text-gray-700">
        {['Tailors your CV for each job, using only facts from your profile', 'Fills each application in a hidden secure browser and uploads your CV',
          'Asks you in the chat only when it must, and remembers your answers for the next jobs', 'Shows you each filled application to approve before it submits',
          'Keeps going if you close this tab: come back to answer questions'].map((t) =>
          <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />{t}</li>)}
      </ul>
      {consent && !consent.ok && <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-700">
        <input type="checkbox" checked={agree} className="mt-1 h-5 w-5 shrink-0" onChange={(e) => setAgree(e.target.checked)} />
        <span>I allow Skillsurger's AI agent to open these jobs in an Anchor browser and use my CV and details there. Page content is processed by Anchor and OpenAI. Passwords and codes I give are hidden from the AI. <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy details</a>.</span>
      </label>}
      {consent && anyLinkedIn && !consent.linkedin && <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        <input type="checkbox" checked={linkedin} className="mt-1 h-5 w-5 shrink-0" onChange={(e) => setLinkedin(e.target.checked)} />
        <span><strong>Some jobs are on LinkedIn.</strong> LinkedIn's terms do not allow automated tools and it may restrict accounts it detects. Tick to include them anyway; otherwise they're skipped.</span>
      </label>}
      {!consent && !error && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Getting ready…</p>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${primary} flex-1`} disabled={!consent || !agree || busy} onClick={() => void go()}>
          <Sparkles className="h-4 w-4" aria-hidden="true" />Start applying</button>
        <button type="button" className={secondary} onClick={onClose}>Not now</button>
      </div>
    </div>
  </div>, document.body);
}

// ---------- the chat ----------
export function BrowserModal({ url, title, onClose, children }: { url: string; title: string; onClose: () => void; children?: React.ReactNode }) {
  return createPortal(<div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[70] flex flex-col bg-gray-900/80 p-2 sm:p-6">
    <div className="flex items-center gap-3 rounded-t-xl bg-white px-4 py-3">
      <Globe className="h-5 w-5 text-violet-700" aria-hidden="true" /><p className="min-w-0 flex-1 truncate font-medium text-gray-900">{title}</p>
      {children}
      <button type="button" className={secondary} onClick={onClose} aria-label="Close the browser"><X className="h-4 w-4" />Close</button>
    </div>
    <iframe title={title} src={url} className="min-h-0 w-full flex-1 rounded-b-xl bg-white" sandbox="allow-same-origin allow-scripts" allow="clipboard-read; clipboard-write" />
  </div>, document.body);
}

type GStep = { state: string; message?: string; number?: string | null; connected?: boolean };
export function GoogleConnect({ consent, onChange }: { consent: Consent; onChange: () => void }) {
  const [step, setStep] = useState<GStep | null>(null);
  const [liveUrl, setLiveUrl] = useState<string | null>(null);
  const [showBrowser, setShowBrowser] = useState(false);
  const [value, setValue] = useState('');
  const [email, setEmail] = useState('');
  const [keep, setKeep] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const apply = (d: GStep & { live_view_url?: string }) => {
    if (d.live_view_url) setLiveUrl(d.live_view_url);
    if (d.state === 'done' || d.connected) { setStep(null); setShowBrowser(false); onChange(); return; }
    setStep(d); setValue('');
  };
  const run = async (fn: () => Promise<GStep>) => {
    setBusy(true); setMsg('');
    try { apply(await fn()); } catch (e) { setMsg(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  };
  const start = () => run(() => agentCall('/google/connect', {}));
  const send = (e: React.FormEvent) => {
    e.preventDefault(); const v = value;
    if (step?.state === 'email' || step?.state === 'error_email') setEmail(v.trim());
    void run(() => agentCall('/google/input', { value: v, ...(step?.state === 'password' ? { remember: keep, email } : {}) }));
  };
  const cancel = async () => { setStep(null); setShowBrowser(false); setLiveUrl(null); await agentCall('/google/cancel', {}).catch(() => undefined); onChange(); };
  const doneInBrowser = async () => {
    setBusy(true); setMsg('');
    try { const d = await agentCall('/google/done', {}); if (d.connected) { setStep(null); setShowBrowser(false); onChange(); } else setMsg('Google doesn\'t show you as signed in yet. Finish signing in, then press the button again.'); }
    catch (e) { setMsg(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(false); }
  };
  // While Google waits for the phone, check every few seconds.
  const waiting = step?.state === 'tap_number' || step?.state === 'approve_phone';
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { void agentCall('/google/check', {}).then(apply).catch(() => {}); }, 4000);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);

  if (consent.google_connected) return <p className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800"><Check className="h-4 w-4" />Google connected: job sites with "Sign in with Google" won't ask you to log in.</p>;
  const field = step && ['email', 'error_email', 'password', 'code'].includes(step.state) ? step.state : null;
  return <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm">
    <p className="font-medium text-gray-900">Connect Google once</p>
    {!step && <>
      <p className="text-gray-700">Sign in to Google once, right here in the chat. After that Skillsurger uses "Sign in with Google" on job sites, so you don't need a separate login for every portal.</p>
      <button type="button" className={primary} disabled={busy} onClick={() => void start()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Globe className="h-4 w-4" />}Connect Google</button>
    </>}
    {step && <div className="space-y-2" aria-live="polite">
      {step.message && <p className="rounded-lg bg-white px-3 py-2 text-gray-800"><Bot className="mr-1 inline h-4 w-4 text-violet-700" aria-hidden="true" />{step.message}</p>}
      {field && <form className="flex gap-2" onSubmit={send}>
        <input className={input} autoFocus value={value} onChange={(e) => setValue(e.target.value)} maxLength={500}
          aria-label={field === 'password' ? 'Google password' : field === 'code' ? 'Verification code' : 'Gmail address'}
          placeholder={field === 'password' ? 'Google password' : field === 'code' ? 'Code from Google' : 'you@gmail.com'}
          type={field === 'password' ? 'password' : field === 'code' ? 'text' : 'email'} inputMode={field === 'code' ? 'numeric' : undefined}
          autoComplete={field === 'password' ? 'current-password' : field === 'code' ? 'one-time-code' : 'email'} />
        <button type="submit" className={primary} disabled={busy || !value.trim()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Send</button>
      </form>}
      {field === 'password' && <>
        <label className="flex cursor-pointer items-start gap-2 text-xs text-gray-700">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0" />
          <span>Keep this Google login in my Skillsurger vault, so Skillsurger can sign in again by itself (encrypted, only for your account; remove it any time under Saved logins).</span>
        </label>
        <p className="text-xs text-gray-600">Typed straight into Google's sign-in page. The AI never sees it.</p>
      </>}
      {step.state === 'tap_number' && <div className="rounded-lg bg-white p-3 text-center">
        <p className="text-gray-700">Open the Google prompt on your phone and tap</p>
        <p className="my-1 text-4xl font-bold text-violet-700">{step.number || '?'}</p>
        <p className="flex items-center justify-center gap-2 text-xs text-gray-500"><Loader2 className="h-3.5 w-3.5 animate-spin" />Waiting for your phone…</p>
      </div>}
      {step.state === 'approve_phone' && <p className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-gray-700"><Loader2 className="h-4 w-4 animate-spin text-violet-600" />Approve the sign-in on your phone. This continues by itself.</p>}
      {step.state === 'fallback' && <p className="text-gray-700">Google wants you to finish this step yourself. Open the secure browser, complete it, then press "I've signed in".</p>}
      {busy && !field && <p className="flex items-center gap-2 text-gray-600"><Loader2 className="h-4 w-4 animate-spin" />Talking to Google…</p>}
      {msg && <p role="alert" className="text-red-700">{msg}</p>}
      <div className="flex flex-wrap gap-2">
        {liveUrl && <button type="button" className={step.state === 'fallback' ? primary : secondary} onClick={() => setShowBrowser(true)}><Globe className="h-4 w-4" />Open the browser</button>}
        <button type="button" className={secondary} onClick={() => void cancel()}>Cancel</button>
      </div>
    </div>}
    {!step && msg && <p role="alert" className="text-red-700">{msg}</p>}
    {showBrowser && liveUrl && <BrowserModal url={liveUrl} title="Sign in to Google" onClose={() => setShowBrowser(false)}>
      {msg && <span className="hidden max-w-xs text-xs text-red-700 md:block">{msg}</span>}
      <button type="button" className={primary} disabled={busy} onClick={() => void doneInBrowser()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}I've signed in</button>
    </BrowserModal>}
  </div>;
}

const QUICK = ['Notice period', 'Current salary (CTC)', 'Expected salary (CTC)', 'Total years of experience', 'Willing to relocate?', 'Preferred work location'];
export function SavedAnswers({ refreshKey }: { refreshKey: number }) {
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [q, setQ] = useState(''); const [a, setA] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(() => agentCall('/answers', {}).then((d) => setAnswers(d.answers || [])).catch(() => {}), []);
  useEffect(() => { void load(); }, [load, refreshKey]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault(); setError('');
    try { await agentCall('/answers/save', { question: q, answer: a }); setQ(''); setA(''); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save.'); }
  };
  const remove = async (id: string) => { await agentCall('/answers/delete', { id }).catch(() => undefined); setAnswers((l) => l.filter((x) => x.id !== id)); };
  const missing = QUICK.filter((x) => !answers.some((s) => s.question.toLowerCase() === x.toLowerCase()));
  return <details className="rounded-lg border border-gray-200 bg-white p-3 text-sm" open={answers.length === 0}>
    <summary className="cursor-pointer font-medium text-gray-900">Saved answers ({answers.length})</summary>
    <p className="mt-1 text-gray-600">Skillsurger fills these in on every form that asks, so you're only asked once. Add the common ones now to skip the questions later.</p>
    {answers.length > 0 && <ul className="mt-2 divide-y divide-gray-100">
      {answers.map((x) => <li key={x.id} className="flex items-start justify-between gap-2 py-2">
        <span className="min-w-0"><span className="block font-medium text-gray-800">{x.question}</span><span className="block break-words text-gray-600">{x.answer}</span></span>
        <button type="button" className="rounded p-2 text-gray-500 hover:bg-gray-100 hover:text-red-700" aria-label={`Remove ${x.question}`} onClick={() => void remove(x.id)}><Trash2 className="h-4 w-4" /></button>
      </li>)}
    </ul>}
    {missing.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{missing.map((m) =>
      <button key={m} type="button" onClick={() => setQ(m)} className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-medium text-violet-800 hover:bg-violet-100">+ {m}</button>)}</div>}
    <form className="mt-2 grid gap-2 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => void save(e)}>
      <input className={input} aria-label="Question" placeholder="Question, e.g. Notice period" value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} />
      <input className={input} aria-label="Your answer" placeholder="Your answer, e.g. 30 days" value={a} onChange={(e) => setA(e.target.value)} maxLength={2000} />
      <button type="submit" className={primary} disabled={!q.trim() || !a.trim()}>Save</button>
    </form>
    {error && <p role="alert" className="mt-1 text-red-700">{error}</p>}
  </details>;
}

export function RunItem({ run, onChanged, onOpenBrowser, children }: { run: InboxRun; onChanged: () => void; onOpenBrowser: (r: InboxRun) => void; children?: React.ReactNode }) {
  const [busy, setBusy] = useState(false);
  const live = ['starting', 'working', 'waiting_user', 'ready_to_submit'].includes(run.status);
  const act = async (route: string, body: Record<string, unknown>) => { setBusy(true); try { await agentCall(route, { runId: run.id, ...body }); } catch { /* shown on refresh */ } finally { setBusy(false); onChanged(); } };
  const label = `${run.job_title || 'Job'}${run.company ? ` at ${run.company}` : ''}`;
  const tone = run.status === 'submitted' ? 'border-green-200 bg-green-50' : run.request || run.status === 'check_needed' ? 'border-amber-300 bg-amber-50/60' : 'border-gray-200 bg-white';
  return <li id={`run-${run.id}`} className={`scroll-mt-4 space-y-2 rounded-xl border p-3 text-sm ${tone}`}>
    <div className="flex items-start gap-2">
      <span className="mt-0.5 shrink-0" aria-hidden="true">
        {run.status === 'submitted' ? <Check className="h-4 w-4 text-green-700" /> : ['starting', 'working'].includes(run.status) ? <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
          : run.request || run.status === 'check_needed' ? <Hand className="h-4 w-4 text-amber-600" /> : run.status === 'queued' ? <MessageSquare className="h-4 w-4 text-gray-400" /> : <Square className="h-4 w-4 text-gray-400" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-gray-900" title={label}>{label}</p>
        <p className="break-words text-gray-700">{run.status === 'submitted' ? (run.result?.confirmation ? `Applied. ${run.result.confirmation}` : 'Applied.') : run.status === 'queued' ? 'Waiting in line' : run.activity || 'Working…'}</p>
      </div>
      {(live || run.status === 'queued') && <button type="button" disabled={busy} onClick={() => void act('/stop', {})} className="shrink-0 rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-800" aria-label={`Stop ${label}`} title="Stop"><X className="h-4 w-4" /></button>}
    </div>
    {children}
    {run.request && <>
      <RequestCard key={run.request.id} runId={run.id} request={run.request} onAnswered={onChanged} onOpenBrowser={run.live_view_url ? () => onOpenBrowser(run) : undefined} />
      {run.live_view_url && run.request.kind !== 'submit_review' && <button type="button" className={secondary} onClick={() => onOpenBrowser(run)}><Globe className="h-4 w-4" />Open the browser</button>}
    </>}
    {run.status === 'check_needed' && <div className="space-y-2">
      <p className="text-amber-900">Skillsurger clicked submit but couldn't confirm it went through. Did it? (Check your email.)</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} disabled={busy} onClick={() => void act('/confirm-outcome', { submitted: true })}>Yes, it was submitted</button>
        <button type="button" className={secondary} disabled={busy} onClick={() => void act('/confirm-outcome', { submitted: false })}>No</button>
      </div>
    </div>}
    {(run.status === 'failed' || (run.status === 'stopped' && run.error === 'approval_required')) && run.saved_job_id && <button type="button" className={secondary} disabled={busy}
      onClick={() => { setBusy(true); void (async () => {
        const { data } = await supabase.from('saved_jobs').select('id,title,company,application_url').eq('id', run.saved_job_id!).maybeSingle();
        if (data) await startAutopilot([data as FlowJob], true);
        setBusy(false); onChanged();
      })(); }}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}{run.status === 'failed' ? 'Retry' : 'Approve again and retry'}</button>}
  </li>;
}

/** The floating Autopilot chat. Mount once on the dashboard. */
export default function AutopilotChat({ embedded = false }: { embedded?: boolean }) {
  const [open, setOpen] = useState(embedded);
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [p, setP] = useState<Prep>(prep);
  const [browserRun, setBrowserRun] = useState<InboxRun | null>(null);
  const [tick, setTick] = useState(0);
  const [approving, setApproving] = useState(false);
  const loading = useRef(false);

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try { setInbox(await agentCall('/inbox', {})); } catch { /* keep the last view */ } finally { loading.current = false; }
  }, []);
  useEffect(() => {
    prepListeners.add(setP);
    const onOpen = () => { setOpen(true); void load(); };
    const onRefresh = () => void load();
    window.addEventListener('autopilot-open', onOpen);
    window.addEventListener('autopilot-refresh', onRefresh);
    void load();
    return () => { prepListeners.delete(setP); window.removeEventListener('autopilot-open', onOpen); window.removeEventListener('autopilot-refresh', onRefresh); };
  }, [load]);

  const runs = useMemo(() => inbox?.runs || [], [inbox]);
  const preparing = p.done < p.total;
  const active = preparing || runs.some((r) => ['queued', 'starting', 'working', 'waiting_user', 'ready_to_submit'].includes(r.status));
  useEffect(() => {
    if (!active && !open) return;
    const t = setInterval(() => void load(), open ? 3000 : 10000);
    return () => clearInterval(t);
  }, [active, open, load]);
  // Browser modal follows the run; close it once that run no longer needs the user.
  useEffect(() => {
    if (!browserRun) return;
    const now = runs.find((r) => r.id === browserRun.id);
    if (!now?.live_view_url) setBrowserRun(null);
    else if (now.request?.id !== browserRun.request?.id) setBrowserRun(now);
  }, [runs, browserRun]);

  const needs = runs.filter((r) => r.request || r.status === 'check_needed');
  const working = runs.filter((r) => ['starting', 'working'].includes(r.status) && !r.request);
  const queued = runs.filter((r) => r.status === 'queued');
  const finished = runs.filter((r) => ['submitted', 'stopped', 'failed'].includes(r.status));
  const applied = finished.filter((r) => r.status === 'submitted').length;
  const reviews = needs.filter((r) => r.request?.kind === 'submit_review');
  if (!embedded && !inbox && !preparing) return null;
  if (!embedded && !open && !active && !runs.length) return null;

  const approveAll = async () => {
    setApproving(true);
    for (const r of reviews) await agentCall('/answer', { runId: r.id, requestId: r.request!.id, decision: 'approve' }).catch(() => undefined);
    setApproving(false); void load();
  };
  const stopAll = async () => { for (const r of [...queued, ...working, ...needs]) await agentCall('/stop', { runId: r.id }).catch(() => undefined); void load(); };
  const changed = () => { void load(); setTick((n) => n + 1); window.dispatchEvent(new Event('saved-jobs-changed')); };

  if (!open) return <button type="button" onClick={() => { setOpen(true); void load(); }}
    className="fixed bottom-4 right-4 z-50 inline-flex min-h-12 items-center gap-2 rounded-full bg-violet-600 px-5 font-semibold text-white shadow-xl hover:bg-violet-700">
    <Bot className="h-5 w-5" aria-hidden="true" />Autopilot
    {needs.length > 0 ? <span className="rounded-full bg-amber-400 px-2 text-xs font-bold text-gray-900">{needs.length} need{needs.length === 1 ? 's' : ''} you</span>
      : active ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
  </button>;

  return <aside aria-label="Skillsurger Autopilot" className={embedded ? 'flex h-full min-h-0 flex-col overflow-hidden bg-gray-50' : 'fixed inset-x-0 bottom-0 top-16 z-50 flex flex-col border-l border-gray-200 bg-gray-50 shadow-2xl sm:left-auto sm:top-0 sm:w-[28rem]'}>
    <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-gray-900">Skillsurger Autopilot</p>
        <p className="truncate text-xs text-gray-600" role="status">{applied} applied · {working.length} applying · {queued.length} in line · {needs.length} need you</p>
      </div>
      {!embedded && <button type="button" onClick={() => setOpen(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Minimise"><ChevronDown className="h-5 w-5" /></button>}
    </header>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
      {inbox && <GoogleConnect consent={inbox.consent} onChange={() => void load()} />}
      <SavedAnswers refreshKey={tick} />
      {preparing && <p className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-gray-700" role="status"><Loader2 className="h-4 w-4 animate-spin text-violet-600" />Tailoring CVs and preparing applications: {p.done} of {p.total}</p>}
      {p.failed.length > 0 && <details className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-medium text-gray-900">{p.failed.length} job{p.failed.length === 1 ? '' : 's'} not queued</summary>
        <ul className="mt-1 list-disc pl-5 text-gray-700">{p.failed.map((f, i) => <li key={i}>{f.title} at {f.company}: {f.reason}</li>)}</ul>
      </details>}

      {needs.length > 0 && <section className="space-y-2">
        <div className="flex items-center justify-between gap-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-amber-700">Needs you</h3>
          {reviews.length > 1 && <button type="button" className={primary} disabled={approving} onClick={() => void approveAll()}>
            {approving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}Submit all {reviews.length} reviewed</button>}</div>
        {reviews.length > 1 && <p className="text-xs text-gray-600">Check each filled form below first. "Submit all" submits every application waiting for review.</p>}
        <ul className="space-y-2">{needs.map((r) => <RunItem key={r.id} run={r} onChanged={changed} onOpenBrowser={setBrowserRun} />)}</ul>
      </section>}
      {working.length > 0 && <section className="space-y-2"><h3 className="text-xs font-semibold uppercase tracking-wide text-violet-700">Applying now</h3>
        <ul className="space-y-2">{working.map((r) => <RunItem key={r.id} run={r} onChanged={changed} onOpenBrowser={setBrowserRun} />)}</ul></section>}
      {queued.length > 0 && <details className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-medium text-gray-900">{queued.length} waiting in line</summary>
        <ul className="mt-2 space-y-2">{queued.map((r) => <RunItem key={r.id} run={r} onChanged={changed} onOpenBrowser={setBrowserRun} />)}</ul>
      </details>}
      {finished.length > 0 && <details className="rounded-lg border border-gray-200 bg-white p-3 text-sm" open={!active}>
        <summary className="cursor-pointer font-medium text-gray-900">Finished ({applied} applied)</summary>
        <ul className="mt-2 space-y-2">{[...finished].reverse().map((r) => <RunItem key={r.id} run={r} onChanged={changed} onOpenBrowser={setBrowserRun} />)}</ul>
      </details>}
      {!runs.length && !preparing && <p className="rounded-lg bg-white p-4 text-sm text-gray-600">{embedded ? 'Applications you start appear here: what Skillsurger is doing, and anything it needs from you.' : <>Select jobs under <strong>My applications</strong> and press <strong>Apply with Autopilot</strong>. Skillsurger applies in the background and talks to you here.</>}</p>}
      <SavedLogins refreshKey={String(tick)} />
    </div>
    {(queued.length + working.length + needs.length) > 0 && <footer className="flex items-center justify-between gap-2 border-t border-gray-200 bg-white px-4 py-2 text-xs text-gray-600">
      <span>Runs in the background. You can close this tab.</span>
      <button type="button" className={secondary} onClick={() => void stopAll()}><Square className="h-4 w-4" />Stop all</button>
    </footer>}
    {browserRun?.live_view_url && <BrowserModal url={browserRun.live_view_url} title={`${browserRun.job_title} · live browser`} onClose={() => setBrowserRun(null)}>
      {browserRun.request && browserRun.request.kind !== 'submit_review' && <button type="button" className={primary} onClick={() => void agentCall('/answer', { runId: browserRun.id, requestId: browserRun.request!.id, mode: 'browser' }).catch(() => undefined).then(() => { setBrowserRun(null); changed(); })}>
        <Check className="h-4 w-4" />Done, continue</button>}
    </BrowserModal>}
  </aside>;
}
