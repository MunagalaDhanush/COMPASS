import { bases, dimOf, metricOf, spoken } from './model.ts';
import { readFilters, readMetrics } from './brief.ts';
import { findings, label, numbersIn, plural, read, show, unknownNumbers, change } from './findings.ts';
import { done } from './report.ts';
import type { Item, Model, Space } from './types.ts';

export type Backing = { points: string[]; item?: string; sure: boolean };
export type Question = { id: string; text: string; why: string; kind: Kind };
type Kind = 'what' | 'sure' | 'cause' | 'where' | 'next' | 'fair' | 'cost' | 'define' | 'new';
const facts = (i: Item, m: Model) => findings(i.result!, m, i.ask), lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** What the work says about each kind of question. */
function points(kind: Kind, s: Space, m: Model): Backing {
  const items = done(s), b = s.brief, find = (f: (i: Item) => boolean) => items.find(f), none: Backing = { points: [], sure: false }; if (!items.length || !b) return none;
  const main = metricOf(m, b.metric), of = (i: Item | undefined, n = 2): Backing => (i ? { points: facts(i, m).slice(0, n).map((x) => x.text), item: i.ask.id, sure: true } : none);
  if (kind === 'what') return of(find((i) => !i.ask.by.length) ?? items[0]);
  if (kind === 'where' && b.only) return of(items[0], 3);
  if (kind === 'where') return of(find((i) => i.ask.by.length > 0 && !i.ask.by.includes('month') && i.ask.metrics[0] === b.metric));
  if (kind === 'new') return of(find((i) => i.ask.by.includes('month')));
  if (kind === 'cause') { const test = find((i) => b.suspects.some((x) => i.ask.metrics.includes(x) || metricOf(m, x).test === i.ask.by[0]) && i.ask.by.length > 0 && !i.ask.by.includes('month')); const a = test ? of(test) : of(find((i) => i.ask.by.length > 0)); return { ...a, points: [...a.points, 'The numbers move together, which points to a cause but does not prove it.'] }; }
  if (kind === 'sure') { const checks = items.flatMap((i) => i.checks ?? []), ok = checks.filter((c) => c.ok).length, add = items.flatMap((i) => i.checks ?? []).find((c) => c.ok && /add up/.test(c.text)); return { points: [`We ran ${items.length} ${items.length === 1 ? 'query' : 'queries'} and ${ok} of ${checks.length} checks passed.`, ...(add ? [add.text] : []), ...m.rules.slice(0, 1).map(() => 'Test and cancelled orders are left out.')], item: items[0].ask.id, sure: ok === checks.length }; }
  if (kind === 'define') return { points: [`${main.name}: ${lower(main.about)}`, ...b.unclear.slice(0, 1).map((u) => u.assume)], item: items[0].ask.id, sure: true };
  if (kind === 'fair') return { points: [b.compare === 'year' ? 'We compared with the same months a year earlier, so the season is not the reason.' : b.compare === 'before' ? 'We compared with the period just before.' : `This covers ${lower(b.period.label)} and is not compared with an earlier period.`, ...(items[0].ask.compare !== 'none' ? facts(items[0], m).slice(0, 1).map((x) => x.text) : [])], item: items[0].ask.id, sure: b.compare !== 'none' };
  if (kind === 'next') { const a = s.report?.actions ?? []; return { points: a.length ? a.slice(0, 2) : ['No next step is agreed yet. Offer to come back with options and a date.'], sure: a.length > 0 }; }
  const head = items[0], meaning = read(head.result!, m), money = meaning.measures.find((x) => x.format === 'money' && x.before !== undefined && (head.result!.rows[0][x.at] as number) !== null);
  if (money && head.result!.rows.length === 1) { const row = head.result!.rows[0], d = (row[money.at] as number) - (row[money.before!] as number); return { points: [`${money.name} ${plural(money.name) === 'were' ? 'are' : 'is'} ${show(Math.abs(d), 'money')} ${d < 0 ? 'lower' : 'higher'} than ${head.ask.compare === 'year' ? 'a year earlier' : 'in the period before'}.`, 'We have not worked out what a fix would cost.'], item: head.ask.id, sure: true }; }
  return { points: ['The work so far does not put a price on this. Say so, and offer to find out.'], sure: false };
}
/** Tough but fair questions, made from the findings. */
export function questions(s: Space, m: Model): Question[] {
  const items = done(s), b = s.brief; if (!items.length || !b) return []; const main = metricOf(m, b.metric), name = main.name.toLowerCase(), place = b.filters[0] && spoken(b.filters[0]), out: Question[] = [], add = (kind: Kind, text: string, why: string) => out.push({ id: `${kind}${out.length}`, kind, text, why });
  add('what', `Give me the short version. ${b.only ? 'What did you find?' : `What happened to ${name}${place ? ` in ${place}` : ''}?`}`, 'They want one clear sentence before any detail.');
  add('sure', 'How do you know these numbers are right?', 'They are deciding how far to trust you.');
  if (b.suspects[0]) add('cause', `So is it ${metricOf(m, b.suspects[0]).name.toLowerCase()}, yes or no?`, 'They want a straight answer. You need to give one without claiming too much.');
  const versus = !!b.only; const split = items.find((i) => i.ask.by.length && !i.ask.by.includes('month')); if (split) add('where', versus ? 'So who comes out ahead, and by how much?' : `Where exactly is the problem? Is it all ${dimOf(m, split.ask.by[0])?.many ?? 'groups'} or just one?`, versus ? 'They want the winner and the size of the gap.' : 'They want to know who has to act.');
  add('fair', 'Compared with what? Could this just be the season?', 'They are testing whether the comparison is fair.');
  if (items.some((i) => i.ask.by.includes('month'))) add('new', versus ? 'Is that true every month, or was it one good month?' : 'Is this new, or has it been going on for a while?', versus ? 'They are testing whether the gap is real.' : 'They are asking why nobody raised it earlier.');
  add('cost', 'What is this costing us?', 'They want the size of it in money.');
  add('define', `What do you mean by ${name}?`, 'Different teams often count the same thing differently.');
  add('next', 'What do you want us to do about it?', 'A finding without a next step gets forgotten.');
  return out;
}
export const backing = (q: Question, s: Space, m: Model) => points(q.kind, s, m);
const KINDS: [RegExp, Kind][] = [
  [/\b(?:how (?:sure|do (?:you|we) know|reliable|accurate|confident)|trust|double.?check|(?:numbers|data|figures) (?:right|correct|wrong|reliable)|certain|source)\b/i, 'sure'], [/\b(?:what do you mean|how (?:do|did) you (?:define|calculate|work out|count)|definition|does (?:that|this|it) include|what counts)\b/i, 'define'],
  [/\b(?:compared? (?:to|with)|versus|season|normal|usual|last year|typical)\b/i, 'fair'], [/\b(?:what (?:should|do) (?:we|you) (?:do|want|recommend|suggest|propose)|next step|recommend|how do we fix|what now|plan)\b/i, 'next'],
  [/\b(?:cost(?:ing|s)? us|how much (?:money|is|did|are we)|price tag|worth it|impact in)\b/i, 'cost'], [/\b(?:new|how long|since when|when did|trend|getting worse|going on for)\b/i, 'new'], [/\b(?:where|which|who|everywhere|all of (?:them|our)|only|just one)\b/i, 'where'], [/\b(?:why|cause|because|reason|is it the|blame|behind)\b/i, 'cause'], [/\b(?:what happened|summary|short version|tell me|what is going on|how (?:is|are|did|was))\b/i, 'what'],
];
export const isQuestion = (t: string) => /\?\s*$/.test(t) || /^(?:so |and |but |ok(?:ay)? |well |sorry |wait )*(?:who|what|when|where|why|how|which|is|are|was|were|do|does|did|can|could|should|would|will|have|has)\b/i.test(t.trim());
/** Finds what the work says about something a person just asked. */
export function back(text: string, s: Space, m: Model): Backing {
  const items = done(s), names = readMetrics(text, m).map((x) => x.metric.id), values = readFilters(text, m), none: Backing = { points: [], sure: false }; if (!items.length) return none;
  for (const v of values) for (const i of items) { const at = i.ask.by.indexOf(v.dim); if (at < 0 || !i.result) continue; const { measures, keys } = read(i.result, m), row = i.result.rows.find((r) => r[keys[at]?.at] === v.value), pick = measures.filter((x) => !names.length || names.includes(x.metric?.id ?? '')); if (!row || !(pick.length)) continue; return { item: i.ask.id, sure: true, points: pick.slice(0, 2).map((x) => { const c = x.before === undefined ? null : change(row[x.at], row[x.before], x.format); return `${x.name} ${m.dims.find((d) => d.id === v.dim)?.name === 'Region' ? `in ${spoken(v)}` : `for ${label(v.value)}`} was ${show(row[x.at], x.format)}${c ? `, ${c.text}${c.way === 'same' ? ' as' : ' from'} ${show(row[x.before!], x.format)} ${i.ask.compare === 'year' ? 'a year earlier' : 'before'}` : ''}.`; }) }; }
  const kind = KINDS.find(([r]) => r.test(text))?.[1];
  if (kind && !['what', 'where', 'cause'].includes(kind)) { const a = points(kind, s, m); if (a.points.length) return a; }
  const about = names.length ? items.map((i) => ({ i, f: facts(i, m).filter((x) => names.some((n) => x.text.toLowerCase().includes(metricOf(m, n).name.toLowerCase()))) })).filter((x) => x.f.length).sort((a, b) => b.f[0].weight - a.f[0].weight)[0] : undefined;
  if (about && kind !== 'cause') return { points: about.f.slice(0, 2).map((x) => x.text), item: about.i.ask.id, sure: true };
  if (names.length && !about && !names.some((n) => items.some((i) => i.ask.metrics.some((x) => x === n || bases(m, x).some((q) => q.id === n))))) return none;
  return kind ? points(kind, s, m) : none;
}
export type Marks = { score: number; good: string[]; better: string[]; model: string };
/** Marks an answer by simple rules: does it answer, use the right numbers, stay short, and avoid claiming too much? */
export function mark(answer: string, q: Question, s: Space, m: Model): Marks {
  const b = backing(q, s, m), t = answer.trim(), n = t.split(/\s+/).filter(Boolean).length, good: string[] = [], better: string[] = []; let score = 0;
  const mine = numbersIn(t), wrong = unknownNumbers(t, done(s), m), need = b.points.some((p) => numbersIn(p).length > 0) && ['what', 'where', 'cause', 'cost', 'new', 'fair'].includes(q.kind);
  if (n < 4) return { score: 0, good: [], better: ['Say a full sentence, as you would in the room.'], model: suggest(b) };
  if (n <= 60) { score += 20; good.push('Short enough to follow.'); } else better.push(`That was ${n} words. Aim for under 60, then stop and let them ask.`);
  if (wrong.length) better.push(`${wrong.slice(0, 2).join(' and ')} ${wrong.length === 1 ? 'is' : 'are'} not in your results. Check before you say it.`); else if (mine.length) { score += 30; good.push('Your numbers match the results.'); } else if (need) better.push('Add one number. It makes the answer hard to argue with.'); else score += 30;
  const key = new Set(b.points.join(' ').toLowerCase().match(/[a-z]{4,}/g) ?? []), said = new Set(t.toLowerCase().match(/[a-z]{4,}/g) ?? []), hits = [...said].filter((w) => key.has(w) && !/^(?:that|this|from|with|than|have|were|they|what|which)$/.test(w)).length;
  if (hits >= 2 || (mine.length && !wrong.length)) { score += 30; good.push('It answers what was asked.'); } else better.push(`Start with the direct answer. ${q.why}`);
  if (/\b(?:definitely|certainly|proves?|100%|no doubt|guarantee|always|never)\b/i.test(t) && q.kind !== 'define') better.push('Leave out words such as “definitely”. The data shows a pattern, not proof.'); else if (/\b(?:(?:main|only|real) (?:reason|cause)|caused by|is (?:why|because))\b/i.test(t) && !/\b(?:points? to|suggests?|likely|probably|pattern|seems?)\b/i.test(t)) better.push('You named a cause as a fact. Say “the data points to” unless you have tested it.'); else score += 10;
  if ((t.match(/\b(?:um|uh|maybe|kind of|sort of|i guess|i think|basically|actually)\b/gi) ?? []).length > 1) better.push('Drop fillers such as “I think” and “kind of”.'); else score += 10;
  return { score: Math.max(0, wrong.length ? Math.min(score, 50) : score), good, better, model: suggest(b) };
}
const suggest = (b: Backing) => (b.points.length ? b.points.slice(0, 2).join(' ') : 'We have not looked at that yet. I will check it and come back to you with a date.');
