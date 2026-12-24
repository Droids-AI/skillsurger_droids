import { useEffect, useRef, useState, type FormEvent } from 'react';
import { trackEvent, EVENTS } from '../../lib/analytics';
import type { CohortApplicationInput } from '../../lib/cohortApplication';

type Field = keyof CohortApplicationInput;
type Errors = Partial<Record<Field, string>>;

const FIELDS: { name: Field; label: string; hint?: string; type?: string; autoComplete?: string; inputMode?: 'url' | 'email'; maxLength: number; missing: string }[] = [
  { name: 'name', label: 'Name', autoComplete: 'name', maxLength: 120, missing: 'Enter your name.' },
  { name: 'email', label: 'Email', type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 254, missing: 'Enter a valid email address.' },
  { name: 'roleAndExperience', label: 'Current role and years of professional coding', maxLength: 300, missing: 'Enter your current role and years of professional coding.' },
  { name: 'codeUrl', label: 'A link to code you wrote', hint: 'Repository or portfolio URL', inputMode: 'url', autoComplete: 'url', maxLength: 500, missing: 'Enter a link to a repository or portfolio.' },
  { name: 'productionIncident', label: 'The last thing that broke in production, and what you did about it', hint: 'Three sentences is enough', maxLength: 3000, missing: 'Tell us what broke and what you did about it.' },
];
const EMPTY: CohortApplicationInput = { name: '', email: '', roleAndExperience: '', codeUrl: '', productionIncident: '' };

function validate(values: CohortApplicationInput): Errors {
  const errors: Errors = {};
  for (const field of FIELDS) if (!values[field.name].trim()) errors[field.name] = field.missing;
  if (!errors.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  if (!errors.codeUrl && !/^(https?:\/\/)?[^\s/:@]+\.[^\s/:@]+(:\d+)?([/?#]\S*)?$/i.test(values.codeUrl.trim())) errors.codeUrl = 'Enter a link to a repository or portfolio.';
  return errors;
}

export default function CohortApplicationForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ confirmationSent: boolean } | null>(null);
  const [closed, setClosed] = useState(false);
  const started = useRef(false);
  const requestId = useRef('');
  const form = useRef<HTMLFormElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (done) doneHeading.current?.focus(); }, [done]);

  useEffect(() => {
    let active = true;
    import('../../lib/cohortApplication').then(api => api.cohortApplicationsOpen())
      .then(open => { if (active && !open) setClosed(true); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const start = () => {
    if (started.current) return;
    started.current = true;
    trackEvent(EVENTS.APPLICATION_START, { form: 'fde_cohort' });
  };

  const showErrors = (next: Errors) => {
    setErrors(next);
    const first = FIELDS.find(field => next[field.name]);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first.name}"]`)?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    const found = validate(values);
    showErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    // Kept across retries so the server stores one application, not several.
    requestId.current ||= crypto.randomUUID();
    try {
      const { submitCohortApplication } = await import('../../lib/cohortApplication');
      const result = await submitCohortApplication(values, requestId.current);
      if (result.ok) {
        trackEvent(EVENTS.APPLICATION_SUBMIT, { form: 'fde_cohort' });
        try { if (typeof window.fbq === 'function') window.fbq('track', 'Lead', { content_name: 'FDE Cohort application' }); } catch { /* Tracking cannot fail a saved application. */ }
        setDone(result);
      } else if (result.closed) {
        setClosed(true);
      } else {
        setFormError(result.message);
        showErrors(result.fields);
      }
    } catch {
      setFormError('We could not save your application. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <div className="rounded-xl border border-slate-300 bg-white p-6 sm:p-8">
        <h3 ref={doneHeading} tabIndex={-1} className="text-2xl font-bold text-slate-900 focus:outline-none">Your application is in.</h3>
        <p className="mt-3 text-lg text-slate-700">There is no payment yet. The next step is a twenty-minute call within two working days.</p>
        {done.confirmationSent && <p className="mt-3 text-slate-700 break-words">We have sent a confirmation to {values.email.trim()}.</p>}
      </div>
    );
  }

  if (closed) {
    return (
      <div role="status" className="rounded-xl border border-slate-300 bg-white p-6 sm:p-8">
        <h3 className="text-2xl font-bold text-slate-900">Applications for this cohort are closed.</h3>
        <p className="mt-3 text-lg text-slate-700">The next cohort is in April. Questions? Email <a href="mailto:support@skillsurger.com" className="font-semibold text-blue-700 underline underline-offset-4">support@skillsurger.com</a>.</p>
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} onFocus={event => { if (event.target.matches('input, textarea')) start(); }} noValidate className="grid gap-6 rounded-2xl bg-white p-5 text-base shadow-2xl sm:grid-cols-2 sm:p-8">
      {FIELDS.map(field => {
        const id = `cohort-${field.name}`;
        const error = errors[field.name];
        const props = {
          id, name: field.name, value: values[field.name], required: true, maxLength: field.maxLength,
          autoComplete: field.autoComplete ?? 'off',
          'aria-invalid': !!error,
          'aria-describedby': [field.hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
          onChange: (event: { target: { value: string } }) => {
            setValues(current => ({ ...current, [field.name]: event.target.value }));
            if (error) setErrors(current => ({ ...current, [field.name]: undefined }));
          },
          className: `block w-full min-h-[48px] rounded-lg border bg-white px-4 py-3 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 ${error ? 'border-red-600' : 'border-slate-500'}`,
        };
        return (
          <div key={field.name} className={field.name === 'name' || field.name === 'email' ? '' : 'sm:col-span-2'}>
            <label htmlFor={id} className="block font-semibold text-slate-900">{field.label}</label>
            {field.hint && <p id={`${id}-hint`} className="text-sm text-slate-600 mt-0.5">{field.hint}</p>}
            <div className="mt-2">
              {field.name === 'productionIncident'
                ? <textarea rows={5} {...props} />
                : <input type={field.type ?? 'text'} inputMode={field.inputMode} autoCapitalize={field.inputMode ? 'none' : undefined} {...props} />}
            </div>
            {error && <p id={`${id}-error`} className="mt-2 text-sm font-medium text-red-700">{error}</p>}
          </div>
        );
      })}
      <div role="alert" className="sm:col-span-2">{formError && <p className="rounded-lg bg-red-50 border border-red-200 p-3 text-red-800">{formError}</p>}</div>
      <button type="submit" disabled={busy} className="w-full min-h-[56px] sm:col-span-2 rounded-xl bg-blue-600 px-6 py-3 text-lg font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 disabled:opacity-60">
        {busy ? 'Sending' : 'Apply for a seat'}
      </button>
    </form>
  );
}
