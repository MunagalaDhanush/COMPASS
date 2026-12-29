import { earlier } from './ask.ts';
import { bases, dateOf, dimOf, metricOf, splits, spoken } from './model.ts';
import type { Ask, Brief, Filter, Metric, Model, Period } from './types.ts';

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const has = (text: string, w: string) => new RegExp(`(?:^|[^\\p{L}\\p{N}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[^\\p{L}\\p{N}])`, 'iu').exec(text);
const iso = (y: number, m: number) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Reads the period out of a sentence. Dates are counted from the last day of data, not from today. */
export function readPeriod(text: string, m: Model): { period: Period; found: boolean } {
  const t = text.toLowerCase(), last = new Date(Date.parse(m.today) - 86_400_000), y = last.getUTCFullYear(), mo = last.getUTCMonth(), whole = m.today.endsWith('-01') ? mo + 1 : mo, q = Math.floor(whole / 3), found = true;
  const quarter = (year: number, n: number): Period => ({ label: `${MONTHS[((n % 4) + 4) % 4 * 3].slice(0, 3).replace(/^./, (c) => c.toUpperCase())} to ${cap(MONTHS[((n % 4) + 4) % 4 * 3 + 2].slice(0, 3))} ${year + Math.floor(n / 4)}`, from: iso(year, n * 3), to: iso(year, n * 3 + 3) });
  const n = /\b(?:last|past|previous)\s+(\d+|two|three|six|nine|twelve)\s+(month|quarter|year|week|day)s?\b/.exec(t);
  if (n) { const k = Number(n[1]) || { two: 2, three: 3, six: 6, nine: 9, twelve: 12 }[n[1]]!, size = { month: 1, quarter: 3, year: 12 }[n[2]]; if (size) return { period: { label: `The last ${k * size} months`, from: iso(y, whole - k * size), to: iso(y, whole) }, found }; const days = k * (n[2] === 'week' ? 7 : 1); return { period: { label: `The last ${days} days`, from: new Date(Date.parse(m.today) - days * 86_400_000).toISOString().slice(0, 10), to: m.today }, found }; }
  const asked = /\bq([1-4])\b(?:\s*(?:of\s*)?(20\d\d))?/.exec(t); if (asked) { const k = +asked[1] - 1; return { period: quarter(asked[2] ? +asked[2] : k < q ? y : y - 1, k), found }; }
  if (/\b(?:last|previous|past) quarter\b/.test(t)) return { period: quarter(y, q - 1), found };
  if (/\bthis quarter\b/.test(t)) return { period: { ...quarter(y, Math.floor(mo / 3)), to: m.today, label: 'This quarter so far' }, found };
  if (/\blast month\b/.test(t)) return { period: { label: `${cap(MONTHS[(whole + 11) % 12])} ${whole ? y : y - 1}`, from: iso(y, whole - 1), to: iso(y, whole) }, found };
  if (/\b(?:last|previous) year\b/.test(t)) return { period: { label: String(y - 1), from: iso(y - 1, 0), to: iso(y, 0) }, found };
  if (/\b(?:this year|year to date|ytd|so far)\b/.test(t)) return { period: { label: `${y} so far`, from: iso(y, 0), to: m.today }, found };
  const month = MONTHS.findIndex((x) => x !== 'may' && x !== 'march' ? has(t, x) : new RegExp(`\\b(?:in|for|since|of|during|last) ${x}\\b`).test(t)); if (month >= 0) { const yy = Number(new RegExp(`${MONTHS[month]}\\s+(20\\d\\d)`).exec(t)?.[1]) || (month < whole ? y : y - 1); if (new RegExp(`\\bsince ${MONTHS[month]}`).test(t)) return { period: { label: `Since ${cap(MONTHS[month])} ${yy}`, from: iso(yy, month), to: m.today }, found }; return { period: { label: `${cap(MONTHS[month])} ${yy}`, from: iso(yy, month), to: iso(yy, month + 1) }, found }; }
  const year = /\b(?:in|for|during)\s+(20\d\d)\b/.exec(t); if (year) return { period: { label: year[1], from: iso(+year[1], 0), to: iso(+year[1] + 1, 0) < m.today ? iso(+year[1] + 1, 0) : m.today }, found };
  const from = iso(y, whole - 12); return { period: { label: 'The last 12 months', from: from < m.first ? m.first : from, to: iso(y, whole) > m.first ? iso(y, whole) : m.today }, found: false };
}
/** Measures named in a text, in the order they appear. Longer names win over shorter ones inside them. */
export function readMetrics(text: string, m: Model): { metric: Metric; at: number }[] {
  const hits: { metric: Metric; at: number; end: number }[] = [];
  for (const metric of m.metrics) for (const w of [metric.name, ...metric.words]) { const f = has(text, w); if (f) hits.push({ metric, at: f.index, end: f.index + f[0].length }); }
  hits.sort((a, b) => b.end - b.at - (a.end - a.at) || a.at - b.at); const kept: typeof hits = [];
  for (const h of hits) if (!kept.some((k) => k.metric === h.metric || (h.at < k.end && k.at < h.end))) kept.push(h);
  return kept.sort((a, b) => a.at - b.at);
}
export const readFilters = (text: string, m: Model): Filter[] => m.dims.filter((d) => !m.metrics.some((x) => x.test === d.id)).flatMap((d) => (m.tables.find((t) => t.name === d.table)?.columns.find((c) => c.name === d.column)?.values ?? []).filter((v) => v.length > 2 && !/^(?:yes|no|other|none|new|all|and|the|test|taste|gifts?)$/i.test(v) && (has(text, v) || has(text, `${v}s`))).map((value) => ({ dim: d.id, value })));
export const readDims = (text: string, m: Model) => m.dims.filter((d) => d.words.some((w) => has(text, w)) || has(text, d.name));

