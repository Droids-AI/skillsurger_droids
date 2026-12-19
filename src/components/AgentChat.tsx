import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bot, Briefcase, Check, ExternalLink, Hand, Loader2, Plus, Send, Settings, Sparkles, Square, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { postedLabel } from '../lib/utils';
import { AGENT_LIVE, agentCall, SavedLogins } from './AgentApply';
import { AutopilotLauncher, BrowserModal, GoogleConnect, RunItem, SavedAnswers, usePrep, type Inbox, type InboxRun } from './Autopilot';
import type { FlowJob } from './AgentApplyFlow';

// Skillsurger Agent: one chat to find jobs, save them, start applications and follow them.
// Applications run in the background; each batch appears in the conversation as a live message with
// every step, question and review, so the user never leaves the chat. The chat history stays on this device.

interface JobCard { job_id: string; title: string; company: string; location: string; apply_url: string | null; posted: string | null; snippet: string }
type Card = { type: 'jobs'; query: string; location: string; jobs: JobCard[] } | { type: 'apply'; jobs: FlowJob[] } | { type: 'google' } | { type: 'inbox' } | { type: 'refresh' };
interface Msg { role: 'user' | 'assistant'; content: string; cards?: Card[]; context?: string; at?: number }

export const AGENT_NAME = 'AI Auto Job Application Agent';
const PROFILE_PROMPT = 'Find jobs based on my profile and apply';
const SUGGESTIONS = [PROFILE_PROMPT, 'Find data engineer jobs in Bengaluru', 'Apply to all my saved jobs', 'What are you applying to right now?', 'My notice period is 30 days', 'Connect my Google account'];
const btn = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50';
const primary = `${btn} bg-violet-600 text-white hover:bg-violet-700`;
const secondary = `${btn} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;
/** Job boards send either a date or text like "3 days ago"; show whichever reads correctly. */

/** Save search results to the tracker (skips ones already saved); returns the saved rows. */
async function saveJobs(jobs: JobCard[]): Promise<FlowJob[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Please sign in again.');
  const out: FlowJob[] = [];
  for (const j of jobs) {
    const existing = await supabase.from('saved_jobs').select('id,title,company,application_url').eq('user_id', user.id).eq('title', j.title).eq('company', j.company).limit(1).maybeSingle();
    if (existing.data) {
      if (!existing.data.application_url && j.apply_url) await supabase.from('saved_jobs').update({ application_url: j.apply_url }).eq('id', existing.data.id);
      out.push({ ...existing.data, application_url: existing.data.application_url || j.apply_url });
      continue;
    }
    const ins = await supabase.from('saved_jobs').insert({ user_id: user.id, title: j.title, company: j.company, location: j.location || '', description: j.snippet || j.title, type: 'Full-time', application_url: j.apply_url })
      .select('id,title,company,application_url').single();
    if (ins.error) throw new Error('Could not save a job. Please try again.');
    out.push(ins.data as FlowJob);
  }
  window.dispatchEvent(new Event('saved-jobs-changed'));
  return out;
}

function JobsCard({ card, onLaunch }: { card: Extract<Card, { type: 'jobs' }>; onLaunch: (jobs: FlowJob[]) => void }) {
  const [picked, setPicked] = useState<Set<string>>(new Set(card.jobs.filter((j) => j.apply_url).map((j) => j.job_id)));
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const chosen = card.jobs.filter((j) => picked.has(j.job_id));
  const act = async (apply: boolean) => {
    setBusy(apply ? 'apply' : 'save'); setNote('');
    try {
      const saved = await saveJobs(chosen);
      if (apply) onLaunch(saved.filter((j) => j.application_url));
      else setNote(`Saved ${saved.length} job${saved.length === 1 ? '' : 's'} to My applications.`);
    } catch (e) { setNote(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(''); }
  };
  if (!card.jobs.length) return <p className="rounded-lg bg-white p-3 text-sm text-gray-600">No jobs found for "{card.query}" in {card.location}.</p>;
  return <div className="space-y-2 rounded-xl border border-gray-200 bg-white p-3 text-sm">
    <div className="flex items-center justify-between gap-2 border-b border-gray-100 pb-2">
      <label className="flex cursor-pointer items-center gap-2 font-medium text-gray-800">
        <input type="checkbox" className="h-4 w-4 accent-violet-600" checked={picked.size === card.jobs.length}
          ref={(el) => { if (el) el.indeterminate = picked.size > 0 && picked.size < card.jobs.length; }}
          onChange={() => setPicked(picked.size === card.jobs.length ? new Set() : new Set(card.jobs.map((j) => j.job_id)))} />
        {picked.size === card.jobs.length ? 'Unselect all' : 'Select all'}
      </label>
      <span className="text-xs text-gray-500">{picked.size} of {card.jobs.length} selected</span>
    </div>
    <ul className="max-h-96 divide-y divide-gray-100 overflow-y-auto">
      {card.jobs.map((j) => <li key={j.job_id} className="flex items-start gap-3 py-2">
        <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-violet-600" checked={picked.has(j.job_id)} aria-label={`Select ${j.title} at ${j.company}`}
          onChange={() => setPicked((cur) => { const n = new Set(cur); if (n.has(j.job_id)) n.delete(j.job_id); else n.add(j.job_id); return n; })} />
        <div className="min-w-0 flex-1">
          <p className="font-medium text-gray-900">{j.title}</p>
          <p className="text-gray-600">{j.company}{j.location ? ` · ${j.location}` : ''}{postedLabel(j.posted) ? ` · ${postedLabel(j.posted)}` : ''}</p>
          {!j.apply_url && <p className="text-xs text-amber-700">No direct application link: you can save it, but Autopilot can't apply.</p>}
        </div>
        {j.apply_url && <a href={j.apply_url} target="_blank" rel="noreferrer" className="shrink-0 rounded p-1.5 text-gray-500 hover:bg-gray-100" aria-label={`Open ${j.title}`}><ExternalLink className="h-4 w-4" /></a>}
      </li>)}
    </ul>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={primary} disabled={!chosen.some((j) => j.apply_url) || !!busy} onClick={() => void act(true)}>
        {busy === 'apply' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}Apply to {chosen.filter((j) => j.apply_url).length} selected</button>
      <button type="button" className={secondary} disabled={!chosen.length || !!busy} onClick={() => void act(false)}>
        {busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Briefcase className="h-4 w-4" />}Save selected</button>
    </div>
    {note && <p role="status" className="text-gray-700">{note}</p>}
  </div>;
}

function GoogleCard() {
  const [consent, setConsent] = useState<{ ok: boolean; linkedin: boolean; google: boolean; google_connected?: boolean } | null>(null);
  const load = () => void agentCall('/me', {}).then((m) => setConsent(m.consent)).catch(() => {});
  useEffect(load, []);
  if (!consent) return <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Loading…</p>;
  if (!consent.ok) return <p className="rounded-lg bg-white p-3 text-sm text-gray-700">Start your first application to give Skillsurger permission, then connect Google.</p>;
  return <GoogleConnect consent={consent} onChange={load} />;
}


interface ActivityStep { id: number; run_id: string; kind: string; summary: string; created_at: string; site: string }
const KIND_DOT: Record<string, string> = { error: 'bg-red-500', ask: 'bg-amber-500', submit: 'bg-green-600', done: 'bg-green-600', info: 'bg-violet-500' };
const needsYou = (r: InboxRun) => !!r.request || r.status === 'check_needed';
const time = (v: string) => new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Applications and their steps, refreshed every few seconds while anything is happening. */
function useFeed() {
  const [inbox, setInbox] = useState<Inbox | null>(null);
  const [steps, setSteps] = useState<ActivityStep[]>([]);
  const prep = usePrep();
  const loading = useRef(false);
  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    try {
      const [i, a] = await Promise.all([agentCall('/inbox', {}) as Promise<Inbox>, agentCall('/activity', { limit: 200 }).catch(() => null)]);
      setInbox(i);
      if (a) setSteps(a.steps || []);
    } catch { /* keep the last view */ } finally { loading.current = false; }
  }, []);
  const active = prep.done < prep.total || !!inbox?.runs.some((r) => r.status === 'queued' || AGENT_LIVE.includes(r.status));
  useEffect(() => {
    void load();
    const on = () => void load();
    window.addEventListener('autopilot-refresh', on);
    window.addEventListener('autopilot-open', on);
    return () => { window.removeEventListener('autopilot-refresh', on); window.removeEventListener('autopilot-open', on); };
  }, [load]);
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === 'visible') void load(); }, active ? 3000 : 15000);
    return () => clearInterval(t);
  }, [active, load]);
  return { inbox, steps, prep, load };
}

/** What Skillsurger did on one application, oldest first; the latest steps show while it runs. */
function RunSteps({ steps, run }: { steps: ActivityStep[]; run: InboxRun }) {
  const live = AGENT_LIVE.includes(run.status);
  const [all, setAll] = useState(false);
  if (!steps.length) return null;
  const preview = live ? 4 : run.status === 'failed' ? 1 : 0;
  const shown = all ? steps : steps.slice(-preview);
  return <div className="ml-6 space-y-1">
    {shown.length > 0 && <ol className="space-y-1 border-l border-gray-200 pl-3">
      {shown.map((s, i) => <li key={s.id} className="relative text-[13px]">
        <span className={`absolute -left-[17px] top-1.5 h-2 w-2 rounded-full ${KIND_DOT[s.kind] || 'bg-gray-400'} ${live && i === shown.length - 1 ? 'animate-pulse' : ''}`} aria-hidden="true" />
        <span className="text-gray-800">{s.summary}</span>
        <span className="ml-1.5 text-xs text-gray-400">{time(s.created_at)}{s.site ? ` · ${s.site}` : ''}</span>
      </li>)}
    </ol>}
    {steps.length > preview && <button type="button" onClick={() => setAll(!all)} className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline">
      <Activity className="h-3.5 w-3.5" aria-hidden="true" />{all ? 'Show less' : preview ? `Show all ${steps.length} steps` : `Show what Skillsurger did (${steps.length} steps)`}</button>}
  </div>;
}

/** One batch of applications, as a live message in the conversation. */
function BatchMessage({ runs, stepsByRun, onChanged, onOpenBrowser }: { runs: InboxRun[]; stepsByRun: Map<string, ActivityStep[]>; onChanged: () => void; onOpenBrowser: (r: InboxRun) => void }) {
  const queued = runs.filter((r) => r.status === 'queued');
  const rest = runs.filter((r) => r.status !== 'queued');
  const applied = runs.filter((r) => r.status === 'submitted').length;
  const working = runs.filter((r) => ['starting', 'working'].includes(r.status) && !needsYou(r)).length;
  const needs = runs.filter(needsYou).length;
  const stopped = runs.filter((r) => ['failed', 'stopped'].includes(r.status)).length;
  const done = !queued.length && !runs.some((r) => AGENT_LIVE.includes(r.status) || needsYou(r));
  const summary = [applied && `${applied} applied`, working && `${working} applying now`, needs && `${needs} need${needs === 1 ? 's' : ''} you`, queued.length && `${queued.length} in line`, stopped && `${stopped} stopped`].filter(Boolean).join(' · ');
  const item = (r: InboxRun) => <RunItem key={r.id} run={r} onChanged={onChanged} onOpenBrowser={onOpenBrowser}><RunSteps steps={stepsByRun.get(r.id) || []} run={r} /></RunItem>;
  return <div className="flex gap-3">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true">
      {done ? <Bot className="h-4 w-4" /> : <Loader2 className="h-4 w-4 animate-spin" />}</span>
    <div className="min-w-0 flex-1 space-y-2">
      <p className="pt-1 text-[15px] text-gray-900">
        {done ? `Finished ${runs.length} application${runs.length === 1 ? '' : 's'}.` : `Applying to ${runs.length} job${runs.length === 1 ? '' : 's'} for you.`}
        <span className="block text-sm text-gray-500" role="status">{summary || 'Starting…'} · started {time(runs[0].created_at)}</span>
      </p>
      <ul className="space-y-2">{rest.map(item)}</ul>
      {queued.length > 0 && <details className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
        <summary className="cursor-pointer font-medium text-gray-800">{queued.length} waiting in line</summary>
        <ul className="mt-2 space-y-2">{queued.map(item)}</ul>
      </details>}
    </div>
  </div>;
}

/** Group runs started together (within 5 minutes of the first) into one message. */
function batchesOf(runs: InboxRun[]) {
  const out: InboxRun[][] = [];
  for (const r of [...runs].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))) {
    const last = out[out.length - 1];
    if (last && Date.parse(r.created_at) - Date.parse(last[0].created_at) < 5 * 60000) last.push(r); else out.push([r]);
  }
  return out;
}

export default function AgentChat() {
  const [uid, setUid] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [since, setSince] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [launch, setLaunch] = useState<FlowJob[] | null>(null);
  const [settings, setSettings] = useState(false);
  const [browserRun, setBrowserRun] = useState<InboxRun | null>(null);
  const [tick, setTick] = useState(0);
  const [approving, setApproving] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const key = uid ? `ss-agent-chat-${uid}` : '';
  const { inbox, steps, prep, load } = useFeed();

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id || '')); }, []);
  useEffect(() => {
    if (!key) return;
    try { setMessages(JSON.parse(localStorage.getItem(key) || '[]')); } catch { setMessages([]); }
    setSince(Number(localStorage.getItem(`${key}-since`)) || 0);
  }, [key]);
  useEffect(() => { if (key) localStorage.setItem(key, JSON.stringify(messages.slice(-60))); }, [messages, key]);

  const runs = useMemo(() => inbox?.runs || [], [inbox]);
  const stepsByRun = useMemo(() => {
    const m = new Map<string, ActivityStep[]>();
    for (const s of [...steps].reverse()) m.set(s.run_id, [...(m.get(s.run_id) || []), s]);
    return m;
  }, [steps]);
  // The conversation: messages and application batches in time order. A new chat hides older finished batches.
  const items = useMemo(() => {
    const list: ({ kind: 'msg'; at: number; m: Msg; i: number } | { kind: 'batch'; at: number; runs: InboxRun[] })[] = messages.map((m, i) => ({ kind: 'msg' as const, at: m.at || 0, m, i }));
    for (const b of batchesOf(runs)) {
      const at = Date.parse(b[0].created_at);
      if (at >= since || b.some((r) => r.status === 'queued' || AGENT_LIVE.includes(r.status) || needsYou(r))) list.push({ kind: 'batch', at, runs: b });
    }
    return list.sort((a, b) => a.at - b.at);
  }, [messages, runs, since]);

  // Starting applications from My applications, below the chat: bring the conversation back into view.
  useEffect(() => {
    const top = () => { atBottom.current = true; window.scrollTo({ top: 0, behavior: 'smooth' }); };
    window.addEventListener('autopilot-open', top);
    return () => window.removeEventListener('autopilot-open', top);
  }, []);

  // Follow new activity like a live chat, unless the user scrolled up to read.
  useEffect(() => { if (atBottom.current) scroller.current?.scrollTo({ top: scroller.current.scrollHeight }); }, [items, steps, busy, prep]);
  useEffect(() => {
    if (!browserRun) return;
    const now = runs.find((r) => r.id === browserRun.id);
    if (!now?.live_view_url) setBrowserRun(null);
    else if (now.request?.id !== browserRun.request?.id) setBrowserRun(now);
  }, [runs, browserRun]);

  const send = async (content: string) => {
    const t = content.trim();
    if (!t || busy) return;
    const next: Msg[] = [...messages, { role: 'user', content: t, at: Date.now() }];
    atBottom.current = true;
    setMessages(next); setText(''); setBusy(true); setError('');
    try {
      const history = next.slice(-12).map((m) => ({ role: m.role, content: (m.content.slice(0, 1200) + (m.context ? '\n' + m.context : '')).slice(0, 2400) }));
      const d = await agentCall('/chat', { messages: history }) as { reply: string; cards: Card[]; context?: string };
      setMessages((cur) => [...cur, { role: 'assistant', content: d.reply, cards: d.cards, context: d.context || undefined, at: Date.now() }]);
      if (d.cards.some((c) => ['inbox', 'refresh'].includes(c.type))) { window.dispatchEvent(new Event('autopilot-refresh')); window.dispatchEvent(new Event('saved-jobs-changed')); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  };
  const newChat = () => { const now = Date.now(); setMessages([]); setSince(now); if (key) localStorage.setItem(`${key}-since`, String(now)); };
  const changed = () => { void load(); setTick((n) => n + 1); window.dispatchEvent(new Event('saved-jobs-changed')); };
  const jumpTo = (id?: string) => { if (id) document.getElementById(`run-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); };

  const needs = runs.filter(needsYou);
  const reviews = needs.filter((r) => r.request?.kind === 'submit_review');
  const inFlight = runs.filter((r) => r.status === 'queued' || (AGENT_LIVE.includes(r.status) && !needsYou(r)));
  const preparing = prep.done < prep.total;
  const latest = runs.length ? runs.reduce((a, b) => (Date.parse(b.created_at) > Date.parse(a.created_at) ? b : a)) : undefined;
  const approveAll = async () => {
    setApproving(true);
    for (const r of reviews) await agentCall('/answer', { runId: r.id, requestId: r.request!.id, decision: 'approve' }).catch(() => undefined);
    setApproving(false); changed();
  };
  const stopAll = async () => { for (const r of [...inFlight, ...needs]) await agentCall('/stop', { runId: r.id }).catch(() => undefined); changed(); };

  return <div className="flex h-full min-h-0 w-full bg-white">
    <section aria-label="Chat with Skillsurger" className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 pl-16 pr-4 lg:pl-4">
        <Bot className="h-5 w-5 text-violet-700" aria-hidden="true" />
        <h1 className="flex-1 truncate font-semibold text-gray-900">{AGENT_NAME}</h1>
        {items.length > 0 && <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-gray-600 hover:bg-gray-100" onClick={newChat}>
          <Plus className="h-4 w-4" aria-hidden="true" />New chat</button>}
        <button type="button" onClick={() => setSettings(true)} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-gray-600 hover:bg-gray-100">
          <Settings className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Answers &amp; logins</span></button>
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto" aria-live="polite"
        onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
          {!items.length && !preparing && <div className="space-y-5 pt-[12vh] text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-7 w-7" aria-hidden="true" /></span>
            <h2 className="text-2xl font-semibold text-gray-900">What should we apply to today?</h2>
            <p className="text-gray-600">I find jobs, apply to them with your approval, and show you every step right here.</p>
            <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) =>
              <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:border-violet-300 hover:bg-violet-50">{s}</button>)}</div>
          </div>}
          {items.map((it) => it.kind === 'batch'
            ? <BatchMessage key={`b-${it.runs[0].id}`} runs={it.runs} stepsByRun={stepsByRun} onChanged={changed} onOpenBrowser={setBrowserRun} />
            : <div key={`m-${it.i}`} className={`flex gap-3 ${it.m.role === 'user' ? 'justify-end' : ''}`}>
              {it.m.role === 'assistant' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true"><Bot className="h-4 w-4" /></span>}
              <div className={`min-w-0 space-y-2 ${it.m.role === 'user' ? 'max-w-[80%]' : 'flex-1'}`}>
                {it.m.content && <p className={`whitespace-pre-wrap text-[15px] leading-relaxed ${it.m.role === 'user' ? 'rounded-2xl bg-gray-100 px-4 py-2.5 text-gray-900' : 'pt-1 text-gray-900'}`}>{it.m.content}</p>}
                {(it.m.cards || []).map((c, j) => c.type === 'jobs' ? <JobsCard key={j} card={c} onLaunch={setLaunch} />
                  : c.type === 'apply' ? <div key={j} className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm">
                    <ul className="list-disc pl-5 text-gray-800">{c.jobs.slice(0, 12).map((x) => <li key={x.id}>{x.title} at {x.company}</li>)}{c.jobs.length > 12 && <li>and {c.jobs.length - 12} more</li>}</ul>
                    <button type="button" className={primary} onClick={() => setLaunch(c.jobs)}><Sparkles className="h-4 w-4" />Start applying to {c.jobs.length}</button>
                  </div>
                  : c.type === 'google' && it.i === messages.length - 1 ? <GoogleCard key={j} />
                  : c.type === 'inbox' && it.i === messages.length - 1 && runs.length ? <button key={j} type="button" className={secondary} onClick={() => jumpTo((needs[0] || latest)?.id)}><Activity className="h-4 w-4" />Show my applications</button>
                  : null)}
              </div>
            </div>)}
          {(preparing || prep.failed.length > 0) && <div className="flex gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true">{preparing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}</span>
            <div className="min-w-0 flex-1 space-y-2 pt-1 text-[15px] text-gray-900">
              {preparing && <p role="status">Tailoring your CV and preparing each application: {prep.done} of {prep.total} ready.</p>}
              {prep.failed.length > 0 && <details className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
                <summary className="cursor-pointer font-medium text-gray-800">{prep.failed.length} job{prep.failed.length === 1 ? '' : 's'} not started</summary>
                <ul className="mt-1 list-disc pl-5 text-gray-700">{prep.failed.map((f, i) => <li key={i}>{f.title} at {f.company}: {f.reason}</li>)}</ul>
              </details>}
            </div>
          </div>}
          {busy && <p className="flex items-center gap-2 pl-11 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Working on it…</p>}
          {error && <p role="alert" className="pl-11 text-sm text-red-700">{error}</p>}
        </div>
      </div>
      <div className="shrink-0 px-4 pb-4">
        {(needs.length > 0 || inFlight.length > 0) && <div className="mx-auto mb-2 flex w-full max-w-3xl flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
          {needs.length > 0
            ? <button type="button" onClick={() => jumpTo(needs[0].id)} className="inline-flex flex-1 items-center gap-2 text-left font-medium text-amber-900 hover:underline">
              <Hand className="h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />{needs.length} application{needs.length === 1 ? ' needs' : 's need'} you. Show</button>
            : <span className="inline-flex flex-1 items-center gap-2 text-gray-700" role="status"><Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-600" aria-hidden="true" />{inFlight.length} application{inFlight.length === 1 ? '' : 's'} in progress</span>}
          {reviews.length > 1 && <button type="button" className={`${primary} min-h-9`} disabled={approving} onClick={() => void approveAll()}>
            {approving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Submit all {reviews.length} reviewed</button>}
          <button type="button" className={`${secondary} min-h-9`} onClick={() => void stopAll()}><Square className="h-4 w-4" />Stop all</button>
        </div>}
        {items.length > 0 && !text && <div className="mx-auto mb-2 w-full max-w-3xl">
          <button type="button" disabled={busy} onClick={() => void send(PROFILE_PROMPT)} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 text-sm font-medium text-violet-800 hover:bg-violet-100 disabled:opacity-50">
            <Sparkles className="h-4 w-4" aria-hidden="true" />{PROFILE_PROMPT}</button>
        </div>}
        <form className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-gray-300 bg-white p-2 shadow-sm focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100"
          onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          <textarea value={text} rows={1} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Find jobs, or paste a job link…" aria-label="Message"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] focus:outline-none" />
          <button type="submit" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40" disabled={busy || !text.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-xs text-gray-400">{reviews.length > 1 ? '"Submit all" submits every application waiting for your review. ' : ''}Nothing is submitted without your review. Applications keep running if you close this page.</p>
      </div>
    </section>
    {settings && <div className="fixed inset-0 z-50 flex justify-end bg-gray-900/40" onClick={() => setSettings(false)}>
      <aside aria-label="Answers and logins" className="flex h-full w-full max-w-md flex-col bg-gray-50 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex h-14 shrink-0 items-center border-b border-gray-200 bg-white px-4">
          <h2 className="flex-1 font-semibold text-gray-900">Answers &amp; logins</h2>
          <button type="button" onClick={() => setSettings(false)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {inbox && <GoogleConnect consent={inbox.consent} onChange={() => void load()} />}
          <SavedAnswers refreshKey={tick} />
          <SavedLogins refreshKey={String(tick)} />
        </div>
      </aside>
    </div>}
    {browserRun?.live_view_url && <BrowserModal url={browserRun.live_view_url} title={`${browserRun.job_title} · live browser`} onClose={() => setBrowserRun(null)}>
      {browserRun.request && browserRun.request.kind !== 'submit_review' && <button type="button" className={primary} onClick={() => void agentCall('/answer', { runId: browserRun.id, requestId: browserRun.request!.id, mode: 'browser' }).catch(() => undefined).then(() => { setBrowserRun(null); changed(); })}>
        <Check className="h-4 w-4" />Done, continue</button>}
    </BrowserModal>}
    {launch && launch.length > 0 && <AutopilotLauncher jobs={launch} onClose={() => setLaunch(null)} />}
  </div>;
}
