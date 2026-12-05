import { useEffect, useRef, useState } from 'react';
import { Activity, Bot, Briefcase, ExternalLink, Hand, Loader2, PanelRightClose, PanelRightOpen, Plus, Send, Sparkles, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { agentCall } from './AgentApply';
import AutopilotChat, { AutopilotLauncher, GoogleConnect } from './Autopilot';
import type { FlowJob } from './AgentApplyFlow';

// Skillsurger Agent: one chat to find jobs, save them, start applications and follow them.
// Applications run in the background (Autopilot, shown on the right), which asks here when it needs the user.
// The chat history stays on this device.

interface JobCard { job_id: string; title: string; company: string; location: string; apply_url: string | null; posted: string | null; snippet: string }
type Card = { type: 'jobs'; query: string; location: string; jobs: JobCard[] } | { type: 'apply'; jobs: FlowJob[] } | { type: 'google' } | { type: 'inbox' } | { type: 'refresh' };
interface Msg { role: 'user' | 'assistant'; content: string; cards?: Card[]; context?: string }

const SUGGESTIONS = ['Find data engineer jobs in Bengaluru', 'Apply to all my saved jobs', 'What are you applying to right now?', 'My notice period is 30 days', 'Connect my Google account'];
const btn = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50';
const primary = `${btn} bg-violet-600 text-white hover:bg-violet-700`;
const secondary = `${btn} border border-gray-300 bg-white text-gray-700 hover:bg-gray-50`;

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
          <p className="text-gray-600">{j.company}{j.location ? ` · ${j.location}` : ''}{j.posted ? ` · ${new Date(j.posted).toLocaleDateString()}` : ''}</p>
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

export default function AgentChat() {
  const [uid, setUid] = useState('');
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [launch, setLaunch] = useState<FlowJob[] | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const key = uid ? `ss-agent-chat-${uid}` : '';

  useEffect(() => { void supabase.auth.getUser().then(({ data }) => setUid(data.user?.id || '')); }, []);
  useEffect(() => { if (!key) return; try { setMessages(JSON.parse(localStorage.getItem(key) || '[]')); } catch { setMessages([]); } }, [key]);
  useEffect(() => { if (key) localStorage.setItem(key, JSON.stringify(messages.slice(-60))); end.current?.scrollIntoView({ block: 'end' }); }, [messages, key]);

  const send = async (content: string) => {
    const t = content.trim();
    if (!t || busy) return;
    const next: Msg[] = [...messages, { role: 'user', content: t }];
    setMessages(next); setText(''); setBusy(true); setError('');
    try {
      const history = next.slice(-12).map((m) => ({ role: m.role, content: (m.content.slice(0, 1200) + (m.context ? '\n' + m.context : '')).slice(0, 2400) }));
      const d = await agentCall('/chat', { messages: history }) as { reply: string; cards: Card[]; context?: string };
      setMessages((cur) => [...cur, { role: 'assistant', content: d.reply, cards: d.cards, context: d.context || undefined }]);
      if (d.cards.some((c) => ['inbox', 'refresh'].includes(c.type))) { window.dispatchEvent(new Event('autopilot-refresh')); window.dispatchEvent(new Event('saved-jobs-changed')); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); }
    finally { setBusy(false); }
  };

  const [panel, setPanel] = useState<'activity' | 'applications' | null>(() => (typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'activity' : null));

  return <div className="flex h-full min-h-0 w-full bg-white">
    <section aria-label="Chat with Skillsurger" className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-100 pl-16 pr-4 lg:pl-4">
        <Bot className="h-5 w-5 text-violet-700" aria-hidden="true" />
        <h1 className="flex-1 truncate font-semibold text-gray-900">Skillsurger AI Agent</h1>
        {messages.length > 0 && <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-gray-600 hover:bg-gray-100" onClick={() => setMessages([])}>
          <Plus className="h-4 w-4" aria-hidden="true" />New chat</button>}
        <button type="button" aria-pressed={!!panel} onClick={() => setPanel(panel ? null : 'activity')}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-gray-600 hover:bg-gray-100">
          {panel ? <PanelRightClose className="h-4 w-4" aria-hidden="true" /> : <PanelRightOpen className="h-4 w-4" aria-hidden="true" />}<span className="hidden sm:inline">Activity</span></button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-6">
          {!messages.length && <div className="space-y-5 pt-[12vh] text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-7 w-7" aria-hidden="true" /></span>
            <h2 className="text-2xl font-semibold text-gray-900">What should we apply to today?</h2>
            <p className="text-gray-600">I find jobs, apply to them in the background with your approval, and keep you posted here.</p>
            <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) =>
              <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:border-violet-300 hover:bg-violet-50">{s}</button>)}</div>
          </div>}
          {messages.map((m, i) => <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : ''}`}>
            {m.role === 'assistant' && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-100 text-violet-700" aria-hidden="true"><Bot className="h-4 w-4" /></span>}
            <div className={`min-w-0 space-y-2 ${m.role === 'user' ? 'max-w-[80%]' : 'flex-1'}`}>
              {m.content && <p className={`whitespace-pre-wrap text-[15px] leading-relaxed ${m.role === 'user' ? 'rounded-2xl bg-gray-100 px-4 py-2.5 text-gray-900' : 'pt-1 text-gray-900'}`}>{m.content}</p>}
              {(m.cards || []).map((c, j) => c.type === 'jobs' ? <JobsCard key={j} card={c} onLaunch={setLaunch} />
                : c.type === 'apply' ? <div key={j} className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm">
                  <ul className="list-disc pl-5 text-gray-800">{c.jobs.slice(0, 12).map((x) => <li key={x.id}>{x.title} at {x.company}</li>)}{c.jobs.length > 12 && <li>and {c.jobs.length - 12} more</li>}</ul>
                  <button type="button" className={primary} onClick={() => setLaunch(c.jobs)}><Sparkles className="h-4 w-4" />Start applying to {c.jobs.length}</button>
                </div>
                : c.type === 'google' && i === messages.length - 1 ? <GoogleCard key={j} />
                : c.type === 'inbox' && i === messages.length - 1 ? <button key={j} type="button" className={secondary} onClick={() => setPanel('applications')}><Activity className="h-4 w-4" />Open applications</button>
                : null)}
            </div>
          </div>)}
          {busy && <p className="flex items-center gap-2 pl-11 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Working on it…</p>}
          {error && <p role="alert" className="pl-11 text-sm text-red-700">{error}</p>}
          <div ref={end} />
        </div>
      </div>
      <div className="shrink-0 px-4 pb-4">
        <form className="mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border border-gray-300 bg-white p-2 shadow-sm focus-within:border-violet-400 focus-within:ring-2 focus-within:ring-violet-100"
          onSubmit={(e) => { e.preventDefault(); void send(text); }}>
          <textarea value={text} rows={1} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask me to find jobs, apply, or check progress…" aria-label="Message"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void send(text); } }}
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] focus:outline-none" />
          <button type="submit" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-600 text-white hover:bg-violet-700 disabled:opacity-40" disabled={busy || !text.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
        </form>
        <p className="mx-auto mt-1.5 max-w-3xl text-center text-xs text-gray-400">Nothing is submitted without your review. Applications keep running if you close this page.</p>
      </div>
    </section>
    {panel && <aside aria-label="Agent activity" className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-gray-200 bg-gray-50 pt-16 shadow-xl lg:static lg:z-auto lg:w-[26rem] lg:max-w-none lg:pt-0 lg:shadow-none">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-gray-200 bg-white px-2" role="tablist">
        {(['activity', 'applications'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={panel === t} onClick={() => setPanel(t)}
          className={`min-h-9 rounded-lg px-3 text-sm font-medium ${panel === t ? 'bg-violet-50 text-violet-800' : 'text-gray-600 hover:bg-gray-100'}`}>{t === 'activity' ? 'Activity' : 'Applications'}</button>)}
        <button type="button" onClick={() => setPanel(null)} className="ml-auto rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close panel"><X className="h-4 w-4" /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {panel === 'activity' ? <ActivityLog onOpenApplications={() => setPanel('applications')} /> : <div className="flex h-full min-h-0 flex-col"><AutopilotChat embedded /></div>}
      </div>
    </aside>}
    {launch && launch.length > 0 && <AutopilotLauncher jobs={launch} onClose={() => setLaunch(null)} />}
  </div>;
}

interface ActivityStep { id: number; run_id: string; kind: string; summary: string; created_at: string; site: string; job_title: string; company: string; run_status: string }
const KIND_DOT: Record<string, string> = { error: 'bg-red-500', ask: 'bg-amber-500', submit: 'bg-green-600', done: 'bg-green-600', info: 'bg-violet-500' };
/** Every step Skillsurger took, newest first, grouped by day; refreshes while anything is running. */
function ActivityLog({ onOpenApplications }: { onOpenApplications: () => void }) {
  const [steps, setSteps] = useState<ActivityStep[] | null>(null);
  const [filter, setFilter] = useState('');
  useEffect(() => {
    let alive = true;
    const load = () => void agentCall('/activity', { limit: 150 }).then((d) => { if (alive) setSteps(d.steps || []); }).catch(() => { if (alive) setSteps((s) => s || []); });
    load();
    const t = setInterval(load, 4000);
    window.addEventListener('autopilot-refresh', load);
    return () => { alive = false; clearInterval(t); window.removeEventListener('autopilot-refresh', load); };
  }, []);
  if (!steps) return <p className="flex items-center gap-2 p-4 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Loading activity…</p>;
  const live = new Set(steps.filter((s) => ['starting', 'working', 'waiting_user', 'ready_to_submit'].includes(s.run_status)).map((s) => s.run_id));
  const jobs = [...new Map(steps.map((s) => [s.run_id, `${s.job_title}${s.company ? ` · ${s.company}` : ''}`])).entries()];
  const shown = filter ? steps.filter((s) => s.run_id === filter) : steps;
  const needs = steps.some((s) => ['waiting_user', 'ready_to_submit'].includes(s.run_status));
  return <div className="flex h-full min-h-0 flex-col">
    {(needs || jobs.length > 1) && <div className="space-y-2 border-b border-gray-200 bg-white p-3">
      {needs && <button type="button" onClick={onOpenApplications} className="flex w-full items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-left text-sm font-medium text-amber-900 hover:bg-amber-100"><Hand className="h-4 w-4" />Skillsurger needs you. Open applications</button>}
      {jobs.length > 1 && <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Show activity for" className="min-h-9 w-full rounded-lg border border-gray-300 bg-white px-2 text-sm">
        <option value="">All applications ({jobs.length})</option>{jobs.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>}
    </div>}
    {!shown.length ? <p className="p-4 text-sm text-gray-600">No activity yet. When Skillsurger applies for you, every step it takes shows up here.</p>
      : <ol className="min-h-0 flex-1 space-y-0 overflow-y-auto p-3">
        {shown.map((s, i) => {
          const day = new Date(s.created_at).toDateString();
          const newDay = i === 0 || new Date(shown[i - 1].created_at).toDateString() !== day;
          return <li key={s.id}>
            {newDay && <p className="sticky top-0 bg-gray-50 py-1 text-xs font-semibold uppercase tracking-wide text-gray-500">{day === new Date().toDateString() ? 'Today' : new Date(s.created_at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</p>}
            <div className="flex gap-3 py-1.5">
              <span className="relative mt-1.5 flex h-2.5 w-2.5 shrink-0">
                {live.has(s.run_id) && i === shown.findIndex((x) => x.run_id === s.run_id) && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-violet-400 opacity-60" />}
                <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${KIND_DOT[s.kind] || 'bg-gray-400'}`} /></span>
              <div className="min-w-0 flex-1 text-sm">
                <p className="break-words text-gray-900">{s.summary}</p>
                <p className="truncate text-xs text-gray-500">{new Date(s.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{!filter && s.job_title ? ` · ${s.job_title}` : ''}{s.site ? ` · ${s.site}` : ''}</p>
              </div>
            </div>
          </li>;
        })}
      </ol>}
  </div>;
}
