import { needed } from '../../engine/advise.ts';
import { toSql } from '../../engine/ask.ts';
import { toAsks, toBrief } from '../../engine/brief.ts';
import { shapes, verify } from '../../engine/findings.ts';
import { review } from '../../engine/sql.ts';
import type { Ask, Item, Model, Note, Space, StepId } from '../../engine/types.ts';
import type { Db } from './db-core.ts';

export const note = (step: StepId, text: string, kind: Note['kind'] = 'did'): Note => ({ at: new Date().toISOString(), step, text, kind });
export const fresh = (name: string, source: Space['source'], request = ''): Space => ({ id: crypto.randomUUID?.() ?? String(Date.now() + Math.random()), name, source, request, picks: [], items: [], now: '', notes: [], step: 'request', made: new Date().toISOString(), practice: [] });
export const item = (ask: Ask): Item => ({ ask, sql: '', edited: false, pinned: true });
export function readRequest(s: Space, m: Model): Space { const brief = toBrief(s.request, m), items = toAsks(s.request, brief, m).map(item), next: Space = { ...s, brief, items, now: items[0]?.ask.id ?? '', report: undefined, practice: [] }; next.picks = needed(next, m); next.notes = [...s.notes, note('request', `Read the request. ${brief.goal}`), ...brief.unclear.map((u) => note('request', `${u.question} ${u.assume}`, 'decided'))]; return next; }
/** Run one question and check the result in more than one way. */
export async function runItem(i: Item, sql: string, m: Model, db: Db): Promise<Item> {
  const result = await db.run(sql), problems = review(sql, m, i.ask).filter((t) => t.level === 'fix').map((t) => t.text), total = i.ask.by.length ? await db.run(toSql(m, { ...i.ask, by: [], compare: 'none', top: undefined })).catch(() => undefined) : undefined, options = shapes(result, m);
  return { ...i, sql, edited: sql.trim() !== toSql(m, i.ask).trim(), result, error: undefined, checks: verify({ ask: i.ask, sql }, result, m, problems, total), shape: options.some((o) => o.shape === i.shape) ? i.shape : options[0].shape, ran: new Date().toISOString() };
}
