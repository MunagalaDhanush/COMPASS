import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { DIALECTS, toSql, translate, type Dialect } from '../../engine/ask.ts';
import { toCsv } from '../../engine/csv.ts';
import { findings } from '../../engine/findings.ts';
import { explain } from '../../engine/sql.ts';
import { Chart, Table } from '../components/Chart.tsx';
import { CopyButton, Icon } from '../components/ui.tsx';
import { download, fileName } from '../lib/download.ts';
import type { StepProps } from '../App.tsx';
const Editor = lazy(() => import('../components/Editor.tsx').then((m) => ({ default: m.Editor })));

export function Query({ space: s, model: m, update, go, sql, setSql, error, busy, run, runAll }: StepProps) {
  const now = s.items.find((i) => i.ask.id === s.now) ?? s.items[0], [to, setTo] = useState<Dialect>('snowflake'), [view, setView] = useState<'table' | 'chart'>('table'), left = s.items.filter((i) => !i.result).length, shown = useRef<HTMLElement>(null), pressed = useRef(false);
  useEffect(() => { if (!pressed.current || busy) return; pressed.current = false; const e = shown.current; if (e && !error && e.getBoundingClientRect().top > innerHeight * 0.6) e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [busy, now?.ran]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return null; const press = () => { pressed.current = true; void run(); };
  const same = now.sql.trim() === sql.trim(), r = now.result, f = r && findings(r, m, now.ask), next = s.items.find((i) => !i.result && i !== now);
  return <div className="query">
    <nav className="q-list" aria-label="Questions"><ol>{s.items.map((i, n) => <li key={i.ask.id}><button type="button" aria-current={i === now} onClick={() => update((x) => ({ ...x, now: i.ask.id }))}><span className="no" data-done={!!i.result}>{i.result ? <Icon name="check" size={14} /> : n + 1}</span><span>{i.ask.title}</span></button></li>)}</ol>{left > 1 && <button type="button" className="btn quiet" disabled={busy} onClick={() => void runAll()}>Answer all {left} for me</button>}</nav>
    <div className="q-main">
      <section className="panel edit"><header><h2>{now.ask.title}</h2><div className="row"><button type="button" className="btn small quiet" onClick={() => setSql(toSql(m, now.ask))}>Write it for me</button><span className="joined"><CopyButton text={translate(sql, to)} label="Copy for" /><select aria-label="Database to copy for" value={to} onChange={(e) => setTo(e.target.value as Dialect)}>{DIALECTS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></span></div></header>
        <Suspense fallback={<div className="editor" />}><Editor value={sql} model={m} label={`SQL for: ${now.ask.title}`} onChange={setSql} onRun={press} /></Suspense>
        <footer><p className="soft">{busy ? 'Running' : error ? '' : r && same ? `${r.rows.length.toLocaleString('en-US')}${r.more ? '+' : ''} ${r.rows.length === 1 ? 'row' : 'rows'} in ${r.ms} ms` : r ? 'The query changed. Run it again to update the result.' : 'Ctrl or Cmd and Enter also runs it.'}</p><button type="button" className="btn solid" disabled={busy || !sql.trim()} onClick={press}><Icon name="play" size={15} />Run</button></footer>
        {error && <p className="alert" role="alert"><Icon name="warn" />{error}</p>}</section>
      {r && <section className="result" ref={shown} data-old={!same}><div className="head"><h2>Result</h2><div className="tabs" role="group" aria-label="Show as"><button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button><button type="button" aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Chart</button></div><button type="button" className="btn quiet small" onClick={() => download(fileName(s.name, now.ask.id, 'csv'), toCsv(r.columns, r.rows), 'text/csv')}><Icon name="down" size={16} />CSV</button></div>
        <div className="panel pad">{view === 'table' ? <Table result={r} model={m} /> : <Chart result={r} model={m} ask={now.ask} shape={now.shape ?? 'table'} />}</div>
        <div className="two">{!!f?.length && <div><h3>What it says</h3><ul className="found">{f.slice(0, 4).map((x) => <li key={x.text}>{x.text}</li>)}</ul></div>}{!!now.checks?.length && <div><h3>Checks</h3><ul className="checks">{now.checks.map((c) => <li key={c.text} data-ok={String(c.ok)}><Icon name={c.ok ? 'check' : 'warn'} size={16} />{c.text}</li>)}</ul></div>}</div></section>}
      {sql.trim() && <details className="explain"><summary>What this query does, line by line</summary><dl>{explain(sql, m).map((e) => <div key={e.part}><dt className="mono">{e.part}</dt><dd>{e.text}</dd></div>)}</dl></details>}
      <div className="onward">{next && r ? <button type="button" className="btn solid big" onClick={() => { update((x) => ({ ...x, now: next.ask.id })); scrollTo({ top: 0 }); }}>Next question<Icon name="next" /></button> : null}{s.items.some((i) => i.result) && <button type="button" className={`btn big ${next ? 'quiet' : 'solid'}`} onClick={() => go('visualize')}>See it as charts<Icon name="next" /></button>}</div>
    </div></div>;
}
