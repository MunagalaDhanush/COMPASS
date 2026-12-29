import { useState } from 'react';
import { dateTable, measures, pack, page, relations, slicers, THEME } from '../../engine/dax.ts';
import { findings, shapes, SHAPES } from '../../engine/findings.ts';
import { needed } from '../../engine/advise.ts';
import { done } from '../../engine/report.ts';
import { Chart } from '../components/Chart.tsx';
import { CopyButton, Icon } from '../components/ui.tsx';
import { download, fileName } from '../lib/download.ts';
import { note } from '../lib/work.ts';
import type { StepProps } from '../App.tsx';

export function Visualize({ space: s, model: m, update, go }: StepProps) {
  const [tab, setTab] = useState<'charts' | 'bi'>('charts'), items = done(s), now = items.find((i) => i.ask.id === s.now) ?? items[0]; if (!now) return <Nothing go={() => go('query')} />;
  const r = now.result!, options = shapes(r, m), shape = now.shape ?? options[0].shape, f = findings(r, m, now.ask)[0];
  return <>
    <div className="tabs big-tabs" role="group" aria-label="Choose a view"><button type="button" aria-pressed={tab === 'charts'} onClick={() => setTab('charts')}>Charts</button><button type="button" aria-pressed={tab === 'bi'} onClick={() => setTab('bi')}>Power BI</button></div>
    {tab === 'charts' ? <>
      <section className="panel focus"><header><div><h2>{now.ask.title}</h2>{f && <p>{f.text}</p>}</div></header><Chart result={r} model={m} ask={now.ask} shape={shape} key={`${now.ask.id}${shape}`} />
        <div className="shape-pick"><div className="tabs" role="group" aria-label="Chart type">{options.map((o) => <button type="button" key={o.shape} aria-pressed={o.shape === shape} onClick={() => update((x) => ({ ...x, items: x.items.map((i) => (i.ask.id === now.ask.id ? { ...i, shape: o.shape } : i)), notes: [...x.notes, note('visualize', `Chose ${SHAPES[o.shape].name.toLowerCase()} for “${now.ask.title}”`, 'decided')] }))}>{SHAPES[o.shape].name}</button>)}</div><p className="soft">{options.find((o) => o.shape === shape)?.why}</p></div></section>
      <section><div className="head"><h2>Your page</h2><p className="soft">Choose one to work on it. Untick a chart to leave it out of the report.</p></div><ul className="board">{items.map((i) => <li key={i.ask.id} className="panel" data-now={i === now} data-off={!i.pinned}><div className="board-top"><button type="button" onClick={() => { update((x) => ({ ...x, now: i.ask.id })); scrollTo({ top: 0, behavior: 'smooth' }); }}>{i.ask.title}</button><input type="checkbox" checked={i.pinned} aria-label={`Use in the report: ${i.ask.title}`} onChange={() => update((x) => ({ ...x, report: undefined, items: x.items.map((y) => (y === i ? { ...y, pinned: !y.pinned } : y)) }))} /></div><Chart small result={i.result!} model={m} ask={i.ask} shape={i.shape ?? shapes(i.result!, m)[0].shape} /></li>)}</ul></section></>
    : <PowerBI s={s} m={m} />}
    <div className="onward"><button type="button" className="btn solid big" onClick={() => go('report')}>Draft the report<Icon name="next" /></button></div></>;
}
export const Nothing = ({ go }: { go(): void }) => <section className="panel nothing"><h2>No results yet</h2><p>Run at least one query, and this step will fill itself in.</p><button type="button" className="btn solid" onClick={go}>Go to Query</button></section>;
function PowerBI({ s, m }: { s: StepProps['space']; m: StepProps['model'] }) {
  const items = done(s), list = measures(items, m), tables = needed(s, m), links = relations(m, tables), first = m.date ? dateTable(m) : '';
  return <>
    <section className="panel intro"><div><h2>Build the same page in Power BI</h2><p>Do the three parts in order. The formulas follow the same rules as your SQL. They were not run in Power BI, so compare the first card with the number here.</p></div><div className="row"><button type="button" className="btn solid" onClick={() => download(fileName(s.name, 'power-bi', 'dax'), pack(s.name, items, m), 'text/plain')}><Icon name="down" size={16} />Everything in one file</button><button type="button" className="btn quiet" onClick={() => download('compass-theme.json', JSON.stringify(THEME, null, 2), 'application/json')}>Color theme</button></div></section>
    <section><h2 className="count">1. Link the tables</h2><ul className="rel">{links.map((l) => <li key={l.from + l.to} className="panel"><p className="mono">{l.from}</p><span className="rel-line"><b>{l.kind === 'One to one' ? '1' : 'many'}</b><i /><b>1</b></span><p className="mono">{l.to}</p><p className="soft">{l.note}</p></li>)}</ul></section>
    <section><h2 className="count">2. Create the measures</h2><ul className="dax">{first && <li className="panel"><header><h3>Date table</h3><CopyButton text={first} /></header><p className="soft">Choose New table, not New measure.</p><pre tabIndex={0}>{first}</pre></li>}{list.map((d) => <li key={d.name} className="panel"><header><h3>{d.name}</h3><CopyButton text={d.code} /></header><p className="soft">{d.why} Format: <span className="mono">{d.format}</span></p><pre tabIndex={0}>{d.code}</pre></li>)}</ul></section>
    <section><h2 className="count">3. Lay out the page</h2><ol className="visuals">{page(items, m).map((v) => <li key={v.title} className="panel"><h3>{v.title}</h3><p><strong>{v.visual}</strong></p><p className="mono">{v.fields}</p><p className="soft">{v.why}</p></li>)}</ol><p className="soft">Add slicers for {slicers(items, m).join(', ')}. Put them in one row at the top.</p></section></>;
}
