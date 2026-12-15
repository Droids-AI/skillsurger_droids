import { Fragment, type ReactNode } from 'react';

/** Renders the small Markdown subset chat models use (headings, bold, italic, code, lists, rules, links) as React
 * elements. No HTML is ever injected, so model output cannot run script. */
function inline(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${i++}`;
    if (t.startsWith('**') || t.startsWith('__')) out.push(<strong key={k}>{inline(t.slice(2, -2), k)}</strong>);
    else if (t.startsWith('`')) out.push(<code key={k} className="rounded bg-gray-100 px-1 text-[0.9em]">{t.slice(1, -1)}</code>);
    else if (t.startsWith('[')) {
      const [, label, href] = t.match(/^\[([^\]]+)\]\(([^)]+)\)$/) || [];
      out.push(<a key={k} href={href} target="_blank" rel="noopener noreferrer" className="text-blue-600 underline">{label}</a>);
    } else out.push(<em key={k}>{inline(t.slice(1, -1), k)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export default function Markdown({ text, className = '' }: { text: string; className?: string }) {
  const lines = (text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const k = `b${i}`;
    if (!line.trim()) { i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { blocks.push(<hr key={k} className="my-3 border-gray-200" />); i++; continue; }
    const h = line.match(/^\s*(#{1,6})\s+(.*)$/);
    if (h) {
      const size = h[1].length <= 2 ? 'text-base' : 'text-sm';
      blocks.push(<p key={k} className={`${size} mt-3 mb-1 font-semibold first:mt-0`}>{inline(h[2].replace(/\s*#+\s*$/, ''), k)}</p>);
      i++;
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i]) && (/^\s*\d+[.)]\s+/.test(lines[i]) === ordered || /^\s{2,}/.test(lines[i]))) {
        const indent = (lines[i].match(/^\s*/)?.[0].length || 0) >= 2;
        items.push(<li key={`l${i}`} className={indent ? 'ml-4' : ''}>{inline(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''), `l${i}`)}</li>);
        i++;
      }
      blocks.push(ordered
        ? <ol key={k} className="my-1 list-decimal space-y-0.5 pl-5">{items}</ol>
        : <ul key={k} className="my-1 list-disc space-y-0.5 pl-5">{items}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|([-*+]|\d+[.)])\s+|(-{3,}|\*{3,}|_{3,})\s*$)/.test(lines[i])) para.push(lines[i++]);
    blocks.push(<p key={k} className="my-1">{para.map((p, j) => <Fragment key={j}>{j > 0 && <br />}{inline(p, `${k}-${j}`)}</Fragment>)}</p>);
  }
  return <div className={`leading-relaxed ${className}`}>{blocks}</div>;
}
