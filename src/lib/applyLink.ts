// Picks the best link to apply through when a job lists several: the company's own application
// system first, LinkedIn and aggregators last (logged-out LinkedIn pages block Apply behind sign-in).
// Shared by the website and the edge functions.

const ATS = /(greenhouse\.io|lever\.co|myworkdayjobs\.com|workday\.com|ashbyhq\.com|smartrecruiters\.com|bamboohr\.com|icims\.com|taleo\.net|successfactors\.|jobvite\.com|workable\.com|recruitee\.com|darwinbox\.|zohorecruit\.|keka\.com|freshteam\.com|teamtailor\.com|personio\.|oraclecloud\.com|eightfold\.ai|phenompeople\.com|avature\.net)/i;
const BOARDS = /(naukri\.com|instahyre\.com|indeed\.|foundit\.|monster\.|glassdoor\.|wellfound\.com|angel\.co|cutshort\.io|hirist\.|iimjobs\.com|shine\.com|timesjobs\.com|apna\.co|ziprecruiter\.com|simplyhired\.|dice\.com|bebee\.com|jooble\.|talent\.com|jobrapido\.)/i;
// Resellers and repost sites that rarely lead to a real application: they hide the form behind sign-up, a paid plan
// or a bot check. Ranked below the company's own page and the main boards.
const REPOST = /(^|\.)(jobleads\.com|startup\.jobs|jobaaj\.com|kitjob\.in|getmereferred\.com|simplyhired\.)/i;
const LINKEDIN = /(^|\.)linkedin\.com$/i;
const GOOGLE = /(^|\.)google\.[a-z.]+$/i;

export interface ApplyOption { title?: string; link?: string }

function rank(o: ApplyOption): number {
  let host = '';
  try { const u = new URL(String(o.link)); if (u.protocol !== 'https:') return 99; host = u.hostname.toLowerCase(); } catch { return 99; }
  if (ATS.test(host)) return 0;
  if (REPOST.test(host)) return 3.5;
  if (LINKEDIN.test(host)) return 4;
  if (GOOGLE.test(host)) return 5;
  if (BOARDS.test(host)) return 2;
  if (/(^|\.)(careers?|jobs?)(\.|$)/i.test(host) || /careers?/i.test(String(o.title || ''))) return 1;
  return 3; // other sites: usually the company's own page or a smaller board
}

/** The best https apply link, or null. */
export function bestApplyLink(options: ApplyOption[] | null | undefined, fallback?: string | null): string | null {
  const list = (Array.isArray(options) ? options : []).filter((o) => o && typeof o.link === 'string' && o.link.length <= 2000);
  const best = [...list].sort((a, b) => rank(a) - rank(b))[0];
  if (best && rank(best) < 99) return best.link!;
  try { return fallback && new URL(fallback).protocol === 'https:' && fallback.length <= 2000 ? fallback : null; } catch { return null; }
}
