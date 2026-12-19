import { assert, assertEquals } from 'jsr:@std/assert@1';
import { cleanFields, guardSubmit, isFinalSubmit, isLinkedIn, matchJobs, pageInfo, redact, safeUrl, TOOLS, trimHistory, type Msg } from './core.ts';

Deno.test('final submit wording is recognised; form navigation is not', () => {
  for (const s of ['Submit application', 'Submit', 'button "Submit Application"', 'Send application', 'Complete application', 'Finish and submit application'])
    assert(isFinalSubmit(s), s);
  for (const s of ['Easy Apply', 'Apply now', 'Apply on company website', 'Next', 'Continue', 'Review your application', 'Upload resume', 'Sign in'])
    assert(!isFinalSubmit(s), s);
});

Deno.test('submit is blocked until approved, then allowed exactly once', () => {
  assertEquals(guardSubmit('Submit application', false, false).allow, false);
  assertEquals(guardSubmit('Submit application', true, false), { allow: true, marksSubmit: true });
  assertEquals(guardSubmit('Submit application', true, true).allow, false);
  assertEquals(guardSubmit('Next', false, false), { allow: true, marksSubmit: false });
  // Enter inside an application field could submit the form
  assertEquals(guardSubmit('Application question: years of experience', false, false, true).allow, false);
});

Deno.test('only public https URLs; LinkedIn detection', () => {
  assert(safeUrl('https://www.linkedin.com/jobs/view/123'));
  assert(safeUrl('https://boards.greenhouse.io/acme/jobs/1'));
  for (const bad of ['http://acme.com', 'https://user:pw@acme.com', 'https://localhost/x', 'https://127.0.0.1/', 'https://x.supabase.co/functions', 'javascript:alert(1)', 'https://acme.com:8443/'])
    assertEquals(safeUrl(bad), null, bad);
  assert(isLinkedIn('https://in.linkedin.com/jobs/view/1'));
  assert(!isLinkedIn('https://notlinkedin.com/'));
});

Deno.test('secrets are redacted from tool output', () => {
  const out = redact(`await page.getByRole('textbox', { name: 'Password' }).fill('p@ss\\'w"rd');\n"p@ss'w\\"rd"`, [`p@ss'w"rd`]);
  assert(!out.includes('p@ss'), out);
});

Deno.test('old snapshots are trimmed, recent kept', () => {
  const big = 'x'.repeat(5000);
  const msgs: Msg[] = [{ role: 'system', content: 's' }, ...Array.from({ length: 6 }, (_, i) => ({ role: 'tool' as const, tool_call_id: String(i), content: big }))];
  const t = trimHistory(msgs, 2);
  assertEquals(t.filter((m) => m.content === big).length, 2);
  assert(String(t[1].content).includes('older page snapshot removed'));
});

Deno.test('page info and ask fields are parsed defensively', () => {
  assertEquals(pageInfo('- Page URL: https://a.com/x\n- Page Title: Apply | Acme\n'), { url: 'https://a.com/x', title: 'Apply | Acme' });
  const f = cleanFields([{ name: 'pass word', label: 'Password', type: 'password' }, { name: 'pass word', label: 'dup', type: 'text' }, { name: 'x', label: 'X', type: 'weird' }]);
  assertEquals(f.map((x) => [x.name, x.type]), [['pass_word', 'password'], ['x', 'text']]);
});

Deno.test('every tool requires a user-facing note', () => {
  for (const t of TOOLS) assert(t.function.parameters.required.includes('note'), t.function.name);
});

import { confirmed } from './core.ts';
import { resumeScore } from '../cdp.ts';
Deno.test('submitted needs a real confirmation from the site', () => {
  assert(confirmed('Thank you for applying! Application received.'));
  assert(confirmed('Confirmation #A12345'));
  for (const t of ['', 'No explicit confirmation message displayed.', 'none', 'N/A', 'Confirmation not shown'])
    assert(!confirmed(t), t);
});
Deno.test('resume field is preferred over cover letter / photo fields', () => {
  assert(resumeScore(['type', 'file', 'name', 'resume', 'accept', '.pdf,.doc']) > resumeScore(['type', 'file', 'name', 'cover_letter']));
  assert(resumeScore(['type', 'file', 'id', 'photo', 'accept', 'image/*']) < 0);
});

