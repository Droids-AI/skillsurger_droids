import { useEffect, useRef, useState } from 'react';
import { Bot, Briefcase, Check, ExternalLink, Loader2, Send, Sparkles, User } from 'lucide-react';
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

  return <div className="grid gap-4 lg:h-[calc(100vh-11rem)] lg:grid-cols-[minmax(0,1fr)_26rem]">
    <section aria-label="Chat with Skillsurger" className="flex min-h-[70vh] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white lg:min-h-0">
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
        {!messages.length && <div className="mx-auto max-w-lg space-y-4 py-8 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-violet-100 text-violet-700"><Bot className="h-7 w-7" aria-hidden="true" /></span>
          <h2 className="text-xl font-semibold text-gray-900">Hi, I'm your Skillsurger agent</h2>
          <p className="text-gray-600">Tell me what you're looking for. I find jobs, apply to them in the background with your approval, and keep you posted here.</p>
          <div className="flex flex-wrap justify-center gap-2">{SUGGESTIONS.map((s) =>
            <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-sm text-violet-800 hover:bg-violet-100">{s}</button>)}</div>
        </div>}
        {messages.map((m, i) => <div key={i} className={`flex gap-3 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${m.role === 'user' ? 'bg-gray-200 text-gray-700' : 'bg-violet-100 text-violet-700'}`} aria-hidden="true">
            {m.role === 'user' ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}</span>
          <div className={`min-w-0 max-w-[85%] space-y-2 ${m.role === 'user' ? 'text-right' : ''}`}>
            {m.content && <p className={`inline-block whitespace-pre-wrap rounded-2xl px-4 py-2 text-left text-sm ${m.role === 'user' ? 'bg-violet-600 text-white' : 'bg-gray-100 text-gray-900'}`}>{m.content}</p>}
            {(m.cards || []).map((c, j) => c.type === 'jobs' ? <JobsCard key={j} card={c} onLaunch={setLaunch} />
              : c.type === 'apply' ? <div key={j} className="space-y-2 rounded-xl border border-violet-200 bg-violet-50 p-3 text-sm">
                <ul className="list-disc pl-5 text-gray-800">{c.jobs.slice(0, 12).map((x) => <li key={x.id}>{x.title} at {x.company}</li>)}{c.jobs.length > 12 && <li>and {c.jobs.length - 12} more</li>}</ul>
                <button type="button" className={primary} onClick={() => setLaunch(c.jobs)}><Sparkles className="h-4 w-4" />Start applying to {c.jobs.length}</button>
              </div>
              : c.type === 'google' && i === messages.length - 1 ? <GoogleCard key={j} />
              : null)}
          </div>
        </div>)}
        {busy && <p className="flex items-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" />Working on it…</p>}
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div ref={end} />
      </div>
      <form className="flex gap-2 border-t border-gray-200 p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Ask me to find jobs, apply, or check progress…" aria-label="Message"
          className="min-h-11 flex-1 rounded-lg border border-gray-300 px-3 text-sm focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200" />
        <button type="submit" className={primary} disabled={busy || !text.trim()} aria-label="Send"><Send className="h-4 w-4" /></button>
      </form>
      {messages.length > 0 && <button type="button" className="self-start px-3 pb-2 text-xs text-gray-500 hover:text-gray-800" onClick={() => setMessages([])}><Check className="mr-1 inline h-3 w-3" />Clear chat</button>}
    </section>
    <AutopilotChat embedded />
    {launch && launch.length > 0 && <AutopilotLauncher jobs={launch} onClose={() => setLaunch(null)} />}
  </div>;
}