const WHO: [RegExp, string][] = [[/\bboard\b/i, 'The board'], [/\b(?:leadership|executive|exec|leaders|ceo|coo|cfo)\b/i, 'The leadership team'], [/\bfinance\b/i, 'The finance team'], [/\b(?:marketing|budget)\b/i, 'The marketing team'], [/\b(?:support|operations|ops)\b/i, 'The operations team']];
/** Turn a message from management into a clear brief. Everything it had to assume is listed. */
export function toBrief(text: string, m: Model): Brief {
  const found = readMetrics(text, m), why = /\b(?:why|what is going on|what's going on|what happened|drop|dropp\w+|fell|fall\w*|down|off|declin\w+|lower|reason|explain|problem|keep going up|rising|increas\w+)\b/i.test(text);
  const guess = /\b(?:is it|are|is|because of|due to|to blame|maybe|could it be|blame)\b[^.?!]*/gi, doubts = [...text.matchAll(guess)].map((x) => [x.index, x.index + x[0].length]);
  const blamed = found.filter((f, i) => i > 0 && why && doubts.some(([a, b]) => f.at >= a && f.at <= b));
  const main = found.find((f) => !blamed.includes(f))?.metric ?? m.metrics.find((x) => x.id === 'revenue') ?? m.metrics[0], suspects = blamed.map((b) => b.metric.id).filter((id) => id !== main.id);
  const { period, found: dated } = readPeriod(text, m), values = readFilters(text, m), split = new Set(values.map((f) => f.dim).filter((d) => values.filter((v) => v.dim === d).length > 1));
  const versus = /\b(?:compare|versus|vs\.?|than|against|between)\b/i.test(text), filters = values.filter((f) => !split.has(f.dim) && !(versus && f.dim === 'segment') && splits(m, main.id, f.dim));
  const named = found.map((f) => f.metric.id).filter((id) => id !== main.id && !suspects.includes(id)), related = [...new Set([...named.filter((id) => !main.ratio?.includes(id)), ...(main.drivers ?? []), ...named])].filter((id) => id !== main.id && !suspects.includes(id)).slice(0, 4);
  const compare = earlier(m, { period, compare: 'year' }) ? 'year' as const : earlier(m, { period, compare: 'before' }) ? 'before' as const : 'none' as const;
  const due = /\b(?:by|on|for|before)\s+((?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|tomorrow|end of (?:day|week|month)))/i.exec(text)?.[1] ?? '';
  const unclear: Brief['unclear'] = [];
  if (!found.length) unclear.push({ question: 'Which number matters most?', assume: `I used ${main.name.toLowerCase()}, because the message names no measure.` });
  else if (main.id === 'profit') unclear.push({ question: 'Does profit include rent, pay and shipping?', assume: 'I counted revenue minus product cost, because the data holds no other costs.' });
  else if (main.id === 'return_rate') unclear.push({ question: 'Is a return counted on the day of the order or the day it came back?', assume: 'I used the day of the order, so returns match the sales they belong to.' });
  else if (main.id === 'customer_value') unclear.push({ question: 'Does “worth” mean revenue or profit?', assume: 'I used revenue per customer, and added margin next to it.' });
  if (!dated && m.date) unclear.push({ question: 'Which period should this cover?', assume: `I used ${period.label.toLowerCase()}.` });
  if (compare !== 'none') unclear.push({ question: 'What should it be compared with?', assume: compare === 'year' ? 'I used the same time a year earlier, so the season does not get in the way.' : 'I used the period before, because the data does not go back a full year.' });
  if (!due) unclear.push({ question: 'When is this needed?', assume: 'No date was given.' });
  const where = filters.map(spoken).join(' and ');
  const goal = split.size || (versus && values.length) ? `Compare ${main.name.toLowerCase()} between ${[...new Set(values.filter((v) => split.has(v.dim) || versus).map((v) => dimOf(m, v.dim)!.many))].join(' and ')}${where ? ` in ${where}` : ''}.` : why ? `Find out what is behind ${main.name.toLowerCase()}${where ? ` in ${where}` : ''}${suspects.length ? `, and whether ${suspects.map((s) => metricOf(m, s).name.toLowerCase()).join(' or ')} played a part` : ''}.` : `Show how ${main.name.toLowerCase()} is doing${where ? ` in ${where}` : ''}.`;
  return { goal, metric: main.id, related, period, compare, filters, ...(split.size ? { only: { dim: [...split][0], values: values.filter((v) => v.dim === [...split][0]).map((v) => v.value) } } : {}), audience: WHO.find(([r]) => r.test(text))?.[1] ?? 'Management', due: due.toLowerCase(), unclear, suspects };
}

/** The questions worth answering for a brief, at most five. */
export function toAsks(text: string, b: Brief, m: Model): Ask[] {
  const main = metricOf(m, b.metric), low = main.name.toLowerCase(), where = b.filters.map(spoken).join(' and '), at = where ? ` in ${where}` : '', asks: Ask[] = [];
  const fits = (id: string) => b.filters.every((f) => splits(m, id, f.dim)), base = { period: b.period, compare: b.compare, filters: b.filters };
  const add = (a: Omit<Ask, 'id' | keyof typeof base> & Partial<Ask>) => { if (asks.length < 5 && !asks.some((x) => x.metrics.join() === a.metrics.join() && x.by.join() === a.by.join())) asks.push({ ...base, ...a, id: `q${asks.length + 1}` }); };
  const extra = [...b.suspects, ...b.related].filter(fits), dimsFor = (id: string) => m.dims.filter((d) => splits(m, id, d.id) && !b.filters.some((f) => f.dim === d.id));
  const only = b.only && splits(m, main.id, b.only.dim) ? b.only : undefined;
  if (only) add({ title: `How do ${only.values.map((v) => v.toLowerCase()).join(' and ')} ${dimOf(m, only.dim)!.many} compare on ${low}?`, why: 'Puts the groups side by side, with the reasons behind the gap.', metrics: [main.id, ...extra.filter((x) => splits(m, x, only.dim))].slice(0, 4), by: [only.dim], only });
  else add({ title: `What happened to ${low}${at}?`, why: 'Start with the size of the change, so everyone agrees on the facts.', metrics: [main.id, ...(main.id === 'profit' ? ['revenue'] : []), ...extra].filter((x, i, a) => a.indexOf(x) === i).slice(0, 4), by: [] });
  const named = readDims(text, m).filter((d) => splits(m, main.id, d.id) && !b.filters.some((f) => f.dim === d.id) && d.id !== only?.dim);
  const pick = [...named, ...dimsFor(main.id)].filter((d, i, a) => a.indexOf(d) === i && (!['city', 'arrived', 'carrier', 'reason'].includes(d.id) || named.includes(d)) && d.id !== only?.dim);
  if (pick[0]) add({ title: `Which ${pick[0].many} stand out for ${low}${at}?`, why: 'Shows where the change comes from.', metrics: [main.id, ...(main.ratio && (m.tables.find((t) => t.name === pick[0].table)?.columns.find((c) => c.name === pick[0].column)?.distinct ?? 0) > 8 ? [main.ratio[1]] : [])], by: [pick[0].id], ...(only ? { only } : {}), ...((m.tables.find((t) => t.name === pick[0].table)?.columns.find((c) => c.name === pick[0].column)?.distinct ?? 0) > 15 ? { top: 15 } : {}) });
  for (const s of b.suspects.slice(0, 2)) { const x = metricOf(m, s); if (x.test && splits(m, main.id, x.test) && fits(main.id)) { add({ title: `Does ${low} change with ${x.name.toLowerCase().replace(/ rate$/, '')}?`, why: 'Tests the suspicion in the message.', metrics: [main.id], by: [x.test], compare: 'none' }); }
    const only = m.dims.find((d) => splits(m, s, d.id) && d.id !== x.test && d.table === bases(m, s)[0].fact), dim = only ?? dimsFor(s).find((d) => splits(m, main.id, d.id)); if (dim && fits(s)) add({ title: `Is ${x.name.toLowerCase()} part of the reason${at}?`, why: 'Tests the suspicion in the message.', metrics: [s, main.id], by: [dim.id] }); }
  const longer: Period = { label: 'All months in the data', from: m.first.slice(0, 8) + '01', to: b.period.to };
  if (!only && bases(m, main.id).every((x) => dateOf(m, x.fact!))) add({ title: `How did ${low}${at} move month by month?`, why: 'Shows whether this is new or has been building up.', metrics: [main.id, ...b.suspects.slice(0, 1).filter((s) => splits(m, s, 'month') && fits(s))], by: ['month'], compare: 'none', period: longer });
  const share = b.filters[0] && dimOf(m, b.filters[0].dim); if (share && splits(m, main.id, share.id)) add({ title: `Is ${where} different from the other ${share.many}?`, why: 'Tells a local problem from a company-wide one.', metrics: [main.id, ...(b.suspects.slice(0, 1).filter((s) => splits(m, s, share.id)))], by: [share.id], filters: b.filters.slice(1) });
  if (main.id === 'return_rate') add({ title: 'What reasons do customers give?', why: 'Explains the numbers in the customer’s own words.', metrics: ['back'], by: ['reason'] });
  if (pick[1]) add({ title: `Which ${pick[1].many} stand out for ${low}${at}?`, why: 'A second way to split the same number.', metrics: [main.id], by: [pick[1].id], ...(only ? { only } : {}) });
  if (only && splits(m, main.id, 'month')) add({ title: `Is the gap in ${low} steady over the months?`, why: 'Shows whether this is a habit or a one-time event.', metrics: [main.id], by: ['month', only.dim], only, compare: 'none' });
  return asks;
}