import { maskUsername, siteOf } from './core.ts';
Deno.test('saved logins are keyed by site and usernames are masked', () => {
  assertEquals(siteOf('https://www.LinkedIn.com/login?x=1'), 'linkedin.com');
  assertEquals(siteOf('https://acme.wd5.myworkdayjobs.com/en-US/careers/login'), 'acme.wd5.myworkdayjobs.com');
  assertEquals(siteOf('http://acme.com/'), null);
  assertEquals(siteOf('nonsense'), null);
  assertEquals(maskUsername('alex@example.com'), 'al**@example.com');
  assertEquals(maskUsername('jo'), 'j*');
});

import { askKind, authRejected, isSecretField } from './core.ts';
Deno.test('password and code fields only take secrets', () => {
  for (const e of ['Password', 'Confirm Password textbox', 'OTP code', 'Enter the 6-digit verification code', 'One-time passcode', 'Code'])
    assert(isSecretField(e), e);
  for (const e of ['Username', 'Email', 'Zip code', 'Postal code', 'Country code', 'Full name', 'Referral code'])
    assert(!isSecretField(e), e);
});
Deno.test('password/code questions become secure requests; rejected logins are recognised', () => {
  assertEquals(askKind('question', 'Please provide the password you would like to use', [], 'https://x.com/register'), 'new_account');
  assertEquals(askKind('question', 'What password should I use?', [], 'https://x.com/login'), 'login');
  assertEquals(askKind('question', 'Enter the verification code sent to your email', [], null), 'otp');
  assertEquals(askKind('question', 'Years of experience?', [], null), 'question');
  assert(authRejected('The OTP code was rejected as incorrect.'));
  assert(authRejected("Login page returned 'Your username is invalid!'"));
  assert(!authRejected('Application submitted successfully.'));
});

Deno.test('an empty page title does not pick up the next line', () => {
  assertEquals(pageInfo('- Page URL: https://www.linkedin.com/jobs/view/1\n- Page Title: \n- Anchor session ID: abc\n'), { url: 'https://www.linkedin.com/jobs/view/1', title: null });
});

import { isIdentityProvider, wantsExtraAccess } from './core.ts';
Deno.test('identity provider pages are recognised; extra-access consent is caught', () => {
  assert(isIdentityProvider('https://accounts.google.com/v3/signin/identifier?x=1'));
  assert(isIdentityProvider('https://login.microsoftonline.com/common/oauth2'));
  assert(isIdentityProvider('https://www.facebook.com/login.php'));
  assert(!isIdentityProvider('https://www.facebook.com/careers/jobs/1'));
  assert(!isIdentityProvider('https://accounts.google.com.evil.com/'));
  assert(!isIdentityProvider('https://boards.greenhouse.io/acme/jobs/1'));
  assert(!wantsExtraAccess('Sign in to Acme Careers. Google will share your name, email address and profile picture with Acme. You can manage Sign in with Google in your Google Account.'));
  assert(wantsExtraAccess('Acme wants to access your Google Account: See, edit, create and delete all of your Google Drive files'));
  assert(wantsExtraAccess('Read, compose and send emails from your Gmail account'));
  assert(wantsExtraAccess('See and download your contacts'));
});

