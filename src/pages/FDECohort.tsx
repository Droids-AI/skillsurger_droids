// Copy is final and comes from the cohort page brief (v1, 18 December 2026). Use it word
// for word (weekly hours corrected to match the brief's own breakdown): no added claims, numbers, testimonials, salary figures, countdowns or seat counters.
import type { ReactNode } from 'react';
import { Check, ChevronDown, ClipboardCheck, Gauge, Hammer, PlayCircle, X } from 'lucide-react';
import SEO from '../components/SEO';
import CohortApplicationForm from '../components/leadgen/CohortApplicationForm';

// Article text lives in src/content/articles.ts.
const TEARDOWN_URL = '/blog/ai-job-application-agent-teardown';

const [hours, weekendsBadge, seats, starts, rating] = ['24 live hours', '6 weekends, Saturday and Sunday', '30 seats', 'Starts Saturday 9 January 2027', 'Rated 4.7 on Udemy from 69 ratings'];

const cycle = [
  'Understand how the business really runs, not how the brief says it runs.',
  'Define the problem worth solving, and the one that is not worth it.',
  'Decide what the model does, what data it gets, and how success will be measured.',
  'Build inside the real constraints: data you can touch, security you cannot change, infrastructure you did not choose.',
  'Deploy where users depend on it, then watch what happens.',
  'Own the outcome after launch, including the part that breaks.',
];

const failures = [
  'died at step zero because the browser service behind it had lapsed',
  'stopped at step 43 on a notice-period field the profile could not answer',
  'filled an entire form on a board whose Apply button never submits',
  'applied to the wrong role, because the search re-ran and took the top result',
];

const reasons = [
  [PlayCircle, '62 recorded hours as pre-work.', 'Two published Udemy courses do the teaching of concepts. The live hours are not lectures.'],
  [Hammer, 'Live means building.', 'Twenty-five minutes of teaching, seventy-five minutes building, twenty minutes of questions. Every Saturday.'],
  [ClipboardCheck, 'A gate every week.', 'One checklist by Sunday night: what works, what does not, the commit link. No gate, no capstone slot.'],
  [Gauge, 'Numbers you keep.', 'A cost and latency report on your own eval set. That is the thing you quote in the interview or the client meeting.'],
] as const;

const columns = ['Weekend', 'Engineering', 'FDE practice', 'You build'];
const weekends = [
  ['9 and 10 Jan', 'Production Python, typed APIs, tests', 'Reading a requirement, scoping what is in and out', 'A typed, tested, containerised API'],
  ['16 and 17 Jan', 'Containers, deploy, model choice and cost', 'Deciding what to measure and what to promise', 'A deployed service and a cost sheet'],
  ['23 and 24 Jan', 'Prompting, structured output, retrieval, citations', 'Explaining retrieval quality to a non-engineer', 'A RAG service with a scored eval set'],
  ['30 and 31 Jan', 'Agents, tools, memory, human approval points', 'Setting approval points with a customer', 'An agent with guardrails and a red-team report'],
  ['6 and 7 Feb', 'Security, evaluation, observability, cost', 'Writing the review a security team will accept', 'A hardened service, before and after numbers'],
  ['13 and 14 Feb', 'The FDE delivery lifecycle', 'Discovery, user testing, ROI, executive handoff', 'A capstone demo and a one-page ROI memo'],
];

const outcomes = [
  'A deployed, containerised API with tests and CI, from week 2.',
  'A RAG service with citations and a scored eval set, from week 3.',
  'An agent with three tools, a step budget and a red-team report, from week 4.',
  'A cost and latency report with before and after numbers, from week 5.',
  'A capstone you have demoed to the cohort, from week 6.',
  'A repository with a README written like a case study, from week 6.',
];

const questions = [
  ['I have never built an agent. Will I keep up?', 'You need Python and Docker, not agent experience. Week four is the first agent you build, and week one starts from a typed API you can already write.'],
  ['What if I miss a weekend?', 'Every session is recorded and the replay stays up for 90 days. Miss one weekend and you can catch up. Miss more and the capstone gets hard.'],
  ['Is this the same as your Udemy course?', 'No. The recorded courses are the pre-work, three to four hours a week. The live hours are where you build, get reviewed and demo.'],
  ['Why 25,000 when your other programme is 5,000?', 'They are different products. The 5,000 programme is a month of career coaching in group sessions. This is a technical build cohort: 24 live hours, code review, and a deployed system at the end.'],
  ['Do I need a GPU or paid API keys?', 'No GPU. A laptop that runs Docker, and an API key. Budget a few hundred rupees of API spend across the six weeks; the labs are built to stay small.'],
  ['Will this get me a job?', 'No promise, and no placement service. You leave with four systems you can show, an eval report with numbers, a demo you have already given, and a one-page ROI memo. That is the material an interview runs on.'],
  ['How much time outside the live hours?', 'Three to four hours of pre-work and two to three hours of lab each week. Nine to eleven hours in total, including the four live hours.'],
  ['What if fewer than 15 people join?', 'The cohort moves to the next date and everyone is refunded in full.'],
];

