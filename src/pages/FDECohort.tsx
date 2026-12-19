// Copy is final and comes from the cohort page brief (v1, 18 December 2026). Use it word
// for word (weekly hours corrected to match the brief's own breakdown): no added claims, numbers, testimonials, salary figures, countdowns or seat counters.
import type { ReactNode } from 'react';
import SEO from '../components/SEO';
import CohortApplicationForm from '../components/leadgen/CohortApplicationForm';

// Article text lives in src/content/articles.ts.
const TEARDOWN_URL = '/blog/ai-job-application-agent-teardown';

const badges = ['24 live hours', '6 weekends, Saturday and Sunday', '30 seats', 'Starts Saturday 9 January 2027', 'Rated 4.7 on Udemy from 69 ratings'];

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
  ['62 recorded hours as pre-work.', 'Two published Udemy courses do the teaching of concepts. The live hours are not lectures.'],
  ['Live means building.', 'Twenty-five minutes of teaching, seventy-five minutes building, twenty minutes of questions. Every Saturday.'],
  ['A gate every week.', 'One checklist by Sunday night: what works, what does not, the commit link. No gate, no capstone slot.'],
  ['Numbers you keep.', 'A cost and latency report on your own eval set. That is the thing you quote in the interview or the client meeting.'],
];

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
  ['Why 15,000 when your other programme is 5,000?', 'They are different products. The 5,000 programme is a month of career coaching in group sessions. This is a technical build cohort: 24 live hours, code review, and a deployed system at the end.'],
  ['Do I need a GPU or paid API keys?', 'No GPU. A laptop that runs Docker, and an API key. Budget a few hundred rupees of API spend across the six weeks; the labs are built to stay small.'],
  ['Will this get me a job?', 'No promise, and no placement service. You leave with four systems you can show, an eval report with numbers, a demo you have already given, and a one-page ROI memo. That is the material an interview runs on.'],
  ['How much time outside the live hours?', 'Three to four hours of pre-work and two to three hours of lab each week. Nine to eleven hours in total, including the four live hours.'],
  ['What if fewer than 15 people join?', 'The cohort moves to the next date and everyone is refunded in full.'],
];

const button = 'inline-flex items-center justify-center min-h-[52px] rounded-lg bg-blue-600 px-8 py-3 text-lg font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600';
const textLink = 'inline-flex items-center min-h-[44px] font-semibold underline underline-offset-4 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4';

/** Heading on the left, copy on the right from lg up; stacked below that. */
function Section({ id, heading, tone = 'bg-white', children }: { id: string; heading: string; tone?: string; children: ReactNode }) {
  const dark = tone.includes('text-white');
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={`${tone} scroll-mt-16`}>
      <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14 sm:py-20 grid gap-6 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <h2 id={`${id}-heading`} className={`text-3xl sm:text-4xl font-bold leading-tight tracking-tight text-balance ${dark ? 'text-white' : 'text-slate-900'}`}>{heading}</h2>
        <div className={`min-w-0 space-y-5 text-lg leading-relaxed ${dark ? 'text-slate-200' : 'text-slate-700'}`}>{children}</div>
      </div>
    </section>
  );
}

