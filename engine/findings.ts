import { column } from './ask.ts';
import { dimOf, spoken } from './model.ts';
import type { Ask, Cell, Check, Format, Item, Metric, Model, Result, Shape } from './types.ts';

export type Measure = { at: number; before?: number; name: string; format: Format; metric?: Metric };
/** What each column of a result means. */
export type Meaning = { keys: { at: number; name: string }[]; measures: Measure[]; time: boolean };
const words = (s: string) => s.replace(/_/g, ' '), up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), num = (v: Cell) => (typeof v === 'number' ? v : null);
const guess = (c: string): Format => (/pct|percent|rate|margin|share/i.test(c) ? 'percent' : /revenue|sales|profit|cost|amount|price|refund|spend|value|money|total_paid/i.test(c) ? 'money' : 'number');

export function read(r: Result, m: Model): Meaning {
  const keys: Meaning['keys'] = [], measures: Measure[] = [];
  r.columns.forEach((c, at) => {
    const numeric = r.rows.some((x) => typeof x[at] === 'number') && r.rows.every((x) => x[at] === null || typeof x[at] === 'number'), low = c.toLowerCase();
    if (!numeric || /(?:^|_)id$|^year$/.test(low)) { keys.push({ at, name: dimOf(m, low)?.name ?? (low === 'month' ? 'Month' : up(words(c))) }); return; }
    const base = low.replace(/_before$/, ''), metric = m.metrics.find((x) => column(x).toLowerCase() === base || x.id === base);
    if (low.endsWith('_before')) { const mate = measures.find((x) => r.columns[x.at].toLowerCase() === base); if (mate) { mate.before = at; return; } }
    measures.push({ at, name: metric?.name ?? up(words(c)), format: metric?.format ?? guess(c), metric });
  });
  const first = keys[0], time = !!first && r.rows.length > 1 && r.rows.every((x) => /^\d{4}-\d\d(?:-\d\d)?$/.test(String(x[first.at])));
  return { keys, measures, time };
}
const MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const label = (v: Cell) => { if (v === null) return 'Not given'; const s = String(v), d = /^(\d{4})-(\d\d)(?:-(\d\d))?$/.exec(s); return d ? `${d[3] ? `${+d[3]} ` : ''}${MONTH[+d[2] - 1]} ${d[1]}` : s; };
export function show(v: Cell | undefined, f: Format, short = false): string {
  if (v === null || v === undefined || typeof v !== 'number' || !Number.isFinite(v)) return 'none'; const a = Math.abs(v), sign = v < 0 ? '-' : '';
  if (f === 'percent') return `${sign}${a.toFixed(1)}%`; const money = f === 'money' ? '$' : '';
  if (short && a >= 10_000) return `${sign}${money}${a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : `${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`}`;
  return `${sign}${money}${a.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 || Number.isInteger(a) ? 0 : 2, minimumFractionDigits: f === 'money' && a < 1000 && !Number.isInteger(a) ? 2 : 0 })}`;
}
/** "down 17%", or "up 15.4 points" when the measure is already a percentage. */
export function change(now: Cell, before: Cell, f: Format): { text: string; size: number; way: 'up' | 'down' | 'same' } | null {
  const a = num(now), b = num(before); if (a === null || b === null || (b === 0 && f !== 'percent')) return null; const d = a - b, size = f === 'percent' ? d : (d / Math.abs(b)) * 100, way = Math.abs(size) < (f === 'percent' ? 0.05 : 0.5) ? 'same' : d > 0 ? 'up' : 'down', n = Math.abs(size);
  return { size, way, text: way === 'same' ? 'about the same' : f === 'percent' ? `${way} ${n.toFixed(1)} points` : `${way} ${n >= 10 ? Math.round(n) : n.toFixed(1)}%` };
}
export const plural = (s: string) => (/(?:s|sold|returned)$/i.test(s) || /that were late$/.test(s) ? 'were' : 'was');
export type Finding = { text: string; weight: number; about: 'total' | 'group' | 'time' | 'link'; good?: boolean };
const where = (ask?: Ask) => (ask?.filters.length ? ` in ${ask.filters.map(spoken).join(' and ')}` : '');
const than = (ask?: Ask) => (ask?.compare === 'year' ? 'a year earlier' : 'in the period before');
const isGood = (x: Measure, way: string) => (x.metric?.good === 'none' || !x.metric || way === 'same' ? undefined : x.metric.good === way);

/** One worked-out line for each group, so an answer can compare groups without doing sums. */
export function groupLines(r: Result, m: Model, ask?: Ask, hidden = new Set<string>()): string[] {
  const { keys, measures, time } = read(r, m); if (!keys.length || time || keys.some((k) => hidden.has(r.columns[k.at].toLowerCase()))) return [];
  return r.rows.slice(0, 8).map((row) => { const who = `${keys.map((k) => spoken({ dim: '', value: label(row[k.at]) })).join(', ')}${where(ask)}`; return measures.filter((x) => !hidden.has(r.columns[x.at].toLowerCase())).map((x) => { const d = x.before === undefined ? null : change(row[x.at], row[x.before], x.format); return `${x.name} for ${who} was ${show(row[x.at], x.format)}${d ? `, ${d.text} ${d.way === 'same' ? 'as' : 'from'} ${show(row[x.before!], x.format)} ${than(ask)}` : ''}.`; }).join(' '); });
}
/** The plain facts in a result. Every number in them comes from the rows. */
export function findings(r: Result, m: Model, ask?: Ask): Finding[] {
  const { keys, measures, time } = read(r, m), out: Finding[] = [], key = keys[0], x = measures[0]; if (!r.rows.length || !x) return out;
  const v = (row: Cell[], q: Measure) => num(row[q.at]), was = (row: Cell[], q: Measure) => (q.before === undefined ? null : num(row[q.before]));
  if (r.rows.length === 1 && !(key && !measures.length)) {
    measures.forEach((q, i) => { const c = change(r.rows[0][q.at], was(r.rows[0], q), q.format); out.push({ text: `${q.name}${i ? '' : where(ask)} ${plural(q.name)} ${show(v(r.rows[0], q), q.format)}${c ? `, ${c.text}${c.way === 'same' ? ' as' : ' from'} ${show(was(r.rows[0], q), q.format)} ${than(ask)}` : ''}.`, weight: 10 - i, about: 'total', good: c ? isGood(q, c.way) : undefined }); });
    const [a, b] = measures.map((q) => change(r.rows[0][q.at], was(r.rows[0], q), q.format)); if (a && b && a.way !== b.way && a.way !== 'same' && b.way !== 'same' && measures[1].format === 'money') out.push({ text: `${measures[0].name} went ${a.way} while ${measures[1].name.toLowerCase()} went ${b.way}, so selling less is not the reason.`, weight: x.metric?.id === 'profit' && b.way === 'up' ? 9.5 : 0, about: 'link' });
    return out.filter((f) => f.weight > 0).sort((a1, b1) => b1.weight - a1.weight);
  }
  if (!key) return out; const name = (row: Cell[]) => label(row[key.at]), base = measures.find((q) => q.metric && q.metric.id === x.metric?.ratio?.[1]), all = r.rows.filter((row) => v(row, x) !== null), whole = base ? all.reduce((s, row) => s + (v(row, base) ?? 0), 0) : 0, rows = base ? all.filter((row) => (v(row, base) ?? 0) >= whole * 0.03) : all, few = all.length - rows.length; if (!rows.length) return out;
  if (time && keys.length > 1) {
    const names = [...new Set(rows.map((row) => label(row[keys[1].at])))], months = [...new Set(rows.map((row) => row[key.at]))]; if (names.length === 2) { const at = (mo: Cell, g: string) => { const row = rows.find((q) => q[key.at] === mo && label(q[keys[1].at]) === g); return row ? v(row, x) : null; }, both = months.filter((mo) => at(mo, names[0]) !== null && at(mo, names[1]) !== null), wins = both.filter((mo) => at(mo, names[0])! > at(mo, names[1])!).length, lead = wins * 2 >= both.length ? 0 : 1, k = lead ? both.length - wins : wins; out.push({ text: `${names[lead]} was ahead of ${names[1 - lead]} on ${x.name.toLowerCase()} in ${k === both.length ? `all ${k}` : `${k} of ${both.length}`} months.`, weight: 8, about: 'time' }); }
    return out;
  }
  if (time) {
    const best = rows.reduce((a, b) => (v(b, x)! > v(a, x)! ? b : a)), worst = rows.reduce((a, b) => (v(b, x)! < v(a, x)! ? b : a));
    out.push({ text: `${x.name}${where(ask)} was highest in ${name(best)} at ${show(v(best, x), x.format)}, and lowest in ${name(worst)} at ${show(v(worst, x), x.format)}.`, weight: 7, about: 'time' });
    if (rows.length >= 6) { const k = 3, avg = (a: Cell[][]) => a.reduce((s, row) => s + v(row, x)!, 0) / a.length, a = avg(rows.slice(-2 * k, -k)), b = avg(rows.slice(-k)), c = change(b, a, x.format); if (c) out.push({ text: `The last three months averaged ${show(Math.round(b * 100) / 100, x.format)} a month, ${c.text}${c.way === 'same' ? ' as' : ' from'} ${show(Math.round(a * 100) / 100, x.format)} in the three months before.`, weight: 6, about: 'time', good: isGood(x, c.way) }); }
    const y = measures[1]; if (y && rows.length > 8) { const both = rows.filter((row) => v(row, y) !== null), mean = (q: Measure) => both.reduce((s, row) => s + v(row, q)!, 0) / both.length, mx = mean(x), my = mean(y); let sxy = 0, sxx = 0, syy = 0; for (const row of both) { const p = v(row, x)! - mx, q = v(row, y)! - my; sxy += p * q; sxx += p * p; syy += q * q; } const c = sxy / Math.sqrt(sxx * syy || 1); if (Math.abs(c) > 0.5) out.push({ text: `${x.name} tends to be ${c > 0 ? 'higher' : 'lower'} in months when ${y.name.toLowerCase()} is higher. This shows a pattern, not a cause.`, weight: 6.5, about: 'link' }); }
    return out.sort((a, b) => b.weight - a.weight);
  }
  const adds = !!x.metric?.fact && x.metric.how === 'sum' && !r.more && !ask?.top, sum = rows.reduce((s, row) => s + v(row, x)!, 0), sorted = [...rows].sort((a, b) => v(b, x)! - v(a, x)!), top = sorted[0], low = sorted.at(-1)!;
  if (rows.length > 1) out.push({ text: `${name(top)} has the highest ${x.name.toLowerCase()}${where(ask)} at ${show(v(top, x), x.format)}${adds && sum > 0 && v(low, x)! >= 0 ? `, ${Math.round((v(top, x)! / sum) * 100)}% of the total` : ''}. ${name(low)} has the lowest at ${show(v(low, x), x.format)}.`, weight: x.metric?.ratio && v(low, x)! > 0 && v(top, x)! / v(low, x)! >= 3 ? 9.2 : x.before === undefined ? 8 : 5, about: 'group' });
  if (rows.length > 1 && x.before === undefined && !adds && v(low, x)! > 0 && v(top, x)! / v(low, x)! >= 1.8 && rows.length <= 8) out.push({ text: `${name(top)} is ${(v(top, x)! / v(low, x)!).toFixed(1)} times ${name(low)}.`, weight: 7.5, about: 'group' });
  if (x.before !== undefined) {
    const moved = rows.filter((row) => was(row, x) !== null).map((row) => ({ row, d: v(row, x)! - was(row, x)! })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)), big = moved[0], total = moved.reduce((s, q) => s + q.d, 0);
    if (big) { const c = change(v(big.row, x), was(big.row, x), x.format); if (c && c.way !== 'same' && big.row === top) { const lead = out.find((f) => / has the highest /.test(f.text)); if (lead) lead.weight = 5; } if (c && c.way !== 'same') out.push({ text: `${x.name} changed the most ${key.name === 'Region' ? `in ${spoken({ dim: '', value: name(big.row) })}` : `for ${name(big.row)}`}: ${c.text}, from ${show(was(big.row, x), x.format)} to ${show(v(big.row, x), x.format)}.`, weight: 9, about: 'group', good: isGood(x, c.way) }); if (adds && Math.sign(total) === Math.sign(big.d) && Math.abs(total) > 0 && moved.length > 1) { const p = Math.round((big.d / total) * 100); out.push({ text: p > 100 ? `That is more than the whole ${total < 0 ? 'fall' : 'rise'} of ${show(Math.abs(total), x.format)}, because others moved the other way.` : `That is ${p}% of the whole ${total < 0 ? 'fall' : 'rise'} of ${show(Math.abs(total), x.format)}.`, weight: 8.5, about: 'group' }); } }
  }
  if (few) out.push({ text: `${few === 1 ? 'One small group is' : `${few} small groups are`} left out of this comparison, because a few sales can swing the rate.`, weight: 1, about: 'group' });
  if (rows.length === 2) for (const q of measures.slice(1, 4)) if (q.before === undefined) out.push({ text: `${q.name} ${plural(q.name)} ${show(v(rows[0], q), q.format)} for ${name(rows[0])} and ${show(v(rows[1], q), q.format)} for ${name(rows[1])}.`, weight: 7.4 - measures.indexOf(q) / 10, about: 'link' });
  const y = measures.find((q, i) => i > 0 && q !== base && q.before !== undefined); if (y) { const c = [...rows].map((row) => ({ row, c: change(v(row, y), was(row, y), y.format) })).filter((q) => q.c).sort((a, b) => Math.abs(b.c!.size) - Math.abs(a.c!.size))[0]; if (c?.c && c.c.way !== 'same') out.push({ text: `${y.name} moved most ${key.name === 'Region' ? `in ${spoken({ dim: '', value: name(c.row) })}` : `for ${name(c.row)}`}: ${c.c.text}, from ${show(was(c.row, y), y.format)} to ${show(v(c.row, y), y.format)}.`, weight: 7, about: 'link', good: isGood(y, c.c.way) }); }
  return out.sort((a, b) => b.weight - a.weight);
}
export const SHAPES: Record<Shape, { name: string; good: string }> = {
  number: { name: 'Big numbers', good: 'one result that everyone should remember' }, line: { name: 'Line', good: 'change over time' }, bar: { name: 'Bars', good: 'comparing groups' }, change: { name: 'Before and after', good: 'showing which group moved, and which way' },
  dots: { name: 'Dots', good: 'seeing whether two measures move together' }, grid: { name: 'Heat grid', good: 'two groupings at once' }, table: { name: 'Table', good: 'looking up exact numbers' },
};
/** The charts that fit a result, best first, and why. */
export function shapes(r: Result, m: Model): { shape: Shape; why: string }[] {
  const { keys, measures, time } = read(r, m), n = r.rows.length, out: { shape: Shape; why: string }[] = []; const add = (shape: Shape, why: string) => { if (!out.some((o) => o.shape === shape)) out.push({ shape, why }); };
  if (n && measures.length) {
    if (n === 1) add('number', 'There is one row, so the numbers can speak for themselves.');
    else if (time) { add('line', 'The rows are months, and a line shows the direction at a glance.'); if (n <= 24) add('bar', 'Works when each month matters more than the direction.'); }
    else if (keys.length >= 2 && n > 3) add('grid', 'There are two groupings, and color shows where the high values are.');
    else if (keys.length) { if (measures[0].before !== undefined && n <= 16) add('change', 'You have two periods, and the length of each line shows how far a group moved.'); if (n <= 30) add('bar', n > 1 ? 'Bars are the easiest way to compare groups.' : 'One group.'); }
    if (n > 3 && measures.length > 1 && !time) add('dots', 'Shows whether groups that are high on one measure are also high on the other.');
  }
  add('table', 'Best when people need exact numbers.'); return out;
}
/** Checks after a query ran. `total` is the same measure worked out on its own, without any split. */
export function verify(item: Pick<Item, 'ask' | 'sql'>, r: Result, m: Model, problems: string[], total?: Result): Check[] {
  const { keys, measures } = read(r, m), { ask, sql } = item, out: Check[] = [];
  if (!r.rows.length) return [{ ok: false, text: 'No rows came back. Check the filters and the dates.' }];
  out.push(problems.length ? { ok: false, text: problems[0] } : { ok: true, text: 'Every table and column exists, and no row is counted twice.' });
  for (const rule of m.rules) if (new RegExp(`\\b${rule.table}\\b`, 'i').test(sql)) { const ok = new RegExp(`\\b${rule.column}\\b`, 'i').test(sql); out.push({ ok, text: ok ? 'Test and cancelled orders are left out.' : 'Test and cancelled orders may be counted.' }); }
  if (m.date) { const dates = [...sql.matchAll(/'(\d{4}-\d\d-\d\d)'/g)].map((x) => x[1]), ok = dates.includes(ask.period.from) && dates.includes(ask.period.to); out.push({ ok: ok || null, text: ok ? `The dates match the question: ${ask.period.label}.` : 'The dates are not the ones in the question.' }); }
  if (keys.length) { const seen = new Set(r.rows.map((x) => keys.map((k) => x[k.at]).join('\u0000'))); if (seen.size < r.rows.length) out.push({ ok: false, text: 'Some groups appear more than once. Check the GROUP BY.' }); const empty = r.rows.filter((x) => keys.some((k) => x[k.at] === null)).length; if (empty) out.push({ ok: null, text: `${empty === 1 ? 'One group has' : `${empty} groups have`} no name, because the data is missing there.` }); }
  const x = measures[0]; if (total?.rows.length && x?.metric?.how === 'sum' && x.metric.fact && !ask.top && !r.more) { const t = read(total, m).measures.find((q) => q.metric === x.metric); if (t) { const a = r.rows.reduce((s, row) => s + (num(row[x.at]) ?? 0), 0), b = num(total.rows[0][t.at]) ?? 0, ok = Math.abs(a - b) <= Math.max(r.rows.length, Math.abs(b) * 0.001); out.push({ ok, text: ok ? `The parts add up to the total of ${show(b, x.format)}.` : `The parts add up to ${show(Math.round(a), x.format)}, but the total is ${show(b, x.format)}.` }); } }
  if (r.more) out.push({ ok: null, text: 'Only the first 1,000 rows are shown.' });
  return out;
}
export const numbersIn = (s: string) => [...s.replace(/\b(?:19|20)\d\d\b/g, ' ').matchAll(/-?\$?\d[\d,]*(?:\.\d+)?\s*(?:%|[KM]\b|points)?/g)].map((x) => x[0].trim()).filter((x) => /\d/.test(x));
const value = (s: string) => { const n = Math.abs(parseFloat(s.replace(/[$,\s]/g, ''))); return /M\b/.test(s) ? n * 1e6 : /K\b/.test(s) ? n * 1e3 : n; };
/** Numbers in a text that cannot be found in, or worked out from, the results. */
export function unknownNumbers(text: string, items: Item[], m: Model): string[] {
  const known: number[] = []; for (const i of items) if (i.result) { for (const row of i.result.rows) for (const c of row) if (typeof c === 'number') known.push(Math.abs(c)); for (const f of findings(i.result, m, i.ask)) known.push(...numbersIn(f.text).map(value)); }
  return [...new Set(numbersIn(text))].filter((s) => { const n = value(s); if (Number.isInteger(n) && n <= 12 && !/[$%]/.test(s)) return false; return !known.some((k) => Math.abs(k - n) <= Math.max(0.051, /K|M/.test(s) ? k * 0.02 : k * 0.005)); });
}
