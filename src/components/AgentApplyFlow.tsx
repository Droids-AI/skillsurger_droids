import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bot, Check, FileText, Globe, Loader2, Send, Sparkles, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { AGENT_LIVE, AgentError, agentCall, RunPanel, stopOnClose, type Run } from './AgentApply';

// One-step "Apply with Skillsurger": a friendly intro, then a full-screen view that tailors the CV,
// prepares the application, starts the browser agent and shows the live browser with every step.
// Clicking Start is the user's approval of the tailored CV and application details; the final submit
// still waits for their review inside this view. Closing the view (or the browser tab) stops the agent,
// and starting another application stops the previous agent on the server.

const SK = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/skillsurger-agent`;
async function sk<T = unknown>(route: string, body: Record<string, unknown>): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Please sign in again.');
  const response = await fetch(`${SK}${route}`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error || 'Something went wrong. Please try again.');
  return data as T;
}

export interface FlowJob { id: string; title: string; company: string; application_url?: string | null }
interface Me { enabled: boolean; allowed: boolean; consent: { ok: boolean; linkedin: boolean; google: boolean } }
type Stage = 'tailor' | 'prepare' | 'browser' | 'apply';
const STAGES: { key: Stage; label: string; icon: JSX.Element }[] = [
  { key: 'tailor', label: 'Tailoring your CV to this job', icon: <FileText className="h-4 w-4" /> },
  { key: 'prepare', label: 'Preparing your application', icon: <Sparkles className="h-4 w-4" /> },
  { key: 'browser', label: 'Opening a secure browser', icon: <Globe className="h-4 w-4" /> },
  { key: 'apply', label: 'Applying for you', icon: <Send className="h-4 w-4" /> },
];
const TIPS = [
  'Only facts from your profile go into your CV.',
  'You can watch the browser live and take control any time.',
  'Nothing is submitted until you approve it.',
  'Passwords you give are hidden from the AI.',
];
const isLinkedInUrl = (u?: string | null) => { try { return !!u && /(^|\.)linkedin\.com$/i.test(new URL(u).hostname); } catch { return false; } };

/** Is the agent on for this user? Cached for the page so job lists don't call it per row. */
let mePromise: Promise<Me | null> | null = null;
/** true / false once known, null while checking. */
export function useAgentStatus(): boolean | null {
  const [status, setStatus] = useState<boolean | null>(null);
  useEffect(() => {
    mePromise ??= agentCall('/me', {}).catch(() => null) as Promise<Me | null>;
    let alive = true;
    void mePromise.then((m) => { if (alive) setStatus(!!m?.enabled && !!m?.allowed); });
    return () => { alive = false; };
  }, []);
  return status;
}
export const useAgentAvailable = () => useAgentStatus() === true;

export default function AgentApplyFlow({ job, onClose }: { job: FlowJob; onClose: (changed: boolean) => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [phase, setPhase] = useState<'intro' | 'working'>('intro');
  const [stage, setStage] = useState<Stage>('tailor');
  const [run, setRun] = useState<Run | null>(null);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [linkedin, setLinkedin] = useState(false);
  const [google, setGoogle] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [tip, setTip] = useState(0);
  const cancelled = useRef(false);
  const token = useRef('');
  const runRef = useRef<Run | null>(null);
  runRef.current = run;
  const linkedinJob = isLinkedInUrl(job.application_url);
  const live = !!run && AGENT_LIVE.includes(run.status);

  useEffect(() => {
    void agentCall('/me', {}).then((m: Me) => { setMe(m); setConsent(m.consent.ok); setLinkedin(m.consent.linkedin); setGoogle(m.consent.google); })
      .catch((e) => setError(e.message));
  }, []);

  // Keep a fresh token so the agent can be stopped even while the tab is closing.
  useEffect(() => {
    const refresh = () => void supabase.auth.getSession().then(({ data }) => { token.current = data.session?.access_token || ''; });
    refresh();
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const onHide = () => { const r = runRef.current; if (r && AGENT_LIVE.includes(r.status) && token.current) stopOnClose(r.id, token.current); };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);
  // Full screen: no page scrolling behind it.
  useEffect(() => { const prev = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { document.body.style.overflow = prev; }; }, []);
  useEffect(() => {
    if (phase !== 'working' || run) return;
    const t = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 3500);
    return () => clearInterval(t);
  }, [phase, run]);

  const close = useCallback(async (stop: boolean) => {
    cancelled.current = true;
    const r = runRef.current;
    if (stop && r && AGENT_LIVE.includes(r.status)) await agentCall('/stop', { runId: r.id }).catch(() => undefined);
    onClose(phase === 'working');
  }, [onClose, phase]);
  const requestClose = () => { if (live) setConfirmClose(true); else void close(false); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') requestClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const start = async () => {
    setPhase('working'); setError(''); cancelled.current = false;
    try {
      if (!me?.consent.ok || (linkedinJob && !me.consent.linkedin) || me.consent.google !== google)
        await agentCall('/consent', { enabled: true, linkedin, google });

      // 1. CV: the approved one for this job, else approve the latest draft, else tailor a new one.
      setStage('tailor');
      const cvs = await supabase.from('skillsurger_tailored_cvs').select('id,status').eq('saved_job_id', job.id).order('version', { ascending: false });
      if (cvs.error) throw new Error('Could not load your CV for this job.');
      if (!(cvs.data || []).some((c) => c.status === 'approved')) {
        const latest = (cvs.data || [])[0];
        const draftId: string = latest?.status === 'draft' ? latest.id : (await sk<{ cv: { id: string } }>('/tailor', { savedJobId: job.id })).cv.id;
        if (cancelled.current) return;
        await sk('/cv-decision', { cvId: draftId, decision: 'approved' });
      }
      if (cancelled.current) return;

      // 2. Application, approved by this Start click.
      setStage('prepare');
      const prepare = async () => {
        const { action } = await sk<{ action: { id: string; state: string; payload_hash: string; payload: { execution_mode?: string } } }>('/application',
          { savedJobId: job.id, applicationUrl: job.application_url || '' });
        if (action.payload.execution_mode === 'anchor') throw new Error('This job uses Skillsurger\'s reviewed application flow. Open "Prepare application" to continue.');
        if (action.state === 'needs_approval') {
          const { error: rpcError } = await supabase.rpc('agent_decide_approval', { p_action_id: action.id, p_decision: 'approved', p_payload_hash: action.payload_hash });
          if (rpcError) throw new Error('Could not approve the application. Please try again.');
        }
        return action;
      };
      let action = await prepare();
      if (cancelled.current) return;

      // 3. Browser agent. An approval older than a day has expired: prepare a fresh one once.
      setStage('browser');
      let started: { run: Run };
      try { started = await agentCall('/start', { actionId: action.id }); }
      catch (e) {
        if (!(e instanceof AgentError && e.code === 'approval_required')) throw e;
        await sk('/application-close', { actionId: action.id }).catch(() => undefined);
        action = await prepare();
        started = await agentCall('/start', { actionId: action.id });
      }
      if (cancelled.current) { await agentCall('/stop', { runId: started.run.id }).catch(() => undefined); return; }
      setStage('apply');
      setRun(started.run);
    } catch (e) {
      if (!cancelled.current) setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    }
  };

  const onRun = useCallback((r: Run) => setRun(r), []);
  const noop = useCallback(() => {}, []);
  const stageIndex = STAGES.findIndex((s) => s.key === stage);
  const finished = run && !AGENT_LIVE.includes(run.status);

  const body = phase === 'intro'
    ? <div className="flex min-h-full items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-6 w-6" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-gray-900">Let's apply to {job.title}</h2>
            <p className="text-sm text-gray-600">at {job.company}. Sit back: Skillsurger takes it from here.</p>
          </div>
        </div>
        <ul className="space-y-2 text-sm text-gray-700">
          {['Tailors your CV to this job, using only facts from your profile', 'Opens the application in a secure browser you can watch', 'Signs in, fills the form and uploads your CV', 'Asks you only when it needs you, and shows you everything before it submits'].map((t) =>
            <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" aria-hidden="true" />{t}</li>)}
        </ul>
        {!me && !error && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Getting ready…</p>}
        {me && !me.consent.ok && <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-700">
          <input type="checkbox" checked={consent} className="mt-1 h-5 w-5 shrink-0" onChange={(e) => setConsent(e.target.checked)} />
          <span>I allow Skillsurger's AI agent to open this job in an Anchor browser and use my CV and details there. Page content is processed by Anchor and OpenAI. Passwords and codes I give are hidden from the AI and deleted after the run, unless I choose to remember a site login. <a href="/privacy" target="_blank" rel="noreferrer" className="underline">Privacy details</a>.</span>
        </label>}
        {me && linkedinJob && <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <input type="checkbox" checked={linkedin} className="mt-1 h-5 w-5 shrink-0" onChange={(e) => setLinkedin(e.target.checked)} />
          <span><strong>LinkedIn:</strong> LinkedIn's terms do not allow automated tools, and LinkedIn may restrict accounts it detects. I understand the risk and want the agent to use my LinkedIn account.</span>
        </label>}
        {me && <label className="flex cursor-pointer items-start gap-3 text-sm text-gray-700">
          <input type="checkbox" checked={google} className="mt-1 h-5 w-5 shrink-0" onChange={(e) => setGoogle(e.target.checked)} />
          <span><strong>Sign in with Google</strong> where the site offers it. The first time, you sign in to Google yourself in the live browser; after that it stays signed in.</span>
        </label>}
        <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs text-violet-900">Keep this screen open while the agent works. Closing it stops the agent.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!me || !consent || (linkedinJob && !linkedin)} onClick={() => void start()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
            <Sparkles className="h-4 w-4" aria-hidden="true" />Start applying
          </button>
          <button type="button" onClick={() => void close(false)} className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700 hover:bg-gray-50">Not now</button>
        </div>
      </div>
    </div>
    : <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-gray-200 bg-white px-4 py-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-gray-900">{job.title}</p>
          <p className="truncate text-xs text-gray-600">{job.company} · Skillsurger is applying</p>
        </div>
        <ol className="hidden items-center gap-1 md:flex" aria-label="Progress">
          {STAGES.map((s, i) => {
            const done = i < stageIndex || (s.key === 'apply' && run?.status === 'submitted');
            return <li key={s.key} className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium transition-colors duration-500 ${done ? 'bg-green-100 text-green-800' : i === stageIndex ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
              {done ? <Check className="h-3.5 w-3.5" /> : s.icon}<span className="hidden lg:inline">{s.label.replace(/ (to this job|for you)$/, '')}</span>
            </li>;
          })}
        </ol>
        <button type="button" onClick={requestClose} aria-label={live ? 'Stop the agent and close' : 'Close'}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-gray-300 px-3 text-sm font-medium text-gray-700 hover:bg-gray-50">
          <X className="h-4 w-4" />{live ? 'Stop' : 'Close'}
        </button>
      </header>
      {confirmClose && <div role="alertdialog" aria-label="Stop the agent?" className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span className="flex-1">Stop the agent? Nothing has been submitted{run?.status === 'ready_to_submit' ? ' yet' : ''}, and you can start again later.</span>
        <button type="button" onClick={() => void close(true)} className="inline-flex min-h-10 items-center rounded-lg bg-amber-600 px-4 font-medium text-white hover:bg-amber-700">Stop and close</button>
        <button type="button" onClick={() => setConfirmClose(false)} className="inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-white px-4 font-medium">Keep going</button>
      </div>}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4 lg:overflow-hidden">
        {run ? <>
          {finished && run.status === 'submitted' && <div className="mb-4 flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-green-900">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-green-600 text-white"><Check className="h-6 w-6" /></span>
            <div><p className="font-semibold">You've applied to {job.title}!</p><p className="text-sm">Good luck. We've marked it as applied in your tracker.</p></div>
          </div>}
          <RunPanel run={run} onRun={onRun} onUpdate={noop} full />
        </> : <div className="flex flex-1 flex-col items-center justify-center gap-8 py-10 text-center">
          <div className="relative h-32 w-32" aria-hidden="true">
            <div className="absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,#7c3aed,#2563eb,#22c55e,#7c3aed)] motion-safe:animate-spin" style={{ animationDuration: '3s' }} />
            <div className="absolute inset-1.5 rounded-full bg-white" />
            <div className="absolute inset-0 flex items-center justify-center text-violet-700"><Bot className="h-12 w-12 motion-safe:animate-pulse" /></div>
          </div>
          <ol className="w-full max-w-sm space-y-3 text-left" aria-live="polite">
            {STAGES.map((s, i) => <li key={s.key} className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all duration-500 ${i === stageIndex ? 'bg-violet-50 font-medium text-violet-900 shadow-sm' : i < stageIndex ? 'text-green-800' : 'text-gray-400'}`}>
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${i < stageIndex ? 'bg-green-100' : i === stageIndex ? 'bg-violet-600 text-white' : 'bg-gray-100'}`}>
                {i < stageIndex ? <Check className="h-4 w-4" /> : i === stageIndex && !error ? <Loader2 className="h-4 w-4 animate-spin" /> : s.icon}
              </span>{s.label}
            </li>)}
          </ol>
          {error ? <div className="max-w-md space-y-3">
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
            <div className="flex justify-center gap-2">
              <button type="button" onClick={() => void start()} className="inline-flex min-h-10 items-center rounded-lg bg-violet-600 px-4 text-sm font-medium text-white hover:bg-violet-700">Try again</button>
              <button type="button" onClick={() => void close(false)} className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 px-4 text-sm font-medium text-gray-700">Close</button>
            </div>
          </div> : <p className="h-5 text-sm text-gray-500 transition-opacity">{TIPS[tip]}</p>}
        </div>}
      </div>
    </div>;

  return createPortal(<div role="dialog" aria-modal="true" aria-label={`Skillsurger applying to ${job.title}`}
    className={`fixed inset-0 z-[60] ${phase === 'intro' ? 'overflow-y-auto bg-gray-900/60 backdrop-blur-sm' : 'bg-gray-50'}`}>{body}</div>, document.body);
}