export default function FDECohort() {
  return (
    <div className="bg-white text-slate-900">
      <SEO
        title="Six-week FDE cohort, live, 24 hours | Skill Surger"
        description="A six-week live GenAI cohort for engineers. 24 hours, four working systems, a scored eval set and a cost report. 30 seats, 15,000 rupees."
        keywords="FDE cohort, forward deployed engineer, live GenAI cohort, production generative AI, RAG, AI agents"
        canonicalUrl="/fde-cohort"
      />

      <section aria-labelledby="hero-heading" className="bg-slate-50 border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-28 pb-16 sm:pt-36 sm:pb-24">
          <p className="font-semibold text-blue-700">A live cohort, not another course</p>
          <h1 id="hero-heading" className="mt-4 max-w-4xl text-4xl sm:text-6xl font-extrabold leading-[1.08] tracking-tight text-balance">Six weekends to a GenAI system that survives review</h1>
          <p className="mt-6 max-w-2xl text-xl leading-relaxed text-slate-700">You already write code. In 24 live hours you build four systems, score them, and leave with the numbers a reviewer will ask for.</p>
          <ul className="mt-8 flex flex-wrap gap-2">
            {badges.map(badge => <li key={badge} className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800">{badge}</li>)}
          </ul>
          <div className="mt-10 flex flex-col items-start gap-3">
            <a href="#apply" className={`${button} w-full sm:w-auto`}>Apply for a seat</a>
            <a href="#schedule" className={`${textLink} text-blue-700 hover:text-blue-900`}>See the six weekends</a>
          </div>
        </div>
      </section>

      <Section id="why-now" heading="AI work that stays in a notebook never gets paid for.">
        <p>The work that gets paid for runs in someone else's environment. On their data. Inside their security rules. At a cost somebody will sign off.</p>
        <p>That job has a name. It is not prompt engineer. It is the engineer who goes in, finds out what the system has to do, builds it inside the constraints that already exist, and stays until it works.</p>
        <p>This cohort is six weekends of that job, on your own machine.</p>
      </Section>

      <Section id="role" heading="What a forward deployed engineer actually does" tone="bg-slate-50">
        <ol className="divide-y divide-slate-200 border-y border-slate-200">
          {cycle.map((step, index) => (
            <li key={step} className="flex gap-5 py-4">
              <span aria-hidden="true" className="w-5 flex-shrink-0 font-bold tabular-nums text-blue-700">{index + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p>That cycle is the syllabus. Week six is the week you do it out loud, on your own capstone.</p>
      </Section>

      <Section id="failure" heading="What breaks in production, from a real build" tone="bg-slate-900 text-white">
        <p>In December we shipped an agent that applies to jobs. It opens the real job page, creates the account, fills the form, uploads the CV and submits. It worked end to end once, with one human step: approving the submit.</p>
        <p>In the same week it also:</p>
        <ul className="space-y-3 border-l-2 border-red-400 pl-5">
          {failures.map(failure => <li key={failure}>{failure}</li>)}
        </ul>
        <p>Every one of those failures is a Sunday afternoon in this cohort. You will hit them on your own system, with someone reading your work.</p>
        <p><a href={TEARDOWN_URL} className={`${textLink} text-white hover:text-blue-200`}>Read the full teardown</a></p>
      </Section>

      <Section id="why-this" heading="What makes these 24 hours different">
        <dl className="space-y-7">
          {reasons.map(([title, body]) => (
            <div key={title}>
              <dt className="text-xl font-bold text-slate-900">{title}</dt>
              <dd className="mt-1">{body}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <section id="schedule" aria-labelledby="schedule-heading" className="bg-slate-50 border-y border-slate-200 scroll-mt-16">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-14 sm:py-20">
          <h2 id="schedule-heading" className="text-3xl sm:text-4xl font-bold tracking-tight">The six weekends</h2>
          <p className="mt-4 max-w-3xl text-lg leading-relaxed text-slate-700">Two hours on Saturday and two hours on Sunday, 10:00 to 12:00 IST, for six weeks. 24 live hours in total.</p>
          {/* Explicit roles keep table semantics when rows become blocks on phones. */}
          <table role="table" aria-labelledby="schedule-heading" className="mt-8 block md:table w-full text-left">
            <thead role="rowgroup" className="sr-only md:not-sr-only md:table-header-group">
              <tr role="row" className="md:border-b-2 md:border-slate-400">
                {columns.map(column => <th key={column} role="columnheader" scope="col" className="py-3 pr-6 font-semibold text-slate-900">{column}</th>)}
              </tr>
            </thead>
            <tbody role="rowgroup" className="block md:table-row-group space-y-4 md:space-y-0">
              {weekends.map(([dates, ...cells]) => (
                <tr key={dates} role="row" className="block md:table-row rounded-xl border border-slate-300 bg-white p-5 md:border-0 md:border-b md:border-slate-300 md:bg-transparent">
                  <th role="rowheader" scope="row" className="block md:table-cell md:whitespace-nowrap align-top text-lg md:text-base font-bold text-slate-900 md:py-4 md:pr-6">{dates}</th>
                  {cells.map((cell, index) => (
                    <td key={columns[index + 1]} role="cell" className={`block md:table-cell align-top pt-3 md:py-4 md:pr-6 text-slate-700 ${index === 2 ? 'font-semibold !text-slate-900' : ''}`}>
                      <span aria-hidden="true" className="block md:hidden text-sm font-semibold text-slate-600">{columns[index + 1]}</span>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-6 max-w-3xl text-lg leading-relaxed text-slate-700">Pre-work is three to four hours a week from the recorded courses. The live hours are for building and review.</p>
        </div>
      </section>

      <Section id="instructor" heading="Who teaches it">
        <p>Skill Surger. Fifteen years in IT, focused on AI. Seven years teaching. Consultant to large product and services companies on Generative AI.</p>
        <p>Two published Udemy courses: FDE, Forward Deployed Engineer, 164 lectures, 34 hours 52 minutes, rated 4.7 from 69 ratings; and Complete Generative AI Masters, 126 lectures, 27 hours 43 minutes, rated 4.9 from 60 ratings.</p>
        <p>One instructor is why this is 30 seats and not 80. Every Sunday I read two of your submissions out loud.</p>
      </Section>

      <Section id="live-hour" heading="How a live hour runs" tone="bg-slate-50">
        <p><strong className="text-slate-900">Saturday:</strong> 25 minutes of teaching with the code on screen, 75 minutes building together, 20 minutes of questions.</p>
        <p><strong className="text-slate-900">Sunday:</strong> 20 minutes reviewing last week's work, 70 minutes of lab in pairs, 30 minutes of gate checks and the next brief.</p>
        <p>Every session ends with one sentence: what has to work by next Saturday.</p>
      </Section>

      <Section id="outcomes" heading="What you leave with">
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {outcomes.map(outcome => <li key={outcome} className="py-4">{outcome}</li>)}
        </ul>
      </Section>

      <Section id="who" heading="Who is in the room" tone="bg-slate-50">
        <p>Three things are required: two or more years of professional coding, Python and Docker running on your own laptop, and one thing you have deployed that you can talk about.</p>
        <p>This is not for complete beginners, not for people who want a certificate, and not for anyone who cannot give nine to eleven hours a week.</p>
        <p>The room is the other half of what you are paying for, and the bar is how it stays useful.</p>
      </Section>

      <Section id="price" heading="15,000 rupees. One price. GST included.">
        <p><strong className="text-slate-900">Inside:</strong> 24 live hours, the labs and the private repository, replays for 90 days, the pre-work plan, the capstone review, and the cohort channel for six weeks.</p>
        <p><strong className="text-slate-900">Not inside:</strong> no certificate, no placement, no one-to-one coaching beyond office hours, no lifetime access to the recordings.</p>
        <p>The recorded FDE course is 35 hours for a few hundred rupees. It will not read your retrieval results, tell you your evaluation is wrong, or sit through your demo. That is what the 15,000 buys.</p>
      </Section>

      <Section id="guarantee" heading="Ship the capstone, or the fee comes back." tone="bg-blue-50">
        <p>Attend five of the six weekends and submit each weekly gate. If you have not shipped a capstone you can demo, you get a full refund.</p>
      </Section>

      <Section id="apply" heading="How to get in">
        <p>Two steps. Fill in the application, then take a twenty-minute call. Applications close on Friday 8 January, or at 30 seats.</p>
        <p>The cohort runs at 15 paid seats. Below that on the close date it moves to the next date and everyone is refunded in full.</p>
        <CohortApplicationForm />
      </Section>

      <Section id="questions" heading="Questions" tone="bg-slate-50">
        <dl className="space-y-8">
          {questions.map(([question, answer]) => (
            <div key={question}>
              <dt className="text-xl font-bold text-slate-900">{question}</dt>
              <dd className="mt-2">{answer}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <section aria-labelledby="close-heading" className="bg-white">
        <div className="mx-auto max-w-6xl px-5 sm:px-8 py-16 sm:py-24">
          <h2 id="close-heading" className="max-w-3xl text-4xl sm:text-5xl font-extrabold leading-tight tracking-tight text-balance">Six weekends, 24 hours, 30 seats.</h2>
          <p className="mt-5 text-xl text-slate-700">The next cohort after this one is in April.</p>
          <a href="#apply" className={`${button} mt-8 w-full sm:w-auto`}>Apply for a seat</a>
          <p className="mt-6 text-lg text-slate-700">Ship the capstone or the fee comes back. Applications close Friday 8 January.</p>
        </div>
      </section>
    </div>
  );
}
