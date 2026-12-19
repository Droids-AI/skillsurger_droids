import type { GeneratedBlogPost } from './blogs.generated';

// Articles written by hand (blogs.generated.ts is overwritten by its generator).
// Figures in the teardown come from the agent's own run logs, 6 to 17 December 2026.
export const articles: GeneratedBlogPost[] = [
  {
    slug: 'ai-job-application-agent-teardown',
    title: 'What broke when our AI agent applied to real jobs',
    excerpt: 'We built an agent that opens a job page, fills the form, uploads the CV and submits. Here is what failed in production in December, what the logs showed, and what we changed.',
    category: 'Engineering',
    readTime: '5 min read',
    date: 'December 19, 2026',
    author: 'Skillsurger Team',
    image: '',
    content: `
<p>The agent drives a real browser. It reads the page, decides one action, takes it, and reads the page again. A person approves every final submit. On a good day that is enough: on 13 December it completed an application in nine steps, and the only thing a person did was approve the submit.</p>
<p>The same day, on a different site, it took 86 steps and submitted nothing. These are the failures from that month, in the order an application meets them.</p>

<h2>1. It died at step zero</h2>
<p>On 13 December, twelve runs in a row failed before opening a page. The agent was fine. The account with the company that hosts our browsers had run out of credit, and every request for a browser was refused.</p>
<p>The outage was simple. Our handling of it was the real fault. The first version told the user that the agent had "hit a problem", which is true of everything and helps nobody. People pressed Retry, and it failed again.</p>
<p><strong>What we changed:</strong> a refused payment, a browser that will not start and an unavailable AI model are now three different messages, and each one says whether retrying will help.</p>
<p><strong>The lesson:</strong> list every paid service your system cannot run without, and decide what the user sees when each one stops.</p>

<h2>2. It stopped at step 43 on a notice period</h2>
<p>On 6 December a form asked for a notice period. The profile did not have one, so the agent asked the user and got an answer. The form would not accept it. The agent typed "30 days (1 month)", then "30 days", then started clicking the field in case it was a dropdown. At step 43 the AI model returned an error and the run ended.</p>
<p>There were two faults here. We were asking for common facts one form at a time, and nothing stopped the agent from trying the same thing again.</p>
<p><strong>What we changed:</strong> answers are saved and reused on the next form. The agent also counts its attempts on each field. After three it is told to look for a list or an error message. After five it must hand the field to the user.</p>
<p><strong>The lesson:</strong> a model will not reliably notice that it is repeating itself. Count in code.</p>

<h2>3. It filled the whole form, and Apply did nothing</h2>
<p>This was the 86-step run. The form was complete and the user had approved it. The agent clicked Apply and the page did not move. It uploaded the CV again and clicked Apply again, then again. The site never accepted the application.</p>
<p>Some application systems clear or overwrite fields after a CV upload. The form the user approved may no longer be the form on the screen, and the button does not always say so.</p>
<p><strong>What we changed:</strong> the CV goes in first. Before the review, before the submit and after it, code reads the page and lists any required field that is empty. If the list is not empty, the submit is blocked and the user's approval is cancelled, because they approved a different form.</p>
<p><strong>The lesson:</strong> "I clicked submit" is not evidence. Check the state of the page, and treat an application as sent only when the site says so.</p>

<h2>4. The second search was not the first search</h2>
<p>When a user picked a job from a list, our agent saved it by position: number one, number three. To look up the details, the code ran the search again. Job listings change, so number one in the second search can be a different job from number one in the first.</p>
<p><strong>What we changed:</strong> a job is now matched by its title and company. If it is no longer in the results, the agent says so and does not pick another one.</p>
<p><strong>The lesson:</strong> a position in a list is not an identity. Anything an agent acts on later needs a name that cannot move.</p>

<h2>5. It gave up while the security check was still loading</h2>
<p>On 17 December a site showed an "are you human" check. Our agent does not try to solve these. It hands the browser to the user, who ticks the box and presses Done. The agent looked at the page a few seconds later, saw the check still finishing, asked again, and then ended the run.</p>
<p><strong>What we changed:</strong> it now waits for the check to clear. If the check stays, it goes back to the user. Some sites will still refuse an automated browser, and then the right answer is to tell the user to apply there themselves.</p>
<p><strong>The lesson:</strong> when a person hands control back, the page may need time to catch up.</p>

<h2>What the five have in common</h2>
<p>Better prompts would not have fixed most of these. The fixes were a counter, a wait, a check of the page, a stable name for a job, and an honest error message. The model chooses the next action. Ordinary code decides whether that action is allowed, and whether it worked.</p>
<p>That is the work we teach in the <a href="/fde-cohort">six-week FDE cohort</a>: you build the system, it breaks, and you find out why from your own logs.</p>
`,
  },
];
