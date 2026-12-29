import { STEPS, type Space, type StepId } from '../../engine/types.ts';
import { OWNER, years } from '../lib/owner.ts';
import { download, fileName } from '../lib/download.ts';
import { Dialog, Icon, Mark } from './ui.tsx';

export const PAGES = [['faq', 'Questions and answers'], ['accuracy', 'Accuracy and limits'], ['privacy', 'Privacy'], ['terms', 'Terms'], ['notices', 'Open-source notices']] as const;
export function Theme({ dark, flip }: { dark: boolean; flip(): void }) { return <button type="button" className="round glow" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={flip}><Icon name={dark ? 'moon' : 'sun'} /></button>; }
export const Logo = ({ onClick }: { onClick(): void }) => <button type="button" className="logo" onClick={onClick} aria-label="COMPASS, home"><Mark />COMPASS</button>;
export const finished = (s: Space): Record<StepId, boolean> => ({ request: !!s.brief, data: !!s.brief && s.notes.some((n) => n.step === 'query'), query: s.items.length > 0 && s.items.every((i) => i.result), visualize: !!s.report, report: !!s.report && s.practice.length > 0, present: s.practice.length > 2 });
/** The six steps as a route with stops. */
export function Route({ space: s, step, go }: { space: Space; step: StepId; go(x: StepId): void }) {
  const ok = finished(s), at = STEPS.findIndex((x) => x.id === step);
  return <nav className="route" aria-label="Steps"><ol>{STEPS.map((x, n) => <li key={x.id} data-ok={ok[x.id]} data-past={n <= at}><button type="button" aria-current={x.id === step ? 'step' : undefined} disabled={n > 0 && !s.brief} title={x.short} onClick={() => go(x.id)}><span className="stop">{ok[x.id] && x.id !== step ? <Icon name="check" size={13} /> : <Icon name={x.id} size={16} />}</span>{x.name}</button></li>)}</ol></nav>;
}
/** Everything that happened, in order. The companion uses the same list. */
export function Story({ space: s, onClose }: { space: Space; onClose(): void }) {
  const text = [`The story of ${s.name}`, '', ...STEPS.flatMap((x) => { const n = s.notes.filter((y) => y.step === x.id); return n.length ? [x.name, ...n.map((y) => `- ${y.text}`), ''] : []; })].join('\n');
  return <Dialog title="The story so far" onClose={onClose}><p className="soft">What was asked, decided, solved and found. It helps you explain your work later.</p>{!s.notes.length && <p>Nothing yet. Read a request to begin.</p>}{STEPS.map((x) => { const n = s.notes.filter((y) => y.step === x.id); return n.length ? <section key={x.id} className="story"><h3><Icon name={x.id} />{x.name}</h3><ul>{n.map((y, i) => <li key={i} data-kind={y.kind}>{y.text}</li>)}</ul></section> : null; })}{s.notes.length > 0 && <button type="button" className="btn" onClick={() => download(fileName(s.name, 'story', 'txt'), text, 'text/plain')}><Icon name="down" size={16} />Save as text</button>}</Dialog>;
}
export function Footer({ onPage, onHome, big }: { onPage(p: string): void; onHome(): void; big?: boolean }) {
  return <footer className={`foot${big ? ' big' : ''}`}>{big && <div className="foot-top"><div><Logo onClick={onHome} /><p>From the first request to the meeting, with someone beside you.</p></div><div><h2>COMPASS</h2><ul>{PAGES.map(([id, name]) => <li key={id}><button type="button" onClick={() => onPage(id)}>{name}</button></li>)}</ul></div><div><h2>Contact</h2><ul><li><a href={`mailto:${OWNER.email}?subject=COMPASS`}>{OWNER.email}</a></li><li><a href={OWNER.linkedin} target="_blank" rel="noreferrer">LinkedIn</a></li><li><a href={OWNER.github} target="_blank" rel="noreferrer">GitHub</a></li><li><a href={OWNER.website} target="_blank" rel="noreferrer">Portfolio</a></li></ul></div></div>}
    <div className="foot-end"><p>© {years()} {OWNER.name}. All rights reserved.</p><p>Designed by {OWNER.name}</p>{!big && <ul>{PAGES.map(([id, name]) => <li key={id}><button type="button" onClick={() => onPage(id)}>{name}</button></li>)}</ul>}</div></footer>;
}
