import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { advise } from '../../engine/advise.ts';
import { sampleModel } from '../../engine/model.ts';
import { REQUESTS } from '../../engine/sample.ts';
import { STEPS, type Space } from '../../engine/types.ts';
import { Logo, Theme } from '../components/Frame.tsx';
import { Dialog, Icon, Sure } from '../components/ui.tsx';
import { fresh, readRequest } from '../lib/work.ts';
import { draws } from '../lib/draws.ts';

const Hero = lazy(() => import('../three/Hero.tsx'));
type Files = { name: string; text: string }[];
type Props = { dark: boolean; flip(): void; work: Space[]; onOpen(s: Space): void; onDelete(id: string): void; onSample(n: number): void; onFiles(f: Files, request: string): void; onBlank(): void; onPage(p: string): void };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function Home({ dark, flip, work, onOpen, onDelete, onSample, onFiles, onBlank, onPage }: Props) {
  const [at, setAt] = useState(0), [mine, setMine] = useState(false), held = useRef(false);
  useEffect(() => { const t = setInterval(() => { if (!held.current && !document.hidden && !calm()) setAt((n) => (n + 1) % 6); }, 3200); return () => clearInterval(t); }, []);
  const see = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' }), hold = (n: number) => { held.current = true; setAt(n); }, free = () => { held.current = false; };
  return <>
    <header className="top home-top"><Logo onClick={() => scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' })} /><nav aria-label="Page"><button type="button" onClick={() => see('try')}>Try a request</button><button type="button" onClick={() => see('follow')}>The companion</button><button type="button" onClick={() => see('safe')}>Your data</button><button type="button" onClick={() => onPage('faq')}>Questions</button></nav><div className="top-end"><Theme dark={dark} flip={flip} /></div></header>
    <main id="main" tabIndex={-1}>
      <section className="hero">
        {draws && <Suspense fallback={null}><Hero dark={dark} heading={(at / 6) * Math.PI * 2} /></Suspense>}
        <div className="hero-text"><h1>Never lose your way between the question and the answer</h1><p>COMPASS follows a data analyst through all six steps of the job. It knows what was asked, what you found, and what to do next.</p><div className="row"><button type="button" className="btn solid big" onClick={() => onSample(0)}>Try it with a sample</button><button type="button" className="btn big" onClick={() => setMine(true)}>Use my own data</button></div></div>
        <ol className="hero-steps" onPointerLeave={free}>{STEPS.map((s, n) => <li key={s.id}><button type="button" data-on={n === at} onPointerEnter={() => hold(n)} onFocus={() => hold(n)} onBlur={free} onClick={() => hold(n)}><Icon name={s.id} size={20} /><span><strong>{s.name}</strong><span>{s.short}</span></span></button></li>)}</ol>
      </section>
      {work.length > 0 && <section className="band"><h2>Your work</h2><ul className="works">{work.slice(0, 9).map((s) => <li key={s.id}><button type="button" onClick={() => onOpen(s)}><strong>{s.name}</strong><span>{s.brief ? `${s.items.filter((i) => i.result).length} of ${s.items.length} questions answered` : 'Not read yet'}</span></button><Sure className="round" label={`Delete ${s.name}`} ask="Sure?" onYes={() => onDelete(s.id)}><Icon name="trash" size={16} /></Sure></li>)}</ul></section>}
      <section className="band" id="try"><h2>Three requests from Fennwick Coffee</h2><p className="sub">The company is made up. The database is real and runs in your browser, with about 50,000 rows to query.</p>
        <ul className="requests">{REQUESTS.map((r, n) => <li key={r.title}><button type="button" onClick={() => onSample(n)}><span className="from">{r.from}</span><q>{r.text}</q><span className="open">Open this request<Icon name="next" size={17} /></span></button></li>)}</ul>
        <p className="sub"><button type="button" className="link" onClick={onBlank}>Write your own request for Fennwick Coffee</button></p></section>
      <Follow />
      <section className="band safe" id="safe"><h2>Built so your data stays yours</h2>
        <dl><div><dt><Icon name="lock" size={22} />It stays here</dt><dd>Your files and the database live in this browser. They are not uploaded.</dd></div><div><dt><Icon name="data" size={22} />It can only read</dt><dd>COMPASS refuses any query that would change or delete something.</dd></div><div><dt><Icon name="check" size={22} />It shows its work</dt><dd>Every chart in a report links to the query that made it. Numbers it cannot find are flagged.</dd></div><div><dt><Icon name="mic" size={22} />It never hides</dt><dd>Meeting help starts only after you confirm that everyone agreed, and nothing is recorded.</dd></div></dl>
        <p className="works-with">Take your work to <strong>Snowflake</strong>, <strong>Databricks</strong>, <strong>Oracle</strong>, <strong>PostgreSQL</strong>, <strong>SQL Server</strong> and <strong>Power BI</strong> with one copy. COMPASS does not connect to them directly yet.</p></section>
    </main>
    {mine && <Own onClose={() => setMine(false)} onFiles={onFiles} />}
  </>;
}

const HALF = 'SELECT customers.region,\n  SUM(order_items.quantity * order_items.unit_price)\nFROM order_items\nJOIN orders';
/** The real companion logic, live on the home page. */
function Follow() {
  const box = useRef<HTMLElement>(null), [seen, setSeen] = useState(false), [sql, setSql] = useState(HALF), later = useDeferredValue(sql);
  useEffect(() => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { rootMargin: '300px' }); o.observe(box.current!); return () => o.disconnect(); }, []);
  const base = useMemo(() => { if (!seen) return null; const model = sampleModel(), space = readRequest(fresh('Demo', 'sample', 'How did revenue by region do last quarter?'), model); return { model, space, item: space.items.find((i) => i.ask.by[0] === 'region') ?? space.items[0] }; }, [seen]), a = base && advise({ ...base, step: 'query', sql: later });
  return <section className="band follow" id="follow" ref={box}>
    <div className="follow-text"><h2>It reads along while you type</h2><p>This query is half finished. Keep typing, or press a fix, and watch the advice change. This part needs no AI.</p></div>
    <div className="follow-demo"><textarea aria-label="Try editing this SQL" spellCheck={false} value={sql} onChange={(e) => setSql(e.target.value)} />
      <div className="bubble" aria-live="polite">{a && <><p className="says" key={a.say}>{a.say}</p>{a.lead?.sql && <button type="button" className="btn small lead" onClick={() => setSql(a.lead!.sql!)}>{a.lead.button}</button>}{a.tips.slice(0, 2).map((t) => <div key={t.id} className="bubble-tip" data-level={t.level}><p>{t.text}</p>{t.sql && <button type="button" className="btn small" onClick={() => setSql(t.sql!)}>{t.button}</button>}</div>)}<ul aria-label="Questions it would suggest">{a.asks.slice(0, 3).map((q) => <li key={q}>{q}</li>)}</ul></>}</div></div>
  </section>;
}

