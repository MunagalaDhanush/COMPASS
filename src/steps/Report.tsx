import { useEffect, useRef, useState } from 'react';
import { shapes, unknownNumbers } from '../../engine/findings.ts';
import { done, draft, toHtml } from '../../engine/report.ts';
import type { Report } from '../../engine/types.ts';
import { Chart } from '../components/Chart.tsx';
import { Grow, Icon, Sure } from '../components/ui.tsx';
import { download, fileName } from '../lib/download.ts';
import { slides } from '../lib/slides.ts';
import { note } from '../lib/work.ts';
import { Nothing } from './Visualize.tsx';
import type { StepProps } from '../App.tsx';
const WHO: { id: Report['audience']; name: string }[] = [{ id: 'leaders', name: 'Leaders' }, { id: 'finance', name: 'Finance' }, { id: 'team', name: 'My team' }];

export function ReportStep({ space: s, model: m, update, go }: StepProps) {
  const items = done(s).filter((i) => i.pinned), paper = useRef<HTMLElement>(null), [said, setSaid] = useState(''), r = s.report, make = (audience: Report['audience']) => update((x) => ({ ...x, report: draft({ ...x, items: x.items.filter((i) => i.pinned) }, m, audience), notes: [...x.notes, note('report', `Drafted the report for ${WHO.find((w) => w.id === audience)!.name.toLowerCase()}.`)] }));
  useEffect(() => { if (!r && items.length) make('leaders'); /* the first visit writes the draft */ }, [!r, items.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!items.length) return <Nothing go={() => go('query')} />; if (!r) return null;
  const set = (patch: Partial<Report>) => update((x) => ({ ...x, report: { ...x.report!, ...patch } })), odd = (t: string) => unknownNumbers(t, s.items, m), by = s.source === 'sample' ? 'Fennwick Coffee is a made-up company' : 'Made with COMPASS', today = new Date().toLocaleDateString('en-US', { dateStyle: 'long' });
  const Warn = ({ text }: { text: string }) => { const o = odd(text); return o.length ? <p className="odd"><Icon name="warn" size={15} />{o.join(' and ')} {o.length === 1 ? 'is' : 'are'} not in your results.</p> : null; };
  const chartOf = (id: string) => { const svgs = [...(paper.current?.querySelectorAll(`[data-item="${id}"] svg`) ?? [])], style = getComputedStyle(document.querySelector('.app')!); if (svgs.some((x) => x.closest('.numbers')) || !svgs.length) return ''; return svgs.map((x) => { const c = x.cloneNode(true) as SVGElement; c.setAttribute('viewBox', `0 0 ${x.getAttribute('width')} ${x.getAttribute('height')}`); c.setAttribute('font-family', 'system-ui, sans-serif'); c.setAttribute('font-size', '13'); return c.outerHTML.replace(/var\((--[\w-]+)\)/g, (_, v) => style.getPropertyValue(v).trim() || '#14284b'); }).join(''); };
  return <>
    <div className="bar"><div className="tabs" role="group" aria-label="Who it is for">{WHO.map((w) => <button type="button" key={w.id} aria-pressed={r.audience === w.id} onClick={() => make(w.id)}>{w.name}</button>)}</div><div className="row"><Sure className="btn quiet small" ask="Replace my edits?" onYes={() => make(r.audience)}>Draft it again</Sure><button type="button" className="btn small quiet" onClick={() => download(fileName(s.name, 'report', 'html'), toHtml(r, chartOf, by, today), 'text/html')}>Web page</button><button type="button" className="btn small quiet" onClick={() => window.print()}>Print or PDF</button><button type="button" className="btn small solid" onClick={() => { setSaid('Making the slides'); slides(r, items, m, by, fileName(s.name, 'report', 'pptx')).then(() => setSaid('Slides downloaded'), () => setSaid('The slides could not be made here.')); }}><Icon name="down" size={16} />PowerPoint</button></div></div><p className="soft said" role="status">{said}</p>
    <article className="paper" ref={paper}><p className="soft paper-by">{by}. {today}</p><Grow className="h1" label="Title" value={r.title} onChange={(title) => set({ title })} /><Grow className="lead" label="Summary" value={r.summary} onChange={(summary) => set({ summary })} /><Warn text={r.summary} />
      {r.points.map((p, n) => { const i = items.find((x) => x.ask.id === p.item); if (!i) return null; const edit = (patch: Partial<typeof p>) => set({ points: r.points.map((x, k) => (k === n ? { ...x, ...patch } : x)) }); return <section key={p.item} data-item={p.item}><Grow className="h2" label={`Heading ${n + 1}`} value={p.heading} onChange={(heading) => edit({ heading })} /><Grow label={`Text ${n + 1}`} value={p.text} onChange={(text) => edit({ text })} /><Warn text={`${p.heading} ${p.text}`} /><Chart result={i.result!} model={m} ask={i.ask} shape={i.shape ?? shapes(i.result!, m)[0].shape} /><button type="button" className="link proof" onClick={() => { update((x) => ({ ...x, now: i.ask.id })); go('query'); }}>See the query behind this</button></section>; })}
      <section><h2>What to do next</h2>{r.actions.map((a, n) => <div className="line" key={n}><Grow label={`Next step ${n + 1}`} value={a} onChange={(v) => set({ actions: r.actions.map((x, k) => (k === n ? v : x)) })} /><button type="button" className="round" aria-label={`Remove next step ${n + 1}`} onClick={() => set({ actions: r.actions.filter((_, k) => k !== n) })}><Icon name="close" size={15} /></button></div>)}<button type="button" className="link" onClick={() => set({ actions: [...r.actions, ''] })}>Add a next step</button></section>
      {r.limits.length > 0 && <section><h2>How we worked it out</h2><ul className="limits">{r.limits.map((l) => <li key={l}>{l}</li>)}</ul></section>}</article>
    <div className="onward"><button type="button" className="btn solid big" onClick={() => go('present')}>Practice the meeting<Icon name="next" /></button></div></>;
}
