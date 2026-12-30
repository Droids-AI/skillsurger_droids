import { useEffect, useRef, useState, type FormEvent } from 'react';
import { trackEvent, EVENTS } from '../../lib/analytics';
import {
  BROCHURE_URL, COUNTRY_CODES, PROGRAMMING_EXPERIENCE, WORK_EXPERIENCE, type BrochureLeadInput,
} from '../../lib/cohortBrochure';

type Field = keyof BrochureLeadInput;
type Errors = Partial<Record<Field, string>>;

const EMPTY: BrochureLeadInput = { name: '', email: '', countryCode: '+91', mobile: '', workExperience: '', programmingExperience: '' };
const ORDER: Field[] = ['name', 'email', 'mobile', 'workExperience', 'programmingExperience'];
const FILE_NAME = 'Skillsurger-FDE-Cohort-Brochure.pdf';

function validate(values: BrochureLeadInput): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = 'Enter your name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';
  const mobile = values.mobile.replace(/[\s()-]/g, '');
  if (values.countryCode === '+91' ? !/^[6-9]\d{9}$/.test(mobile) : !/^\d{6,14}$/.test(mobile)) errors.mobile = 'Enter a valid mobile number.';
  if (!values.workExperience) errors.workExperience = 'Choose your work experience.';
  if (!values.programmingExperience) errors.programmingExperience = 'Choose your programming experience.';
  return errors;
}