function Own({ onClose, onFiles }: { onClose(): void; onFiles(f: Files, request: string): void }) {
  const [files, setFiles] = useState<Files>([]), [text, setText] = useState(''), [why, setWhy] = useState(''), [over, setOver] = useState(false);
  async function take(got: File[]) {
    setWhy(''); const bad = got.find((f) => !/\.(?:csv|tsv|txt)$/i.test(f.name));
    if (bad) return setWhy(`${bad.name} is not a CSV file. In Excel, choose Save as and pick CSV.`);
    if (got.reduce((n, f) => n + f.size, 0) > 40e6) return setWhy('Together these files are over 40 MB. Use a smaller export.');
    const read = await Promise.all(got.map(async (f) => ({ name: f.name, text: await f.text() }))); setFiles((x) => [...x.filter((y) => !read.some((r) => r.name === y.name)), ...read].slice(0, 12));
  }
  const open = () => { try { onFiles(files, text.trim()); } catch (e) { setWhy(e instanceof Error ? e.message : 'The files could not be read.'); } };
  return <Dialog title="Use your own data" onClose={onClose}><p>Export the tables you need as CSV files. If they share a column, such as customer_id, COMPASS links them.</p>
    <label className="drop" data-over={over} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}><Icon name="plus" size={24} /><strong>Drop CSV files here, or choose them</strong><span>They are read in this browser and not uploaded.</span><input type="file" multiple accept=".csv,.tsv,.txt" onChange={(e) => { const got = [...(e.target.files ?? [])]; e.target.value = ''; void take(got); }} /></label>
    {files.length > 0 && <ul className="files">{files.map((f) => <li key={f.name}>{f.name}<button type="button" className="round" aria-label={`Remove ${f.name}`} onClick={() => setFiles((x) => x.filter((y) => y !== f))}><Icon name="close" size={15} /></button></li>)}</ul>}
    <label className="stack">What were you asked to find out?<textarea className="grow" rows={3} value={text} placeholder="Paste the message, or write it in your own words" onChange={(e) => setText(e.target.value)} /></label>
    {why && <p className="alert" role="alert"><Icon name="warn" />{why}</p>}
    <div className="row end"><button type="button" className="btn solid" disabled={!files.length} onClick={open}>Open them</button></div></Dialog>;
}
