import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { plainError, type Now } from '../engine/advise.ts';
import { toSql } from '../engine/ask.ts';
import { guessModel, readFiles, sampleModel } from '../engine/model.ts';
import { REQUESTS } from '../engine/sample.ts';
import { STEPS, type Item, type Model, type Space, type StepId } from '../engine/types.ts';
import { Companion } from './components/Companion.tsx';
import { Flight } from './components/Flight.tsx';
import { Footer, Logo, Route, Story, Theme } from './components/Frame.tsx';
import { Icon } from './components/ui.tsx';
import { health as ask, OFF, type Health } from './lib/api.ts';
import type { Db } from './lib/db-core.ts';
import { all, remove, save } from './lib/store.ts';
import { fresh, note, readRequest, runItem } from './lib/work.ts';
import { Home } from './pages/Home.tsx';
import { Info } from './pages/Info.tsx';
import { DataStep } from './steps/Data.tsx';
import { Present } from './steps/Present.tsx';
import { Query } from './steps/Query.tsx';
import { ReportStep } from './steps/Report.tsx';
import { Request } from './steps/Request.tsx';
import { Visualize } from './steps/Visualize.tsx';
import { openDb } from '@db';

export type StepProps = { space: Space; model: Model; dark: boolean; update(f: (s: Space) => Space): void; go(step: StepId): void; sql: string; setSql(v: string): void; error?: string; busy: boolean; run(): Promise<void>; runAll(): Promise<void>; onMode(m?: Now['mode']): void };
type Place = { page: 'home' } | { page: 'work'; id: string; step: StepId } | { page: 'help'; topic: string };
const read = (): Place => { const [, a, b, c] = location.hash.split('/'); return a === 'work' && b ? { page: 'work', id: b, step: STEPS.some((x) => x.id === c) ? (c as StepId) : 'request' } : a === 'help' ? { page: 'help', topic: b ?? 'faq' } : { page: 'home' }; };
const VIEWS = { request: Request, data: DataStep, query: Query, visualize: Visualize, report: ReportStep, present: Present };
const TITLE: Record<StepId, string> = { request: 'What is being asked?', data: 'Which data can you trust?', query: 'Get the numbers', visualize: 'Show what matters', report: 'Tell the story', present: 'Be ready for the room' };
const wide = () => innerWidth >= 1160, calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function App() {
  const [place, setPlace] = useState<Place>(read), [work, setWork] = useState<Space[] | null>(null), [health, setHealth] = useState<Health>(OFF), [open, setOpen] = useState<{ id: string; key: string; model: Model; db: Db } | null>(null), [broken, setBroken] = useState(''), [error, setError] = useState<{ id: string; text: string }>(), [busy, setBusy] = useState(false), [story, setStory] = useState(false), [mode, setMode] = useState<Now['mode']>();
  const [theme, setTheme] = useState<'light' | 'dark'>(() => { try { const t = localStorage.getItem('compass-theme'); if (t === 'light' || t === 'dark') return t; } catch { /* not allowed here */ } const h = document.documentElement.dataset.theme; return h === 'light' || h === 'dark' ? h : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }), dark = theme === 'dark';
  useEffect(() => { document.documentElement.dataset.look = theme; document.documentElement.style.colorScheme = theme; }, [theme]); const flip = () => setTheme((t) => { const n = t === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('compass-theme', n); } catch { /* not allowed here */ } return n; });
  useEffect(() => { void all().then(setWork); void ask().then(setHealth); const f = () => setPlace(read()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const s = place.page === 'work' ? work?.find((x) => x.id === place.id) ?? null : null, step = place.page === 'work' ? place.step : 'home';
  const move = useCallback((hash: string) => { location.hash = hash; scrollTo({ top: 0 }); }, []), go = (x: StepId) => { if (s) { move(`/work/${s.id}/${x}`); requestAnimationFrame(() => document.getElementById('title')?.focus({ preventScroll: true })); } };
  // The tables, the model and the database belong to the open piece of work.
  const key = s ? `${s.id}|${s.links ? s.links.map((l) => Object.values(l).join('.')).join() : ''}` : '';
  useEffect(() => { if (!s || open?.key === key) return; let on = true; setBroken(''); const data = s.source === 'files' ? readFiles(s.files ?? []) : null; const model = data ? guessModel(data, s.links) : sampleModel(); if (open?.id === s.id) { setOpen({ ...open, key, model }); return; } open?.db.close(); setOpen(null); openDb(data).then((db) => { if (on) setOpen({ id: s.id, key, model, db }); else db.close(); }, (e) => { if (on) setBroken(e instanceof Error ? e.message : 'The database could not start.'); }); return () => { on = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const timers = useRef(new Map<string, number>()), latest = useRef<Space[]>([]); latest.current = work ?? [];
  const change = useCallback((id: string, f: (s: Space) => Space) => { setWork((w) => { const next = (w ?? []).map((x) => (x.id === id ? f(x) : x)); latest.current = next; return next; }); clearTimeout(timers.current.get(id)); timers.current.set(id, window.setTimeout(() => { const x = latest.current.find((y) => y.id === id); if (x) void save(x); }, 350)); }, []);
  const update = useCallback((f: (s: Space) => Space) => { if (s) change(s.id, f); }, [s?.id, change]);
  const begin = (x: Space) => { setWork((w) => [x, ...(w ?? [])]); void save(x); move(`/work/${x.id}/request`); };
  const model = open && s && open.id === s.id ? open.model : null, now = s?.items.find((i) => i.ask.id === s.now) ?? s?.items[0], sql = now ? now.draft ?? now.sql : '';
  const setSql = useCallback((v: string) => update((x) => ({ ...x, items: x.items.map((i) => (i.ask.id === x.now ? { ...i, draft: v } : i)) })), [update]);
  // A database error stays until the query is edited.
  useEffect(() => { setError((e) => (e && e.id === now?.ask.id ? undefined : e)); }, [sql]); // eslint-disable-line react-hooks/exhaustive-deps
  const failed = now && error?.id === now.ask.id ? error.text : undefined;
  async function run() {
    if (!open || !model || !now || !s) return; const before = failed || s.notes.some((n) => n.kind === 'problem' && n.text.includes(now.ask.title)) && !now.result; setBusy(true); setError(undefined);
    try { const done = await runItem(now, sql, model, open.db); update((x) => ({ ...x, report: undefined, items: x.items.map((i) => (i.ask.id === done.ask.id ? { ...done, draft: undefined } : i)), notes: [...x.notes, note('query', before ? `Fixed the query for “${now.ask.title}” and got an answer.` : `Answered “${now.ask.title}”${done.edited ? ' with your own SQL.' : '.'}`, before ? 'solved' : 'did')] })); }
    catch (e) { const text = e instanceof Error ? e.message : String(e); setError({ id: now.ask.id, text }); update((x) => ({ ...x, notes: [...x.notes, note('query', `The query for “${now.ask.title}” failed. ${plainError(text, sql, model)}`, 'problem')] })); } finally { setBusy(false); }
  }
  async function runAll() { if (!open || !model || !s) return; setBusy(true); try { for (const i of s.items) if (!i.result) { const done: Item = await runItem(i, toSql(model, i.ask), model, open.db); update((x) => ({ ...x, report: undefined, items: x.items.map((y) => (y.ask.id === done.ask.id ? { ...done, draft: undefined } : y)), notes: [...x.notes, note('query', `Answered “${i.ask.title}” with a query COMPASS wrote.`)] })); } } catch (e) { setError({ id: s.now, text: e instanceof Error ? e.message : String(e) }); } finally { setBusy(false); } }

  // The companion comes and goes as grains of light.
  const [here, setHere] = useState(false), [leaving, setLeaving] = useState(false), [flight, setFlight] = useState<{ from: DOMRect; to: DOMRect } | null>(null), call = useRef<HTMLButtonElement>(null), chosen = useRef(false);
  const corner = () => new DOMRect(innerWidth - 84, innerHeight - 84, 60, 60), panel = () => document.querySelector('.companion .stage-top')?.getBoundingClientRect() ?? new DOMRect(innerWidth - 360, 80, 340, 210);
  const come = () => { chosen.current = true; const from = call.current?.getBoundingClientRect() ?? corner(); setHere(true); if (!calm()) requestAnimationFrame(() => setFlight({ from, to: panel() })); }, leave = () => { chosen.current = true; if (calm()) { setHere(false); return; } setLeaving(true); setFlight({ from: panel(), to: corner() }); setTimeout(() => { setHere(false); setLeaving(false); requestAnimationFrame(() => call.current?.focus({ preventScroll: true })); }, 430); };
  useEffect(() => { if (place.page === 'work' && wide() && !chosen.current) setHere(true); if (place.page !== 'work' && !chosen.current) setHere(false); if (place.page === 'work' && !wide()) setHere(false); }, [place.page, step]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && here && !wide() && !document.querySelector('dialog[open]')) leave(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  const state: Now = useMemo(() => ({ space: s, model, step, sql, item: now, error: failed, mode: step === 'present' ? mode : undefined }), [s, model, step, sql, now, failed, mode]);
  useEffect(() => { document.title = s ? `${s.name}, COMPASS` : 'COMPASS'; }, [s?.name]);

  const View = place.page === 'work' ? VIEWS[place.step] : null, help = (p: string) => move(`/help/${p}`), home = () => move('/');
  const guide = here && <Companion now={state} health={health} leaving={leaving} onSql={step === 'query' ? setSql : undefined} onStep={go} onClose={leave} />;
  return <div className={`app ${dark ? 'dark' : 'light'}`} data-page={place.page} data-guide={here && !leaving}>
    <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to content</a>
    {place.page === 'work' ? <>
      <header className="top"><Logo onClick={home} />{s && <Route space={s} step={place.step} go={go} />}<div className="top-end">{s && <button type="button" className="btn quiet small" aria-label="Story so far" onClick={() => setStory(true)}><Icon name="book" size={17} /><span>Story</span></button>}<Theme dark={dark} flip={flip} /></div></header>
      <div className="desk"><main id="main" tabIndex={-1}>{!work ? null : !s ? <section className="panel nothing"><h1>This work is not in this browser</h1><p>It may have been deleted, or it was made on another device.</p><button type="button" className="btn solid" onClick={home}>Go home</button></section> : <>
        <div className="title"><input className="name" aria-label="Name of this work" value={s.name} onChange={(e) => update((x) => ({ ...x, name: e.target.value }))} /><h1 id="title" tabIndex={-1}>{TITLE[place.step]}</h1></div>
        {broken ? <section className="panel nothing"><h2>The database could not start</h2><p>{broken}</p></section> : !model || !View ? <div className="loading" role="status"><i />Opening the tables</div> : <View key={place.step} space={s} model={model} dark={dark} update={update} go={go} sql={sql} setSql={setSql} error={failed && plainError(failed, sql, model)} busy={busy} run={run} runAll={runAll} onMode={setMode} />}</>}
        <Footer onPage={help} onHome={home} /></main>{guide}</div>
      {story && s && <Story space={s} onClose={() => setStory(false)} />}</>
    : place.page === 'help' ? <><header className="top plain"><Logo onClick={home} /><div className="top-end"><Theme dark={dark} flip={flip} /></div></header><main id="main" tabIndex={-1}><Info topic={place.topic} onPage={help} health={health} /></main><Footer big onPage={help} onHome={home} /></>
    : <><Home dark={dark} flip={flip} work={work ?? []} onPage={help} onOpen={(x) => move(`/work/${x.id}/${x.step}`)} onDelete={(id) => { setWork((w) => (w ?? []).filter((x) => x.id !== id)); void remove(id); }} onSample={(n) => { const r = REQUESTS[n]; begin(readRequest(fresh(r.title, 'sample', r.text), sampleModel())); }} onFiles={(files, text) => { readFiles(files); begin({ ...fresh(files[0].name.replace(/\.\w+$/, ''), 'files', text), files }); }} onBlank={() => begin(fresh('New request', 'sample'))} /><Footer big onPage={help} onHome={home} />{here && <div className="floating">{guide}</div>}</>}
    {!here && place.page !== 'help' && <button type="button" className="call" ref={call} onClick={come} aria-label="Call the companion"><span className="orb" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span></button>}
    {flight && <Flight from={flight.from} to={flight.to} onDone={() => setFlight(null)} />}
  </div>;
}
