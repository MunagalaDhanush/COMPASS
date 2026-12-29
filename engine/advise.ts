import { toSql } from './ask.ts';
import { back, questions } from './meeting.ts';
import { bases, dimOf, metricOf, route, splits, tableOf } from './model.ts';
import { readMetrics } from './brief.ts';
import { findings, shapes, SHAPES } from './findings.ts';
import { done } from './report.ts';
import { explain, near, review, stage } from './sql.ts';
import type { Item, Model, Space, StepId, Tip } from './types.ts';

export type Mood = 'idle' | 'listening' | 'thinking' | 'voice' | 'research' | 'review' | 'analyse' | 'reading' | 'speaking' | 'streaming' | 'error' | 'asleep';
export type Now = { space: Space | null; model: Model | null; step: StepId | 'home'; sql: string; item?: Item; error?: string; mode?: 'live' | 'listening' };
export type Advice = { mood: Mood; say: string; tips: Tip[]; asks: string[]; /** The tip that is already in what it says. */ lead?: Tip };
export type Reply = { text: string[]; code?: string; sql?: string; button?: string; go?: StepId; sure: boolean; /** Matched only by a word or two, so the AI should answer when it is on. */ loose?: boolean };
const list = (a: string[]) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`), low = (s: string) => s.toLowerCase();

/** What the companion says right now, and what it thinks you may want to ask next. It changes as you type. */
export function advise(n: Now): Advice {
  const { space: s, model: m, step } = n; if (step === 'home' || !s || !m) return { mood: 'idle', say: 'Hello. Pick a request below, and I will stay with you from the first question to the meeting.', tips: [], asks: ['What can you help me with?', 'Can I use my own data?', 'What happens to my data?', 'Which step should I start with?'] };
  const b = s.brief, main = b && metricOf(m, b.metric), finished = done(s), left = s.items.filter((i) => !i.result?.rows.length);
  if (step === 'request') {
    if (!s.request.trim()) return { mood: 'listening', say: 'Paste what management sent you. A messy message is fine.', tips: [], asks: ['What makes a request clear?', 'What should I ask management first?'] };
    if (!b || !main) return { mood: 'reading', say: 'I can read this message and pull out the measure, the period and the questions behind it.', tips: [], asks: ['What makes a request clear?', 'What should I ask management first?'] };
    return { mood: 'reading', say: b.unclear.length ? `This is mostly clear. I had to assume ${['', 'one thing', 'two things', 'three things', 'four things'][b.unclear.length] ?? 'a few things'}. Check ${b.unclear.length === 1 ? 'it' : 'them'} before you go on.` : 'This request is clear. You can go on to the data.', tips: [], asks: [`What does ${low(main.name)} mean here?`, 'What should I ask management first?', ...(b.suspects[0] ? [`How would we test ${low(metricOf(m, b.suspects[0]).name)}?`] : []), 'Why these questions?'] };
  }
  if (step === 'data') {
    const need = needed(s, m), missing = need.filter((t) => !s.picks.includes(t)), avoid = m.tables.find((t) => t.avoid), used = s.picks.map((p) => tableOf(m, p)).find((t) => t?.avoid);
    const fact = need[0], look = need.find((t) => t !== fact && route(m.links, fact, t));
    return { mood: 'research', say: used ? `Careful with ${used.name}. ${used.avoid}` : missing.length ? `You still need ${list(missing)} to answer every question.` : `These ${s.picks.length} tables cover all ${s.items.length} questions.`, tips: [], asks: [...(avoid ? [`Why not use ${avoid.name}?`] : []), ...(look ? [`How does ${fact} connect to ${look}?`] : []), ...(main ? [`Which table has ${low(main.name)}?`] : []), 'Which columns are personal?', 'How fresh is the data?'] };
  }
  if (step === 'query') {
    const item = n.item, ask = item?.ask, tips = review(n.sql, m, ask), st = stage(n.sql, m), names = st.read.tables.filter((t) => t.table).map((t) => t.table!.name), x = ask && metricOf(m, ask.metrics[0]); if (!ask || !x) return { mood: 'idle', say: 'Pick a question on the left to begin.', tips: [], asks: [] };
    if (n.error) return { mood: 'error', say: plainError(n.error, n.sql, m), tips, asks: ['What does this error mean?', 'Write the query for me', ...(names[0] ? [`Which columns are in ${names[0]}?`] : [])] };
    if (item.result && item.sql.trim() === n.sql.trim()) {
      const f = findings(item.result, m, ask)[0], failed = item.checks?.find((c) => c.ok === false); if (failed) return { mood: 'thinking', say: `It ran, but I would not use it yet. ${failed.text}`, tips, asks: ['Is my query right?', 'Explain this query', 'Write the query for me'] };
      const next = s.items.find((i) => !i.result?.rows.length); return { mood: 'speaking', say: f ? f.text : 'It ran, but there is nothing to report yet.', tips, asks: ['What did we find?', 'Is my query right?', 'Explain this query', ...(next ? ['What should I do next?'] : ['Which chart fits this?'])] };
    }
    const fact = bases(m, x.id)[0].fact!, dim = ask.by[0] && ask.by[0] !== 'month' ? dimOf(m, ask.by[0]) : undefined;
    const words: Record<typeof st.at, [string, string[]]> = {
      empty: [`To answer this, start from ${fact}. I can write it, or we can do it together.`, ['Write the query for me', `Which table has ${low(x.name)}?`, `How is ${low(x.name)} worked out?`]],
      select: [`Good start. Next, say where it comes from: FROM ${fact}.`, [`How is ${low(x.name)} worked out?`, `Which table has ${low(x.name)}?`, 'Write the query for me']],
      from: [names.includes(fact) ? (dim && dim.table !== fact ? `Now bring in ${dim.table}, so you can split by ${low(dim.name)}.` : m.rules.length && fact !== m.rules[0].table ? `Join ${m.rules[0].table} next. It holds the date and the status.` : 'Now add a filter for the dates.') : `${names[0] ?? 'That table'} does not hold ${low(x.name)}. Try ${fact}.`, [...(dim && dim.table !== fact ? [`How does ${fact} connect to ${dim.table}?`] : []), `How is ${low(x.name)} worked out?`, 'What is the difference between JOIN and LEFT JOIN?', 'Write the query for me']],
      join: [`Now filter it with WHERE${ask.filters.length ? `, for example to ${ask.filters[0].value}` : ''}, and set the dates to ${ask.period.label}.`, ['Can a join count rows twice?', 'Which filters do I need?', 'What is the difference between JOIN and LEFT JOIN?', 'Write the query for me']],
      where: [ask.by.length ? `Nearly there. Finish with GROUP BY, so you get one row for each ${ask.by[0] === 'month' ? 'month' : low(dim?.name ?? 'group')}.` : 'This looks complete. Run it to see the number.', ['Which filters do I need?', 'What does GROUP BY do?', 'Is my query right?']],
      group: ['You can run this now. Add ORDER BY if you want the biggest first.', ['Is my query right?', 'Explain this query', 'What is the difference between WHERE and HAVING?']],
      order: ['Ready to run.', ['Is my query right?', 'Explain this query', 'How do I run this in Snowflake?']], whole: ['Ready to run.', ['Is my query right?', 'Explain this query', 'How do I run this in Snowflake?']],
    };
    const [say, asks] = words[st.at], first = tips[0]; return { mood: first?.level === 'fix' ? 'thinking' : 'listening', ...(first && first.level !== 'idea' ? { say: `${first.text} ${first.why ?? ''}`, lead: first, tips: tips.slice(1) } : { say, tips }), asks: first?.id === 'twice' ? ['Can a join count rows twice?', ...asks] : asks };
  }
  if (step === 'visualize') {
    if (!finished.length) return { mood: 'thinking', say: 'Run at least one query first. Then I can suggest charts.', tips: [], asks: ['What should I do next?'] };
    const i = n.item?.result ? n.item : finished[0], best = shapes(i.result!, m)[0], chosen = i.shape ?? best.shape;
    return { mood: 'analyse', say: chosen === best.shape ? `I would show this as ${low(SHAPES[best.shape].name)}. ${best.why}` : `${SHAPES[chosen].name} can work, but I would use ${low(SHAPES[best.shape].name)}. ${best.why}`, tips: [], asks: ['Which chart fits this?', 'Which measures do I need in Power BI?', 'How should I set up the relationships?', 'Why not a pie chart?', 'What is a measure?'] };
  }
  if (step === 'report') {
    if (!finished.length) return { mood: 'thinking', say: 'There is nothing to report yet. Run a query first.', tips: [], asks: ['What should I do next?'] };
    return { mood: 'review', say: left.length ? `This draft covers ${finished.length} of ${s.items.length} questions. The rest have no results yet.` : 'Read the summary out loud. If it sounds like you, it is ready.', tips: [], asks: ['What is our main finding?', 'What should we be careful about?', 'What was hard about this work?', 'How do I make this shorter?'] };
  }
  const qs = questions(s, m); if (n.mode && qs.length) return { mood: n.mode === 'listening' ? 'listening' : 'voice', say: n.mode === 'listening' ? 'I am listening for questions. Everyone can see that I am on.' : 'In the meeting, I look up what your work says about each question. If it says nothing, I tell you.', tips: [], asks: ['How do I say I do not know?', 'What is our weakest point?', 'What is our main finding?'] };
  return { mood: 'voice', say: qs.length ? 'I will play a tough executive. Answer as you would in the room.' : 'We need results before we can practice.', tips: [], asks: qs.length ? ['What will they ask first?', 'How do I say I do not know?', 'What is our weakest point?', 'What is our main finding?'] : ['What should I do next?'] };
}
/** What the companion remembers from the steps before, shortest first. */
export function memory(s: Space, m: Model): string[] {
  const b = s.brief; if (!b) return []; const got = done(s), out = [`The goal: ${b.goal.charAt(0).toLowerCase()}${b.goal.slice(1)}`, `${b.period.label}${b.filters.length ? `, ${b.filters.map((f) => f.value).join(' and ')} only` : ''}${b.compare === 'none' ? '' : `, against ${b.compare === 'year' ? 'a year earlier' : 'the period before'}`}.`];
  const f = got[0] && findings(got[0].result!, m, got[0].ask)[0]; if (f) out.push(f.text); const hard = s.notes.filter((x) => x.kind === 'solved').at(-1); if (hard) out.push(hard.text); if (b.due) out.push(`${b.audience} needs it by ${b.due.charAt(0).toUpperCase()}${b.due.slice(1)}.`); return out.slice(0, 5);
}
/** The tables needed to answer every question in the work. */
export function needed(s: Space, m: Model): string[] {
  const out: string[] = [], add = (t: string) => { if (!out.includes(t)) out.push(t); };
  for (const { ask } of s.items) for (const id of ask.metrics) for (const b of bases(m, id)) { add(b.fact!); for (const [, t] of b.row!.matchAll(/([a-z_][a-z0-9_]*)\.[a-z_]/gi)) add(t); const own = m.own[b.fact!]; if (m.date && !own?.date) route(m.links, b.fact!, m.date.table)?.forEach((l) => add(l.to)); for (const d of [...ask.by, ...ask.filters.map((f) => f.dim)]) { const x = dimOf(m, d); if (x && !own?.dims?.[d]) route(m.links, b.fact!, x.table)?.forEach((l) => add(l.to)); } }
  return out;
}
/** Why a table was suggested, in words. */
export function reason(table: string, s: Space, m: Model): string {
  const metrics = [...new Set(s.items.flatMap((i) => i.ask.metrics).flatMap((id) => bases(m, id)).filter((b) => b.fact === table).map((b) => low(b.name)))], dims = [...new Set(s.items.flatMap((i) => [...i.ask.by, ...i.ask.filters.map((f) => f.dim)]).flatMap((d) => { const x = dimOf(m, d); return x?.table === table ? [low(x.name)] : []; }))], date = m.date?.table === table;
  const parts = [metrics.length ? `works out ${list(metrics.slice(0, 3))}` : '', dims.length ? `splits by ${list(dims)}` : '', date ? 'holds the dates' : ''].filter(Boolean); return parts.length ? `${parts.join(', ').replace(/^./, (c) => c.toUpperCase())}.` : 'Connects the other tables.';
}
export function plainError(e: string, sql: string, m: Model): string {
  const col = /no such column: (\S+)/.exec(e), tab = /no such table: (\S+)/.exec(e), by = /near "([^"]*)"/.exec(e); if (tab) { const n = near(tab[1], m.tables.map((t) => t.name)); return `There is no table called ${tab[1]}.${n ? ` Did you mean ${n}?` : ''}`; }
  if (col) { const name = col[1].split('.').at(-1)!, n = near(name, m.tables.flatMap((t) => t.columns.map((c) => c.name))), home = m.tables.filter((t) => !t.avoid && t.columns.some((c) => c.name === name)).map((t) => t.name); return `The database cannot find ${col[1]}.${home.length ? ` It is in ${list(home)}, so check the join.` : n ? ` Did you mean ${n}?` : ''}`; }
  if (/ambiguous/.test(e)) return `${/name: (\S+)/.exec(e)?.[1] ?? 'A column'} is in more than one table. Write the table name in front of it.`; if (/misuse of aggregate/.test(e)) return 'A total such as SUM cannot go in WHERE. Use HAVING, after GROUP BY.'; if (/incomplete input/.test(e)) return 'The query stops too early. Check for a missing bracket or an unfinished line.';
  if (by) { const at = by[1]; return /^(?:from|where|group|order|join)$/i.test(at) ? `Something is wrong just before ${at.toUpperCase()}. A leftover comma is the usual reason.` : `The database got stuck at “${at}”. Check for a missing comma, bracket or keyword just before it.`; }
  void sql; return e;
}
const TERMS: [RegExp, string][] = [
  [/left join/i, 'JOIN keeps only rows that match in both tables. LEFT JOIN keeps every row from the first table, even when there is no match. Use LEFT JOIN when something may be missing, such as an order with no delivery.'],
  [/\bhaving\b/i, 'WHERE removes rows before the adding up. HAVING removes groups after it. To keep only regions above a certain total, use HAVING.'], [/group by/i, 'GROUP BY puts rows with the same value together and gives one row for each. Everything in SELECT must then be a total, or be in the GROUP BY.'],
  [/\b(?:cte|with step)\b/i, 'A CTE is a named step at the top of a query, written with WITH. It lets you add things up one at a time and join the totals afterwards.'], [/nullif/i, 'NULLIF(x, 0) turns a zero into an empty value, so dividing by it gives an empty cell and not an error.'],
  [/what is a measure|\bmeasures? mean/i, 'A measure is a named calculation in Power BI, written in DAX. It is worked out again for whatever the reader selects, so one measure serves every chart.'], [/star schema/i, 'In a star schema, a table of events, such as orders, sits in the middle. Tables that describe things, such as customers and products, sit around it. Power BI works best with this shape.'],
  [/pie chart/i, 'People compare lengths better than angles. With more than two or three parts, bars show the order at once and a pie does not.'], [/makes? a request clear/i, 'Five things: the measure, the group it is about, the period, what to compare it with, and what decision it is for. If one is missing, ask.'],
  [/i do not know|don.t know/i, 'Say it plainly: “I do not have that number yet. I will send it to you by Friday.” A clear promise builds more trust than a guess.'], [/make this shorter/i, 'Keep the title, the summary and one chart. Move the rest to the end. Leaders read the first screen and decide whether to go on.'],
];
/** Answers the questions the companion offers, and close variants, from the work itself. No AI is involved. */
export function reply(q: string, n: Now): Reply {
  const { space: s, model: m } = n, t = low(q), say = (...text: string[]): Reply => ({ text, sure: true });
  if (/what can you help/.test(t)) return say('I follow your work through six steps: request, data, query, visualize, report and present.', 'I read what you write, warn you about mistakes, suggest the next move, and remember why each number is right.');
  if (/own data|my own|my files/.test(t)) return say('Yes. Add CSV files on the home page. They are read in this browser and are not uploaded.', 'I work out the column types and how the files connect, and you can check my guess in the Data step.');
  if (/happens to my data|is it (?:safe|private)|privacy/.test(t)) return say('Your tables stay in this browser. The database runs here too.', 'If AI is switched on and you ask it something, it gets your question, the names of tables and columns, and the results you have run. It never gets whole tables.');
  if (/which step|where (?:do|should) i start/.test(t) && !s) return say('Start with Request. Open one of the sample requests to see how it feels.');
  if (!s || !m) { const g = TERMS.find(([r]) => r.test(q)); return g ? say(g[1]) : { text: ['Open a request first, and then I can answer from the work itself.'], sure: false }; }
  const b = s.brief, item = n.item, ask = item?.ask, finished = done(s), named = readMetrics(q, m)[0]?.metric, tables = m.tables.filter((x) => t.includes(x.name));
  if (/write (?:the|this|it|a) ?(?:query|sql)? ?(?:for me)?|show me the query/.test(t) && ask) return { text: ['Here is a query for this question. It joins only from many rows to one, so nothing is counted twice.'], sql: toSql(m, ask), button: 'Put it in the editor', sure: true };
  if (/explain (?:this|the|my) (?:query|sql)|what does this query/.test(t)) { const e = explain(n.sql, m); return e.length ? say(...e.map((x) => `${x.part}: ${x.text}`)) : say('The editor is empty. Write something first, or ask me to write it.'); }
  if (/(?:query|sql) (?:right|correct|ok)|check my/.test(t)) { const tips = review(n.sql, m, ask), bad = tips.filter((x) => x.level !== 'idea'); return bad.length ? { text: bad.slice(0, 3).map((x) => `${x.text} ${x.why ?? ''}`), ...(bad[0].sql ? { sql: bad[0].sql, button: bad[0].button } : {}), sure: true } : say(...(item?.checks?.length ? item.checks.map((c) => c.text) : ['I see no problems in it. Run it, and I will check the result as well.'])); }
  if (/error mean/.test(t) && n.error) return say(plainError(n.error, n.sql, m), `The database said: ${n.error}`);
  if (/count.*twice|double count/.test(t)) return say('Yes. If one order has three products and two returns, joining both gives six rows, and every total is too high.', 'Add each table up on its own first, then join the totals. Queries I write do this for you.');
  if (/which filters/.test(t) && ask) return say(`Dates: ${ask.period.from} up to, but not including, ${ask.period.to}.`, ...m.rules.map((r) => `${r.sql}. ${r.why}`), ...ask.filters.map((f) => `${dimOf(m, f.dim)?.name}: ${f.value}.`));
  if (/in (?:snowflake|databricks|oracle|postgres|sql server)/.test(t)) return say('Use Copy for, above the editor, and choose your database. Dates and row limits are written differently there, and I change those for you.', 'I cannot run it on your database, so check the first result against the one here.');
  if (/how (?:does|do|is|are) .* (?:connect|join|link)/.test(t) && tables.length > 1) { const [a, c] = tables.sort((x, y) => t.indexOf(x.name) - t.indexOf(y.name)), p = route(m.links, a.name, c.name) ?? route(m.links, c.name, a.name); return p?.length ? { text: [p.length === 1 ? `Directly, through ${p[0].fromCol}.` : `In ${p.length} steps, through ${list(p.slice(0, -1).map((l) => l.to))}.`], code: p.map((l) => `${l.none ? 'LEFT ' : ''}JOIN ${l.to} ON ${l.to}.${l.toCol} = ${l.from}.${l.fromCol}`).join('\n'), sure: true } : say(`There is no safe link between ${a.name} and ${c.name}. Add each one up on its own, then compare the totals.`); }
  if (/columns.*(?:in|of)/.test(t) && tables[0]) return say(`${tables[0].name} has ${tables[0].columns.map((c) => c.name).join(', ')}.`, tables[0].about);
  if (/why not/.test(t) && tables[0]?.avoid) return say(tables[0].avoid);
  if (/personal/.test(t)) { const p = m.tables.flatMap((x) => x.columns.filter((c) => c.personal).map((c) => `${x.name}.${c.name}`)); return p.length ? say(`${list(p)}. Leave ${p.length === 1 ? 'it' : 'them'} out of queries and reports unless the question really needs ${p.length === 1 ? 'it' : 'them'}.`) : say('I found no names, emails or addresses in these tables. Look through them yourself as well.'); }
  if (/fresh|up to date|how old/.test(t)) return say(...m.tables.filter((x) => x.to).map((x) => `${x.name}: ${x.from} to ${x.to}.${x.avoid ? ' Out of date.' : ''}`));
  if (/which table|where (?:is|can i find)/.test(t)) { const x = named; if (x) { const f = bases(m, x.id); return say(`${x.name} comes from ${list([...new Set(f.map((y) => y.fact!))])}.`, x.about); } const c = m.tables.flatMap((x2) => x2.columns.filter((y) => t.includes(low(y.name)) || t.includes(low(y.name).replace(/_/g, ' '))).map((y) => `${x2.name}.${y.name}`)); if (c.length) return say(`Here: ${list(c.slice(0, 5))}.`); }
  if (/test/.test(t) && named) { const d = named.test && dimOf(m, named.test); return say(d ? `Compare ${low(metricOf(m, b!.metric).name)} across ${d.many}. If the suspicion is right, the difference will be large.` : `Look at ${low(named.name)} and ${b ? low(metricOf(m, b.metric).name) : 'the main measure'} side by side for each group. If the suspicion is right, both move in the same place.`); }
  if (/ask management|ask (?:them )?first/.test(t)) return b?.unclear.length ? say(...b.unclear.map((u) => u.question)) : say('What decision will this help you make?', 'Which number matters most, and for which period?', 'When do you need it?');
  if (/why these questions/.test(t)) return say(...s.items.map((i) => `${i.ask.title} ${i.ask.why}`));
  if (/power ?bi|which measures/.test(t) && !/relationship/.test(t)) { const x = [...new Set(s.items.flatMap((i) => i.ask.metrics))].map((id) => metricOf(m, id).name); return { text: [`Create ${list(x.slice(0, 6))}. The DAX for each one is under Power BI on this page, in the order you need it.`], go: 'visualize', sure: true }; }
  if (/relationship/.test(t)) return say('Point every link from the table with many rows to the table with one, and let the filter go one way only.', 'Add a Date table and link it to the order date. Comparisons with last year need it.');
  if (/which chart|best chart/.test(t) && (item?.result || finished[0])) { const o = shapes((item?.result ? item : finished[0]).result!, m); return say(`${SHAPES[o[0].shape].name}. ${o[0].why}`, ...(o[1] ? [`Second choice: ${low(SHAPES[o[1].shape].name)}. ${o[1].why}`] : [])); }
  if (/main finding|what did we find|what have we/.test(t)) { const i = /main/.test(t) ? finished[0] : item?.result ? item : finished[0]; return i ? say(...findings(i.result!, m, i.ask).slice(0, 3).map((f) => f.text)) : say('Nothing yet. Run a query first.'); }
  if (/was hard|challenge|story|so far/.test(t)) { const h = s.notes.filter((x) => x.kind === 'problem' || x.kind === 'solved'); return h.length ? say(...h.slice(-5).map((x) => x.text)) : say(`No problems so far. You have ${s.notes.length} steps in the story of this work.`); }
  if (/careful|weak/.test(t)) { const l = s.report?.limits ?? b?.unclear.map((u) => u.assume) ?? []; return l.length ? say(...l.slice(0, 3)) : say('Nothing stands out.'); }
  if (/ask first|will they ask/.test(t)) { const x = questions(s, m)[0]; if (x) return say(x.text, x.why); }
  if (/what (?:should i do )?next|do next/.test(t)) { const next = s.items.find((i) => !i.result?.rows.length); if (!b) return { text: ['Let me read the request first.'], go: 'request', sure: true }; return next ? { text: [`Answer this one: ${next.ask.title}`], go: 'query', sure: true } : !s.report ? { text: ['Every question has an answer. Look at the charts, then draft the report.'], go: 'visualize', sure: true } : { text: ['Your report is drafted. Practice the hard questions before the meeting.'], go: 'present', sure: true }; }
  if (named && /what (?:does|is|do)|how (?:is|do|are)|mean|worked out|calculat|defin/.test(t)) { const x = named, r = x.ratio?.map((y) => low(metricOf(m, y).name)); return { text: [x.about, ...(r ? [`Divide ${r[0]} by ${r[1]}.`] : [])], ...(x.row ? { code: `${x.how === 'avg' ? 'AVG' : x.how === 'count' ? 'COUNT(DISTINCT' : 'SUM'}${x.how === 'count' ? ` ${x.row})` : `(${x.row})`}` } : {}), sure: true }; }
  const g = TERMS.find(([r]) => r.test(q)); if (g) return say(g[1]);
  const x = back(q, s, m); if (x.points.length) return { text: x.points, sure: true, loose: true };
  return { text: ['I cannot answer that from this work. Try one of the questions below, or name a measure or a table.'], sure: false };
}
export { splits };
