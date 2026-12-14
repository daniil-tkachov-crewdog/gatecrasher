// Tiny markdown for admin-edited text: "## " / "### " headings, "- " lists, blank-line paragraphs, **bold**, [text](href).
// Builds React elements (never raw HTML), so admin text cannot inject markup.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Internal paths use the router, "#x" / "/#x" are plain anchors, anything else opens in a new tab. */
export function SmartLink({ href, className, onClick, children }: { href: string; className?: string | undefined; onClick?: () => void; children: ReactNode }) {
  if (href.startsWith('#') || href.startsWith('/#')) return <a href={href} className={className} onClick={onClick}>{children}</a>;
  if (href.startsWith('/')) return <Link to={href} className={className} onClick={onClick}>{children}</Link>;
  return <a href={href} className={className} onClick={onClick} target="_blank" rel="noopener noreferrer">{children}</a>;
}

/** Inline: **bold** and [text](href). `mark` renders bold as a highlight instead. */
export function inline(text: string, opts: { mark?: string; linkClass?: string } = {}): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(opts.mark ? <span key={k++} className={opts.mark}>{m[1]}</span> : <strong key={k++}>{m[1]}</strong>);
    else out.push(<SmartLink key={k++} href={m[3]!} className={opts.linkClass}>{m[2]}</SmartLink>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const blocks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  blocks.forEach((b, i) => {
    const lines = b.split('\n').filter((l) => l.trim());
    if (!lines.length) return;
    if (lines.every((l) => /^\s*[-*] /.test(l))) {
      out.push(<ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*] /, ''))}</li>)}</ul>);
      return;
    }
    const first = lines[0]!;
    const h = /^(#{2,3}) (.*)$/.exec(first);
    if (h) {
      out.push(h[1] === '##' ? <h2 key={i}>{inline(h[2]!)}</h2> : <h3 key={i}>{inline(h[2]!)}</h3>);
      const rest = lines.slice(1).join('\n');
      if (rest) out.push(<Markdown key={`${i}r`} text={rest} />);
      return;
    }
    out.push(<p key={i}>{inline(lines.join(' '))}</p>);
  });
  return <>{out}</>;
}