// Minutes of each 120-minute session, matching the copy beside the bars.
const sessions = [
  { day: 'Saturday:', parts: [25, 75, 20], body: '25 minutes of teaching with the code on screen, 75 minutes building together, 20 minutes of questions.' },
  { day: 'Sunday:', parts: [20, 70, 30], body: "20 minutes reviewing last week's work, 70 minutes of lab in pairs, 30 minutes of gate checks and the next brief." },
];

const courses = [
  ['FDE, Forward Deployed Engineer', '164 lectures, 34 hours 52 minutes, rated 4.7 from 69 ratings'],
  ['Complete Generative AI Masters', '126 lectures, 27 hours 43 minutes, rated 4.9 from 60 ratings'],
];

const button = 'inline-flex items-center justify-center min-h-[56px] rounded-xl bg-teal-300 px-9 py-3 text-lg font-bold text-slate-950 shadow-[0_0_40px_-8px_rgba(94,234,212,0.6)] transition-colors hover:bg-teal-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300';
const textLink = 'inline-flex items-center min-h-[44px] font-semibold text-white underline decoration-teal-300 underline-offset-8 hover:text-teal-200 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-300';
const wrap = 'mx-auto max-w-6xl px-5 sm:px-8';
const h2 = 'cohort-display text-[2rem] sm:text-5xl font-bold leading-[1.1] tracking-tight text-balance';
const darkCard = 'rounded-2xl border border-white/10 bg-white/[0.05]';
const lightCard = 'rounded-2xl border border-slate-200 bg-white shadow-sm';

function Section({ id, dark, className = '', children }: { id: string; dark?: boolean; className?: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`scroll-mt-16 ${dark ? 'bg-[#060918] text-slate-300' : 'bg-[#f3f6fb] text-slate-700'} ${className}`}>
      <div className={`${wrap} py-16 sm:py-24 text-lg leading-relaxed`}>{children}</div>
    </section>
  );
}

