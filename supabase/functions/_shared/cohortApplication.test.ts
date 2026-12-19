import { APPLICATIONS_CLOSE, applicationsOpen, applicantEmail, inboxEmail, normalizeCodeUrl, parseApplication } from './cohortApplication.ts';

const assert = (ok: unknown, message: string) => { if (!ok) throw new Error(message); };
const valid = { name: ' Asha\nRao ', email: 'ASHA@Example.com', roleAndExperience: 'Backend, 5 years', codeUrl: 'github.com/asha/api', productionIncident: 'Queue stalled.\nAdded a timeout.' };

Deno.test('a complete application is normalized', () => {
  const { application, errors } = parseApplication(valid);
  assert(Object.keys(errors).length === 0, JSON.stringify(errors));
  assert(application.name === 'Asha Rao' && application.email === 'asha@example.com', 'name/email');
  assert(application.codeUrl === 'https://github.com/asha/api', application.codeUrl);
  assert(application.productionIncident.includes('\n'), 'line breaks kept');
});

Deno.test('all five fields are required', () => {
  assert(Object.keys(parseApplication({}).errors).length === 5, 'five errors');
});

Deno.test('unsafe or malformed code links are rejected', () => {
  for (const bad of ['javascript:alert(1)', 'ftp://x.com/a', 'not a link', 'github', 'https://user:pw@x.com', '']) {
    assert(normalizeCodeUrl(bad) === '', bad);
  }
});

Deno.test('emails escape markup and keep the subject on one line', () => {
  const { application } = parseApplication({ ...valid, name: '<b>A</b>\r\nBcc: x', productionIncident: '<script>x</script>' });
  const mail = inboxEmail(application, 'id');
  assert(!/[\r\n]/.test(mail.subject), 'subject');
  assert(!mail.html.includes('<script>') && !applicantEmail(application).html.includes('<b>'), 'escaped');
});

Deno.test('applications close at the end of 8 January India time, or early when the cohort is full', () => {
  assert(new Date(APPLICATIONS_CLOSE).toISOString() === '2027-01-08T18:30:00.000Z', 'close time');
  assert(applicationsOpen(APPLICATIONS_CLOSE - 1) && !applicationsOpen(APPLICATIONS_CLOSE), 'date');
  assert(!applicationsOpen(APPLICATIONS_CLOSE - 1, true), 'full');
});