function download() {
  const link = document.createElement('a');
  link.href = BROCHURE_URL;
  link.download = FILE_NAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

const control = (error?: string) =>
  `block min-h-[52px] rounded-lg border bg-white px-4 text-base text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 ${error ? 'border-red-600' : 'border-slate-300'}`;

export default function CohortBrochureForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const started = useRef(false);
  const requestId = useRef('');
  const form = useRef<HTMLFormElement>(null);
  const doneHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => { if (done) doneHeading.current?.focus(); }, [done]);

  const start = () => {
    if (started.current) return;
    started.current = true;
    trackEvent(EVENTS.LEAD_FORM_STARTED, { form: 'fde_cohort_brochure' });
  };

  const set = (name: Field, value: string) => {
    setValues(current => ({ ...current, [name]: value }));
    if (errors[name]) setErrors(current => ({ ...current, [name]: undefined }));
  };

  const showErrors = (next: Errors) => {
    setErrors(next);
    const first = ORDER.find(name => next[name]);
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setFormError('');
    const found = validate(values);
    showErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    // Kept across retries so the server stores one request, not several.
    requestId.current ||= crypto.randomUUID();
    try {
      const { submitBrochureLead } = await import('../../lib/cohortApplication');
      const result = await submitBrochureLead(values, requestId.current);
      if (result.ok) {
        trackEvent(EVENTS.LEAD_FORM_SUBMITTED, { form: 'fde_cohort_brochure' });
        try { if (typeof window.fbq === 'function') window.fbq('track', 'Lead', { content_name: 'FDE Cohort brochure' }); } catch { /* Tracking cannot fail a saved lead. */ }
        download();
        setDone(true);
      } else {
        setFormError(result.message);
        showErrors(result.fields);
      }
    } catch {
      setFormError('We could not send the brochure. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const describedBy = (name: Field) => (errors[name] ? `brochure-${name}-error` : undefined);
  const errorText = (name: Field) => errors[name] && <p id={`brochure-${name}-error`} className="mt-1.5 text-sm font-medium text-red-700">{errors[name]}</p>;

  if (done) {
    return (
      <div className="rounded-2xl bg-white p-6 text-center shadow-2xl sm:p-8">
        <h2 ref={doneHeading} tabIndex={-1} className="cohort-display text-2xl font-extrabold text-slate-900 focus:outline-none">Your brochure is downloading.</h2>
        <p className="mt-3 text-base text-slate-700">If it did not start, use the button below.</p>
        <a href={BROCHURE_URL} download={FILE_NAME} className="mt-6 flex min-h-[52px] w-full items-center justify-center rounded-xl bg-blue-600 px-6 text-lg font-semibold text-white hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600">Download brochure</a>
        <a href="#apply" className="mt-4 inline-block font-semibold text-blue-700 underline underline-offset-4">Ready? Apply for a seat</a>
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} onFocus={start} noValidate aria-labelledby="brochure-heading" className="rounded-2xl bg-white p-6 text-base shadow-2xl sm:p-8">
      <h2 id="brochure-heading" className="cohort-display text-center text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[1.7rem]">Learn more about the cohort</h2>
      <p className="mt-2 text-center text-slate-600">Get details on syllabus, projects, tools, and more</p>

      <div className="mt-6 space-y-4">
        <div>
          <label htmlFor="brochure-name" className="sr-only">Name</label>
          <input id="brochure-name" name="name" type="text" autoComplete="name" maxLength={120} placeholder="Name" value={values.name}
            onChange={event => set('name', event.target.value)} aria-invalid={!!errors.name} aria-describedby={describedBy('name')} className={`${control(errors.name)} w-full`} />
          {errorText('name')}
        </div>
        <div>
          <label htmlFor="brochure-email" className="sr-only">Email</label>
          <input id="brochure-email" name="email" type="email" inputMode="email" autoCapitalize="none" autoComplete="email" maxLength={254} placeholder="Email" value={values.email}
            onChange={event => set('email', event.target.value)} aria-invalid={!!errors.email} aria-describedby={describedBy('email')} className={`${control(errors.email)} w-full`} />
          {errorText('email')}
        </div>
        <div>
          <div className="flex gap-2">
            <label htmlFor="brochure-countryCode" className="sr-only">Country code</label>
            <select id="brochure-countryCode" name="countryCode" autoComplete="tel-country-code" value={values.countryCode}
              onChange={event => set('countryCode', event.target.value)} className={`${control()} w-[5.75rem] flex-shrink-0 px-3`}>
              {COUNTRY_CODES.map(code => <option key={code} value={code}>{code}</option>)}
            </select>
            <div className="min-w-0 flex-1">
              <label htmlFor="brochure-mobile" className="sr-only">Mobile number</label>
              <input id="brochure-mobile" name="mobile" type="tel" inputMode="tel" autoComplete="tel-national" maxLength={20} placeholder="Mobile Number" value={values.mobile}
                onChange={event => set('mobile', event.target.value)} aria-invalid={!!errors.mobile} aria-describedby={describedBy('mobile')} className={`${control(errors.mobile)} w-full`} />
            </div>
          </div>
          {errorText('mobile')}
        </div>
        <div>
          <label htmlFor="brochure-workExperience" className="sr-only">Work experience in years</label>
          <select id="brochure-workExperience" name="workExperience" value={values.workExperience}
            onChange={event => set('workExperience', event.target.value)} aria-invalid={!!errors.workExperience} aria-describedby={describedBy('workExperience')}
            className={`${control(errors.workExperience)} w-full`}>
            <option value="" disabled>Work Experience in Years</option>
            {WORK_EXPERIENCE.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          {errorText('workExperience')}
        </div>
        <div>
          <label htmlFor="brochure-programmingExperience" className="sr-only">Programming experience</label>
          <select id="brochure-programmingExperience" name="programmingExperience" value={values.programmingExperience}
            onChange={event => set('programmingExperience', event.target.value)} aria-invalid={!!errors.programmingExperience} aria-describedby={describedBy('programmingExperience')}
            className={`${control(errors.programmingExperience)} w-full`}>
            <option value="" disabled>Select your programming experience</option>
            {PROGRAMMING_EXPERIENCE.map(option => <option key={option} value={option}>{option}</option>)}
          </select>
          {errorText('programmingExperience')}
        </div>
      </div>

      <p className="mt-5 text-center text-sm leading-relaxed text-slate-600">
        By submitting this form, you consent to our <a href="/terms" className="text-blue-700 underline underline-offset-2">Terms of Use</a> &amp; <a href="/privacy" className="text-blue-700 underline underline-offset-2">Privacy Policy</a> and to be contacted by us via Email/Call/WhatsApp/SMS.
      </p>
      <div role="alert">{formError && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-800">{formError}</p>}</div>
      <button type="submit" disabled={busy} className="mt-5 w-full min-h-[56px] rounded-xl bg-blue-600 px-6 text-lg font-bold text-white shadow-lg shadow-blue-600/30 hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 disabled:opacity-60">
        {busy ? 'Sending' : 'Download Brochure'}
      </button>
    </form>
  );
}
