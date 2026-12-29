import { change, findings, read } from './findings.ts';
import { metricOf, spoken } from './model.ts';
import type { Item, Model, Report, Space } from './types.ts';

const low = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const done = (s: Space): Item[] => s.items.filter((i) => i.result?.rows.length);
/** What the user can say about how the work was done. */
export function limits(s: Space, m: Model): string[] {
  const b = s.brief, items = done(s), out: string[] = []; if (b) out.push(...b.unclear.filter((u) => !/needed/.test(u.question)).map((u) => u.assume.replace(/^I /, 'We ')));
  if (items.some((i) => /tends to be/.test(findings(i.result!, m, i.ask).map((f) => f.text).join()))) out.push('A pattern over time does not prove a cause. A small test would.');
  const left = items.flatMap((i) => i.checks?.filter((c) => c.ok === false).map((c) => `${i.ask.title} ${c.text}`) ?? []); out.push(...left); const avoid = m.tables.filter((t) => t.avoid && !s.items.some((i) => i.sql.includes(t.name))); if (avoid.length) out.push(`We did not use ${avoid.map((t) => t.name).join(' or ')}. ${avoid[0].avoid}`);
  return [...new Set(out)];
}
export function actions(s: Space, m: Model): string[] {
  const b = s.brief, items = done(s); if (!b) return []; const moved = new Set(items.flatMap((i) => i.ask.metrics)), out: string[] = [];
  const bad = (id: string) => items.some((i) => i.result!.rows.length === 1 && read(i.result!, m).measures.some((x) => x.metric?.id === id && x.before !== undefined && (() => { const c = change(i.result!.rows[0][x.at], i.result!.rows[0][x.before!], x.format); return !!c && c.way !== 'same' && x.metric!.good !== 'none' && x.metric!.good !== c.way; })()));
  for (const id of [...b.suspects, ...b.related, b.metric]) { const x = metricOf(m, id); if (x.act && moved.has(id) && (bad(id) || (b.compare === 'none' && id === b.metric))) out.push(x.act); }
  return [...new Set(out)].slice(0, 3);
}
/** A first draft. Every number in it comes from a query the user ran. */
export function draft(s: Space, m: Model, audience: Report['audience'] = 'leaders'): Report {
  const items = done(s), all = items.map((i) => ({ i, f: findings(i.result!, m, i.ask) })), b = s.brief, main = b ? metricOf(m, b.metric).name : 'Results', first = all[0]?.f ?? [];
  const keep = audience === 'leaders' ? 2 : 4, place = b?.filters.map(spoken).join(' and ');
  const cause = all.slice(1).flatMap((x) => x.f).filter((f) => f.about !== 'time' && f.weight >= 8)[0];
  const summary = [first[0]?.text, first.find((f) => f.about === 'link')?.text ?? first[1]?.text, cause && cause !== first[0] ? cause.text : ''].filter(Boolean).join(' ');
  return {
    title: `${main}${place ? ` in ${place}` : ''}${b ? `, ${/^(?:The|This|All|Since)/.test(b.period.label) ? low(b.period.label) : b.period.label}` : ''}`, summary, audience,
    points: all.map(({ i, f }) => ({ item: i.ask.id, heading: heading(i, f, m), text: f.slice(0, keep).map((x) => x.text).filter((t) => t !== `${heading(i, f, m)}.`).join(' ') })), actions: actions(s, m), limits: limits(s, m),
  };
}
/** A heading that says what was found, not what was measured. */
function heading(i: Item, f: ReturnType<typeof findings>, m: Model): string {
  const top = f[0]; if (!top) return i.ask.title; let t = top.text; const x = metricOf(m, i.ask.metrics[0]).name;
  const one = /^(.+?) (?:was|were) (.+?), (up|down) ([\d.]+(?:%| points))/.exec(t); if (one) return `${one[1]} went ${one[3]} ${one[4]}`; const mover = /^(.+?) changed the most (in|for) (.+?): (up|down) ([\d.]+(?:%| points))/.exec(t); if (mover) return `${mover[1]} ${mover[2]} ${mover[3]} went ${mover[4]} ${mover[5]}`;
  const high = /^(.+?) has the highest (.+?) at (\S+?)[.,]?(?: |$)/.exec(t); if (high) return `${high[1]} has the highest ${high[2]}`; const time = /was highest in (.+?) at/.exec(t); if (time) return `${x} peaked in ${time[1]}`; t = t.split('. ')[0]; return t.length < 90 ? t.replace(/\.$/, '') : i.ask.title;
}
export function toHtml(r: Report, body: (item: string) => string, by: string, date: string): string {
  const e = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${e(r.title)}</title><style>body{font:16px/1.6 system-ui,sans-serif;color:#14284b;max-width:760px;margin:48px auto;padding:0 20px}h1{font-size:34px;line-height:1.2}h2{font-size:21px;margin:36px 0 6px}svg{max-width:100%;height:auto}.lead{font-size:19px}table{border-collapse:collapse}td,th{padding:6px 12px;border-bottom:1px solid #c9d6e4;text-align:left}footer{margin-top:48px;color:#55657f;font-size:14px}</style></head><body><h1>${e(r.title)}</h1><p class="lead">${e(r.summary)}</p>${r.points.map((p) => `<h2>${e(p.heading)}</h2><p>${e(p.text)}</p>${body(p.item)}`).join('')}${r.actions.length ? `<h2>What to do next</h2><ul>${r.actions.map((a) => `<li>${e(a)}</li>`).join('')}</ul>` : ''}${r.limits.length ? `<h2>How we worked it out</h2><ul>${r.limits.map((a) => `<li>${e(a)}</li>`).join('')}</ul>` : ''}<footer>${e(by)}, ${e(date)}</footer></body></html>`;
}