Deno.test('SuccessFactors: a bare "Apply" on the form is the final submit; opening the form is not', () => {
  const sf = 'https://career4.successfactors.com/careers?company=netappinc&career_ns=job_application';
  for (const s of ['Apply', 'Apply button', 'button "Apply" at the bottom of the form']) assert(isFinalSubmit(s, sf), s);
  for (const s of ['Apply now', 'Apply for this job', 'Apply now button on the job page', 'Expand My Documents']) assert(!isFinalSubmit(s, sf), s);
  assert(!isFinalSubmit('Apply', 'https://careers.netapp.com/job/1'));
  assertEquals(guardSubmit('Apply', false, false, false, sf).allow, false);
  assertEquals(guardSubmit('Apply', true, false, false, sf), { allow: true, marksSubmit: true });
  assertEquals(guardSubmit('Apply', true, true, false, sf).allow, false);
});

import { isHumanCheck, jobPageText } from './core.ts';
Deno.test('a full-page human check is recognised; a form that contains a CAPTCHA is not', () => {
  assert(isHumanCheck('- Page URL: https://www.jobleads.com/x\n- Page Title: Just a moment...\n- heading "www.jobleads.com"'));
  assert(isHumanCheck('- Page URL: https://startup.jobs/x\n- Page Title: \n- text: Performing security verification'));
  assert(!isHumanCheck('- Page URL: https://job-boards.greenhouse.io/x\n- Page Title: Apply\n- textbox "Email"\n- iframe "reCAPTCHA"'));
  assert(!isHumanCheck('- Page URL: https://a.com/j\n- Page Title: Security Engineer\n- text: Verify your email'));
  assert(!isHumanCheck(''));
});

Deno.test('job page text keeps the posting and drops code and navigation', () => {
  const t = jobPageText('<html><head><title>Data &amp; AI Lead - Acme</title><script type="application/ld+json">{"@type":"JobPosting","title":"Lead"}</script></head><body><nav>Products</nav><script>var x=1</script><h1>Data &amp; AI Lead</h1><p>Pune</p></body></html>');
  assert(t.includes('Data & AI Lead - Acme') && t.includes('"JobPosting"') && t.includes('Pune'), t);
  assert(!t.includes('var x') && !t.includes('Products'), t);
});

import { bestApplyLink } from '../../../../src/lib/applyLink.ts';
Deno.test('repost sites rank below the company page; careers hosts still rank high', () => {
  const pick = (...links: string[]) => bestApplyLink(links.map((link) => ({ link })));
  assertEquals(pick('https://www.jobleads.com/in/job/1', 'https://www.salesforce.com/company/x'), 'https://www.salesforce.com/company/x');
  assertEquals(pick('https://startup.jobs/1', 'https://in.indeed.com/viewjob?jk=1'), 'https://in.indeed.com/viewjob?jk=1');
  assertEquals(pick('https://acme.com/x', 'https://careers.acme.com/1'), 'https://careers.acme.com/1');
  assertEquals(pick('https://www.jobleads.com/in/job/1'), 'https://www.jobleads.com/in/job/1');
});

Deno.test('jobs are saved by name, never by position', () => {
  const long = 'Senior Principal Machine Learning Platform Engineer, Search and Ranking';
  const rows = [{ title: 'Data Engineer', company_name: 'New Co' }, { title: 'AI Engineer', company_name: 'Acme' }, { title: long, company_name: 'Beta' }];
  // Acme was first in the original search; a new job has since taken that place.
  assertEquals(matchJobs(rows, [{ title: 'ai  engineer', company: 'ACME' }]), { found: [rows[1]], missing: [] });
  assertEquals(matchJobs(rows, [{ title: long.slice(0, 50), company: 'Beta' }]).found, [rows[2]]);
  assertEquals(matchJobs(rows, [{ title: 'AI Engineer', company: 'Gone Ltd' }]), { found: [], missing: ['AI Engineer at Gone Ltd'] });
  const twins = [{ title: long, company_name: 'Beta' }, { title: long + ' II', company_name: 'Beta' }];
  assertEquals(matchJobs(twins, [{ title: long.slice(0, 50), company: 'Beta' }]).found, []);
  assertEquals(matchJobs(rows, [{}, null]).found, []);
  assertEquals(matchJobs(rows, undefined), { found: [], missing: [] });
});
