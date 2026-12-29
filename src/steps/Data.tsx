import { lazy, Suspense, useState } from 'react';
import { needed, reason } from '../../engine/advise.ts';
import { tableOf } from '../../engine/model.ts';
import type { Link } from '../../engine/types.ts';
import { Icon } from '../components/ui.tsx';
import { note } from '../lib/work.ts';
import { draws } from '../lib/draws.ts';
import type { StepProps } from '../App.tsx';
const TableMap = lazy(() => import('../three/TableMap.tsx'));
const TYPE = { number: 'Number', text: 'Text', date: 'Date' };

export function DataStep({ space: s, model: m, update, go, dark }: StepProps) {
  const need = needed(s, m), [open, setOpen] = useState(need[0] ?? m.tables[0].name), t = tableOf(m, open) ?? m.tables[0], on = s.picks.includes(t.name), links = m.links.filter((l) => (l.from === t.name || l.to === t.name) && !l.none), [a, setA] = useState(''), [b, setB] = useState('');
  const pick = (name: string) => update((x) => { const has = x.picks.includes(name), table = tableOf(m, name)!; return { ...x, picks: has ? x.picks.filter((p) => p !== name) : [...x.picks, name], notes: [...x.notes, note('data', has ? `Left out ${name}.` : `Chose ${name}.${table.avoid ? ' It was marked as one to avoid.' : ''}`, 'decided')] }; });
  const relink = (next: Link[]) => update((x) => ({ ...x, links: next, notes: [...x.notes, note('data', 'Changed how the files link together.', 'decided')] }));
  return <>
    <section className="panel map-panel">{draws ? <Suspense fallback={<div className="table-map" />}><TableMap model={m} picks={s.picks} chosen={t.name} dark={dark} onChoose={setOpen} /></Suspense> : <ul className="flat-map">{m.tables.map((x) => <li key={x.name}><button type="button" aria-pressed={x.name === t.name} data-on={s.picks.includes(x.name)} onClick={() => setOpen(x.name)}>{x.name}</button></li>)}</ul>}
      <p className="map-key"><span><i className="halo" />In use</span><span>Bigger means more rows</span>{draws && <span className="wide-only">Drag to turn</span>}</p></section>
    <div className="data-cols">
      <section><h2>{need.length === 1 ? 'One table answers' : `${need.length} tables answer`} your questions</h2><ul className="table-list">{[...need.map((n) => tableOf(m, n)!), ...m.tables.filter((x) => !need.includes(x.name))].map((x) => <li key={x.name} data-open={x.name === t.name}><input type="checkbox" aria-label={`Use ${x.name}`} checked={s.picks.includes(x.name)} onChange={() => pick(x.name)} /><button type="button" onClick={() => setOpen(x.name)} aria-pressed={x.name === t.name}><strong>{x.name}</strong><span>{x.avoid ? 'Do not rely on it' : need.includes(x.name) ? reason(x.name, s, m) : 'Not needed for these questions.'}</span></button>{x.avoid ? <em className="flag bad">Avoid</em> : need.includes(x.name) && <em className="flag good">Needed</em>}</li>)}</ul></section>
      <section className="panel sheet" aria-label={t.name}><header><div><h2>{t.name}</h2><p>{t.about}</p></div><button type="button" className={`btn ${on ? 'quiet' : ''}`} onClick={() => pick(t.name)}>{on ? 'Leave it out' : 'Use it'}</button></header>
        {t.avoid && <p className="alert"><Icon name="warn" />{t.avoid}</p>}
        <dl className="facts"><div><dt>Rows</dt><dd>{t.rows.toLocaleString('en-US')}</dd></div>{t.to && <div><dt>Covers</dt><dd>{t.from} to {t.to}</dd></div>}{t.key && <div><dt>One row for each</dt><dd>{t.key.replace(/_id$/, '').replace(/_/g, ' ')}</dd></div>}</dl>
        <div className="table-wrap" tabIndex={0} role="region" aria-label={`Columns of ${t.name}`}><table><thead><tr><th scope="col">Column</th><th scope="col">Type</th><th scope="col">What it holds</th><th scope="col" className="num">Filled in</th></tr></thead><tbody>{t.columns.map((c) => <tr key={c.name}><td className="mono">{c.name}</td><td>{TYPE[c.type]}</td><td>{c.personal ? <em className="flag bad">Personal</em> : c.note ?? (c.values && c.values.length <= 5 ? c.values.join(', ') : c.distinct ? `${c.distinct.toLocaleString('en-US')} different ${c.distinct === 1 ? 'value' : 'values'}` : '')}</td><td className="num">{Math.floor((1 - (c.missing ?? 0)) * 100)}%</td></tr>)}</tbody></table></div>
        {links.length > 0 && <><h3>Links</h3><ul className="links">{links.map((l) => <li key={`${l.from}${l.fromCol}${l.to}`}><span className="mono">{l.from}.{l.fromCol}</span> to <span className="mono">{l.to}.{l.toCol}</span>{s.source === 'files' && <button type="button" className="link" onClick={() => relink(m.links.filter((x) => x !== l))}>Remove</button>}</li>)}</ul></>}
        {s.source === 'files' && m.tables.length > 1 && <form className="relink" onSubmit={(e) => { e.preventDefault(); const [from, fromCol] = a.split('.'), [to, toCol] = b.split('.'); if (from && to && from !== to) { relink([...m.links, { from, fromCol, to, toCol }]); setA(''); setB(''); } }}><p className="soft">I guessed the links from the column names. Add one if it is missing. The second table must have each value only once.</p><div className="row"><select aria-label="Many rows" value={a} onChange={(e) => setA(e.target.value)}><option value="">Table with many rows</option>{m.tables.flatMap((x) => x.columns.map((c) => <option key={`${x.name}.${c.name}`}>{`${x.name}.${c.name}`}</option>))}</select><select aria-label="One row" value={b} onChange={(e) => setB(e.target.value)}><option value="">Table with one row</option>{m.tables.filter((x) => x.name !== a.split('.')[0]).flatMap((x) => x.columns.filter((c) => c.distinct === x.rows && !c.missing).map((c) => <option key={`${x.name}.${c.name}`}>{`${x.name}.${c.name}`}</option>))}</select><button className="btn" disabled={!a || !b}>Add link</button></div></form>}
      </section></div>
    <div className="onward"><button type="button" className="btn solid big" onClick={() => go('query')}>Write the queries<Icon name="next" /></button></div>
  </>;
}