export default function FDECohort() {
  return (
    <div className="bg-[#060918] text-slate-900">
      <SEO
        title="Six-week FDE Cohort, live, 24 hours | Skill Surger"
        description="A six-week live GenAI cohort for engineers. 24 hours, four working systems, a scored eval set and a cost report. 30 seats, 25,000 rupees."
        keywords="FDE Cohort, forward deployed engineer, live GenAI cohort, production generative AI, RAG, AI agents"
        canonicalUrl="/fde-cohort"
      />

      <section aria-labelledby="hero-heading" className="cohort-glow text-white">
        <div className={`${wrap} grid items-center gap-12 pt-28 pb-16 sm:pt-36 sm:pb-24 lg:grid-cols-[7fr_5fr] lg:gap-14`}>
          <div className="min-w-0">
            <p className="inline-block rounded-full border border-teal-300/50 bg-slate-950/60 px-4 py-1.5 text-sm sm:text-base font-semibold text-teal-200">A live cohort, not another course</p>
            <h1 id="hero-heading" className="cohort-display mt-6 text-[2.5rem] sm:text-6xl xl:text-[4.25rem] font-extrabold leading-[1.04] tracking-tight text-balance">Six weekends to a GenAI system that survives review</h1>
            <p className="mt-5 max-w-xl text-xl sm:text-2xl font-semibold leading-snug text-teal-200">Taught by former forward deployed engineers from Google and NVIDIA.</p>
            <p className="mt-3 max-w-xl text-lg font-medium leading-snug text-white">Google and NVIDIA hire forward deployed engineers. Spend six weekends learning to work like one.</p>
            <p className="mt-2 text-sm text-slate-300">Skill Surger is not affiliated with Google or NVIDIA.</p>
            <p className="mt-6 max-w-xl text-lg sm:text-xl leading-relaxed text-slate-200">You already write code. In 24 live hours you build four systems, score them, and leave with the numbers a reviewer will ask for.</p>
            <ul className="mt-8 flex flex-wrap gap-2 sm:gap-2.5">
              {[starts, hours, seats, weekendsBadge, rating].map((badge, index) => (
                <li key={badge} className={`rounded-full border px-4 py-2 text-sm font-semibold ${index === 0 ? 'border-teal-300/60 bg-teal-300/15 text-teal-100' : 'border-white/20 bg-white/10 text-white'}`}>{badge}</li>
              ))}
            </ul>
            <div className="mt-10 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-8">
              <a href="#apply" className={`${button} w-full sm:w-auto`}>Apply for a seat</a>
              <a href="#schedule" className={textLink}>See the six weekends</a>
            </div>
          </div>

          {/* Picture of the programme drawn from the schedule below, so it is hidden from screen readers. */}
          <div aria-hidden="true" className="relative hidden lg:block rounded-3xl border border-white/15 bg-slate-950/60 p-7 shadow-2xl">
            <div className="absolute bottom-14 left-[2.7rem] top-14 w-px bg-gradient-to-b from-blue-500 to-teal-300" />
            <ul className="relative space-y-5">
              {weekends.map(([dates, , , build], index) => (
                <li key={dates} className="cohort-step flex items-start gap-5" style={{ animationDelay: `${index * 110}ms` }}>
                  <span className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${index === 5 ? 'bg-teal-300 text-slate-950' : 'bg-blue-600 text-white'}`}><Check className="h-4 w-4" strokeWidth={3} /></span>
                  <span className="min-w-0">
                    <span className="block text-sm text-slate-400">{dates}</span>
                    <span className="block font-semibold leading-snug text-white">{build}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <Section id="why-now" dark className="border-t border-white/10">
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
          <h2 id="why-now-heading" className={`${h2} text-white`}>AI work that stays in a notebook never gets paid for.</h2>
          <div className="space-y-5">
            <p className="text-xl font-medium leading-relaxed text-white">The work that gets paid for runs in someone else's environment. On their data. Inside their security rules. At a cost somebody will sign off.</p>
            <p>That job has a name. It is not prompt engineer. It is the engineer who goes in, finds out what the system has to do, builds it inside the constraints that already exist, and stays until it works.</p>
            <p>This cohort is six weekends of that job, on your own machine.</p>
          </div>
        </div>
      </Section>

      <Section id="role">
        <h2 id="role-heading" className={`${h2} mx-auto max-w-3xl text-center text-slate-900`}>What a forward deployed engineer actually does</h2>
        <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {cycle.map((step, index) => (
            <li key={step} className={`${lightCard} flex gap-5 p-6`}>
              <span aria-hidden="true" className="cohort-display cohort-number w-9 flex-shrink-0 text-6xl font-extrabold leading-[0.85]">{index + 1}</span>
              <span className="text-base leading-relaxed text-slate-800">{step}</span>
            </li>
          ))}
        </ol>
        <p className="mx-auto mt-10 max-w-2xl text-center text-xl font-medium text-slate-900">That cycle is the syllabus. Week six is the week you do it out loud, on your own capstone.</p>
      </Section>

      <Section id="failure" dark>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="failure-heading" className={`${h2} text-white`}>What breaks in production, from a real build</h2>
            <p className="mt-6">In December we shipped an agent that applies to jobs. It opens the real job page, creates the account, fills the form, uploads the CV and submits. It worked end to end once, with one human step: approving the submit.</p>
          </div>
          <div>
            <p className="font-semibold text-white">In the same week it also:</p>
            <ul className="mt-4 space-y-3">
              {failures.map(failure => (
                <li key={failure} className="flex gap-4 rounded-2xl border border-red-400/25 bg-red-500/10 p-5 text-base leading-relaxed text-slate-100">
                  <X aria-hidden="true" className="mt-0.5 h-5 w-5 flex-shrink-0 text-red-400" strokeWidth={3} />{failure}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-12 border-t border-white/10 pt-8 lg:flex lg:items-center lg:justify-between lg:gap-12">
          <p className="max-w-3xl">Every one of those failures is a Sunday afternoon in this cohort. You will hit them on your own system, with someone reading your work.</p>
          <p className="mt-4 flex-shrink-0 lg:mt-0"><a href={TEARDOWN_URL} className={textLink}>Read the full teardown</a></p>
        </div>
      </Section>

      <Section id="why-this">
        <h2 id="why-this-heading" className={`${h2} mx-auto max-w-3xl text-center text-slate-900`}>What makes these 24 hours different</h2>
        <dl className="mt-12 grid gap-4 sm:grid-cols-2 lg:gap-5">
          {reasons.map(([Icon, title, body]) => (
            <div key={title} className={`${lightCard} p-6 sm:p-8`}>
              <dt className="cohort-display text-2xl font-bold text-slate-900"><Icon aria-hidden="true" className="mb-5 h-9 w-9 text-blue-600" strokeWidth={1.75} />{title}</dt>
              <dd className="mt-2 text-base sm:text-lg leading-relaxed">{body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="schedule" dark>
        <h2 id="schedule-heading" className={`${h2} text-white`}>The six weekends</h2>
        <p className="mt-5 max-w-3xl">Two hours on Saturday and two hours on Sunday, 10:00 to 12:00 IST, for six weeks. 24 live hours in total.</p>
        {/* Explicit roles keep table semantics when rows become blocks on phones. */}
        <div className="mt-10 md:overflow-hidden md:rounded-2xl md:border md:border-white/10 md:bg-white/[0.05]">
          <table role="table" aria-labelledby="schedule-heading" className="block md:table w-full text-left text-base">
            <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
              <tr role="row" className="md:bg-white/[0.06]">
                {columns.map((column, index) => <th key={column} role="columnheader" scope="col" className={`px-5 py-4 font-semibold ${index === 3 ? 'text-teal-200' : 'text-white'}`}>{column}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup" className="block md:table-row-group space-y-4 md:space-y-0">
              {weekends.map(([dates, ...cells]) => (
                <tr key={dates} role="row" className={`block md:table-row ${darkCard} p-5 md:rounded-none md:border-0 md:border-t md:bg-transparent`}>
                  <th role="rowheader" scope="row" className="cohort-display block md:table-cell md:whitespace-nowrap align-top text-xl font-bold text-white md:px-5 md:py-5">{dates}</th>
                  {cells.map((cell, index) => (
                    <td key={columns[index + 1]} role="cell" className={`block md:table-cell align-top pt-3 md:px-5 md:py-5 ${index === 2 ? 'font-semibold text-teal-200 md:bg-teal-300/[0.06]' : ''}`}>
                      <span aria-hidden="true" className="block md:hidden text-sm font-medium text-slate-400">{columns[index + 1]}</span>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-8 max-w-3xl">Pre-work is three to four hours a week from the recorded courses. The live hours are for building and review.</p>
      </Section>

      <Section id="instructor">
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <h2 id="instructor-heading" className={`${h2} text-slate-900`}>Who teaches it</h2>
            <p className="mt-6">Skill Surger. Fifteen years in IT, focused on AI. Seven years teaching. Consultant to large product and services companies on Generative AI.</p>
            <p className="mt-5 text-xl font-medium leading-relaxed text-slate-900">A small teaching team is why this is 30 seats and not 80. Every Sunday we read two of your submissions out loud.</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Two published Udemy courses:</p>
            <ul className="mt-4 space-y-4">
              {courses.map(([title, facts]) => (
                <li key={title} className={`${lightCard} p-6`}>
                  <span className="cohort-display block text-xl font-bold text-slate-900">{title}</span>
                  <span className="mt-1 block text-base">{facts}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section id="live-hour" className="border-t border-slate-200">
        <h2 id="live-hour-heading" className={`${h2} text-slate-900`}>How a live hour runs</h2>
        <div className="mt-10 grid gap-4 lg:grid-cols-2 lg:gap-5">
          {sessions.map(({ day, parts, body }) => (
            <div key={day} className={`${lightCard} p-6 sm:p-8`}>
              <div aria-hidden="true" className="mb-6 flex h-14 gap-1 overflow-hidden rounded-xl">
                {parts.map((minutes, index) => (
                  <span key={minutes} style={{ flexGrow: minutes, flexBasis: 0 }} className={`flex items-center justify-center font-bold tabular-nums ${['bg-slate-800 text-white', 'bg-blue-600 text-white', 'bg-teal-300 text-slate-950'][index]}`}>{minutes}</span>
                ))}
              </div>
              <p><strong className="text-slate-900">{day}</strong> {body}</p>
            </div>
          ))}
        </div>
        <p className="mt-8 text-xl font-medium text-slate-900">Every session ends with one sentence: what has to work by next Saturday.</p>
      </Section>

      <Section id="outcomes" dark>
        <h2 id="outcomes-heading" className={`${h2} text-center text-white`}>What you leave with</h2>
        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {outcomes.map(outcome => (
            <li key={outcome} className={`${darkCard} p-6 text-base sm:text-lg leading-relaxed text-slate-100`}>
              <Check aria-hidden="true" className="mb-4 h-7 w-7 text-teal-300" strokeWidth={3} />{outcome}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="who">
        <div className="grid gap-8 lg:grid-cols-2 lg:gap-16">
          <h2 id="who-heading" className={`${h2} text-slate-900`}>Who is in the room</h2>
          <div className="space-y-5">
            <p className="text-xl font-medium leading-relaxed text-slate-900">Three things are required: two or more years of professional coding, Python and Docker running on your own laptop, and one thing you have deployed that you can talk about.</p>
            <p>This is not for complete beginners, not for people who want a certificate, and not for anyone who cannot give nine to eleven hours a week.</p>
            <p>The room is the other half of what you are paying for, and the bar is how it stays useful.</p>
          </div>
        </div>
      </Section>

      <Section id="price" dark>
        <h2 id="price-heading" className="cohort-display font-extrabold tracking-tight text-white">
          <span className="block text-5xl sm:text-7xl leading-none text-teal-300">25,000 rupees.</span>{' '}
          <span className="mt-4 block text-2xl sm:text-4xl leading-tight">One price. GST included.</span>
        </h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2 lg:gap-5">
          <p className="rounded-2xl border border-teal-300/40 bg-teal-300/10 p-6 sm:p-8 text-slate-100"><strong className="cohort-display mb-2 block text-2xl text-white">Inside:</strong> 24 live hours, the labs and the private repository, replays for 90 days, the pre-work plan, the capstone review, and the cohort channel for six weeks.</p>
          <p className={`${darkCard} p-6 sm:p-8`}><strong className="cohort-display mb-2 block text-2xl text-white">Not inside:</strong> no certificate, no placement, no one-to-one coaching beyond office hours, no lifetime access to the recordings.</p>
        </div>
        <p className="mt-8 max-w-3xl">The recorded FDE course is 35 hours for a few hundred rupees. It will not read your retrieval results, tell you your evaluation is wrong, or sit through your demo. That is what the 15,000 buys.</p>
      </Section>

      <section id="guarantee" aria-labelledby="guarantee-heading" className="scroll-mt-16 bg-blue-700 text-white">
        <div className={`${wrap} grid gap-6 py-14 sm:py-20 lg:grid-cols-2 lg:items-center lg:gap-16`}>
          <h2 id="guarantee-heading" className={h2}>Ship the capstone, or the fee comes back.</h2>
          <p className="text-xl leading-relaxed">Attend five of the six weekends and submit each weekly gate. If you have not shipped a capstone you can demo, you get a full refund.</p>
        </div>
      </section>

      <section id="apply" aria-labelledby="apply-heading" className="cohort-glow scroll-mt-16 text-lg leading-relaxed text-slate-200">
        <div className={`${wrap} grid gap-10 py-16 sm:py-24 lg:grid-cols-[5fr_7fr] lg:gap-16`}>
          <div className="space-y-5">
            <h2 id="apply-heading" className={`${h2} text-white`}>How to get in</h2>
            <p>Two steps. Fill in the application, then take a twenty-minute call. Applications close on Friday 8 January, or at 30 seats.</p>
            <p>The cohort runs at 15 paid seats. Below that on the close date it moves to the next date and everyone is refunded in full.</p>
          </div>
          <div className="min-w-0"><CohortApplicationForm /></div>
        </div>
      </section>

      <Section id="questions">
        <h2 id="questions-heading" className={`${h2} text-center text-slate-900`}>Questions</h2>
        <div className="mx-auto mt-10 max-w-3xl space-y-3">
          {questions.map(([question, answer], index) => (
            <details key={question} open={index === 0} className={`${lightCard} group`}>
              <summary className="flex min-h-[64px] cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:px-6 font-semibold text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-details-marker]:hidden">
                {question}<ChevronDown aria-hidden="true" className="h-5 w-5 flex-shrink-0 text-blue-600 transition-transform group-open:rotate-180" />
              </summary>
              <p className="px-5 pb-6 sm:px-6 text-base sm:text-lg leading-relaxed">{answer}</p>
            </details>
          ))}
        </div>
      </Section>

      <section aria-labelledby="close-heading" className="cohort-glow text-center text-white">
        <div className={`${wrap} py-20 sm:py-28`}>
          <h2 id="close-heading" className="cohort-display mx-auto max-w-4xl text-4xl sm:text-6xl font-extrabold leading-[1.06] tracking-tight text-balance">Six weekends, <span className="whitespace-nowrap">24 hours,</span> 30 seats.</h2>
          <p className="mt-5 text-xl text-slate-200">The next cohort after this one is in April.</p>
          <a href="#apply" className={`${button} mt-9 w-full sm:w-auto`}>Apply for a seat</a>
          <p className="mt-7 text-lg text-slate-200">Ship the capstone or the fee comes back. Applications close Friday 8 January.</p>
        </div>
      </section>
    </div>
  );
}
