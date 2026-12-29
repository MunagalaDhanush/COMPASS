import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { advise, memory, reply, type Now, type Reply } from '../../engine/advise.ts';
import { assist, FREE_PLAN, type Health } from '../lib/api.ts';
import { contextFor } from '../lib/context.ts';
import type { StepId } from '../../engine/types.ts';
import { CopyButton, Grow, Icon } from './ui.tsx';

const Figure = lazy(() => import('../vendor/particle-agent/ParticleAgent.tsx').then((m) => ({ default: m.ParticleAgent })));
const DRAWS = (() => { try { const gl = document.createElement('canvas').getContext('webgl'); gl?.getExtension('WEBGL_lose_context')?.loseContext(); return !!gl; } catch { return false; } })();
type Entry = { q: string; a?: Reply; ai?: boolean; note?: string };
const NAMES: Record<string, string> = { request: 'Request', data: 'Data', query: 'Query', visualize: 'Visualize', report: 'Report', present: 'Present' };

/** The companion. It reads the work as it changes, speaks up when something matters, and answers from the work itself. */
export function Companion({ now, health, leaving, onSql, onStep, onClose }: { now: Now; health: Health; leaving: boolean; onSql?(sql: string): void; onStep(s: StepId): void; onClose(): void }) {
  const calm = useDeferredValue(now), advice = useMemo(() => advise(calm), [calm]), [log, setLog] = useState<Entry[]>([]), [text, setText] = useState(''), [busy, setBusy] = useState(false), [talk, setTalk] = useState(false), [fresh, setFresh] = useState(true), end = useRef<HTMLDivElement>(null), [spoken, setSpoken] = useState(advice.say);
  useEffect(() => { const t = setTimeout(() => setSpoken(advice.say), 450); return () => clearTimeout(t); }, [advice.say]);
  useEffect(() => { setTalk(true); const t = setTimeout(() => setTalk(false), 2000); return () => clearTimeout(t); }, [spoken, log.length]);
  useEffect(() => { const t = setTimeout(() => setFresh(false), 1000); return () => clearTimeout(t); }, []);
  useEffect(() => { setLog([]); }, [now.step, now.space?.id]);
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [log.length, busy]);
  async function ask(raw: string) {
    const q = raw.trim().slice(0, 400); if (q.length < 2 || busy) return; setText(''); const mine = reply(q, now), put = (e: Entry) => setLog((l) => [...l, e]);
    if (!health.ai || (mine.sure && (!mine.loose || advice.asks.includes(q)))) return put({ q, a: mine });
    setBusy(true); setLog((l) => [...l, { q }]);
    const last = (e: Entry) => setLog((l) => [...l.slice(0, -1), e]);
    try { const a = await assist({ question: q, step: now.step, facts: contextFor(now), history: log.filter((e) => e.a).slice(-3).map((e) => ({ question: e.q.slice(0, 400), answer: e.a!.text.join(' ').slice(0, 1500) })) }); last(a.parts.length ? { q, ai: true, a: { text: a.parts.map((p) => p.text), sure: true } } : { q, a: { text: ['Your work does not answer that yet.', ...(a.next[0] ? [`You could ask: ${a.next[0]}`] : [])], sure: false } }); } catch (e) { last({ q, a: mine, note: e instanceof Error ? e.message : 'The AI did not answer.' }); } finally { setBusy(false); }
  }
  const kept = useMemo(() => (calm.space && calm.model && calm.step !== 'request' ? memory(calm.space, calm.model) : []), [calm.space, calm.model, calm.step]);
  const asked = new Set(log.map((e) => e.q)), asks = [...new Set(advice.asks)].filter((q) => !asked.has(q)).slice(0, 4), tips = advice.tips.slice(0, 3), mood = leaving || fresh ? 'streaming' : busy ? 'thinking' : text ? 'listening' : talk && advice.mood !== 'error' ? 'speaking' : advice.mood;
  return <aside className="companion" aria-label="Companion" data-leaving={leaving}>
    <div className="stage-top"><div className="agent" aria-hidden="true">{DRAWS && <Suspense fallback={null}><Figure state={mood} className="agent-root" /></Suspense>}{!DRAWS && <span className="orb large">{Array.from({ length: 60 }, (_, i) => <i key={i} style={{ ['--i' as string]: i }} />)}</span>}</div><span className="status"><i data-mood={advice.mood} />{busy ? 'Thinking' : now.step === 'home' ? 'Ready' : `Following ${NAMES[now.step]}`}</span><button type="button" className="round on-dark" aria-label="Send the companion away" onClick={onClose}><Icon name="close" /></button></div>
    <div className="talk" tabIndex={0} role="region" aria-label="What the companion says"><p className="says" aria-live="polite" key={spoken}>{spoken}</p>{advice.lead?.sql && onSql && <button type="button" className="btn small" onClick={() => onSql(advice.lead!.sql!)}>{advice.lead.button}</button>}
      {tips.length > 0 && <ul className="tips">{tips.map((t) => <li key={t.id} data-level={t.level}><Icon name={t.level === 'idea' ? 'plus' : 'warn'} size={16} /><div><strong>{t.text}</strong>{t.why && <span>{t.why}</span>}{t.sql && onSql && <button type="button" className="btn small" onClick={() => onSql(t.sql!)}>{t.button}</button>}</div></li>)}</ul>}
      {!tips.length && !log.length && kept.length > 0 && <section className="keep"><h3>What I am keeping in mind</h3><ul>{kept.map((k) => <li key={k}>{k}</li>)}</ul></section>}
      <div role="log" aria-live="polite" className="log">{log.map((e, i) => <div key={i} className="turn"><p className="asked">{e.q}</p>{e.note && <p className="soft">{e.note}</p>}{e.a && <div className="answer">{e.a.text.map((x, k) => <p key={k}>{x}</p>)}{e.a.code && <pre tabIndex={0}>{e.a.code}</pre>}{e.a.sql && <pre tabIndex={0}>{e.a.sql}</pre>}<div className="row">{e.a.sql && onSql && <button type="button" className="btn small" onClick={() => onSql(e.a!.sql!)}>{e.a.button ?? 'Use it'}</button>}{(e.a.code ?? e.a.sql) && <CopyButton text={(e.a.code ?? e.a.sql)!} />}{e.a.go && e.a.go !== now.step && <button type="button" className="btn small" onClick={() => onStep(e.a!.go!)}>Go to {NAMES[e.a.go]}</button>}</div>{e.ai && <p className="soft">Written by AI from your work. Each statement was matched to its source.</p>}</div>}</div>)}{busy && <p className="soft">Reading your work</p>}<div ref={end} /></div>
    </div>
    <div className="ask">{asks.length > 0 && <ul aria-label="Questions you may want to ask now">{asks.map((q) => <li key={q}><button type="button" onClick={() => void ask(q)}>{q}</button></li>)}</ul>}
      <form onSubmit={(e) => { e.preventDefault(); void ask(text); }}><Grow label="Ask the companion" placeholder="Ask about this step" value={text} onChange={setText} onEnter={() => void ask(text)} /><button className="btn solid" disabled={busy || text.trim().length < 2}>Ask</button></form>
      <p className="fine">{health.ai ? `Other questions go to ${health.model}, with table names and your results. ${health.free ? FREE_PLAN : ''}` : 'Answers come from your own work. Nothing leaves this browser.'}</p></div>
  </aside>;
}
