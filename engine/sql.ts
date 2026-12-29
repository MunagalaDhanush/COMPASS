import { metricOf, route, tableOf } from './model.ts';
import type { Ask, Model, Table, Tip } from './types.ts';

type Token = { t: 'word' | 'num' | 'str' | 'op'; v: string; at: number; depth: number };
export function tokens(sql: string): Token[] {
  const out: Token[] = []; let depth = 0;
  for (const m of sql.matchAll(/--[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^']|'')*(?:'|$)|"[^"]*"?|[\p{L}_][\p{L}\p{N}_$]*|\d+(?:\.\d+)?|<>|<=|>=|!=|\|\||[^\s]/gu)) {
    const v = m[0]; if (v.startsWith('--') || v.startsWith('/*')) continue; if (v === ')') depth--;
    out.push({ t: /^'/.test(v) ? 'str' : /^[\p{L}_"]/u.test(v) ? 'word' : /^\d/.test(v) ? 'num' : 'op', v: v.replace(/^"|"$/g, ''), at: m.index, depth }); if (v === '(') depth++;
  }
  return out;
}
const WORDS = new Set('select from where group by order having limit join left right inner outer full cross on and or not in is null as case when then else end distinct union all with between like exists asc desc over partition rows offset using'.split(' '));
const CALLS = new Set('sum avg count min max round coalesce nullif strftime date julianday total abs length lower upper substr trim ifnull iif cast rank row_number dense_rank lag lead ntile first_value last_value printf replace'.split(' '));
const lower = (t?: Token) => (t?.t === 'word' ? t.v.toLowerCase() : '');
export type Read = { empty: boolean; tables: { name: string; as: string; table?: Table; at: number }[]; ctes: string[]; columns: { of?: string; name: string; at: number }[]; clauses: Set<string>; calls: Set<string>; text: string; last: string; names: Set<string> };

/** Reads SQL that may be half written. It never fails, it only finds less. */
export function readSql(sql: string, m: Model): Read {
  const ts = tokens(sql), tables: Read['tables'] = [], ctes: string[] = [], columns: Read['columns'] = [], clauses = new Set<string>(), calls = new Set<string>(), names = new Set<string>();
  for (let i = 0; i < ts.length; i++) if (lower(ts[i + 1]) === 'as' && ts[i + 2]?.v === '(' && ts[i].t === 'word' && !WORDS.has(lower(ts[i])) && (lower(ts[i - 1]) === 'with' || ts[i - 1]?.v === ',')) ctes.push(ts[i].v.toLowerCase());
  for (let i = 0; i < ts.length; i++) {
    const w = lower(ts[i]), next = ts[i + 1]; if (!w) continue;
    if (['select', 'from', 'where', 'having', 'limit', 'join', 'on', 'with'].includes(w) || ((w === 'group' || w === 'order') && lower(next) === 'by')) clauses.add(w);
    if (next?.v === '(' && !WORDS.has(w)) { calls.add(w); continue; }
    const listed = ts[i - 1]?.v === ',' && (() => { for (let k = i - 1; k >= 0; k--) { const x = lower(ts[k]); if (ts[k].depth !== ts[i].depth) return false; if (x === 'from') return true; if (WORDS.has(x) && x !== 'as') return false; } return false; })();
    if ((['from', 'join'].includes(lower(ts[i - 1])) || listed) && !WORDS.has(w)) { let k = i + 1; if (lower(ts[k]) === 'as') k++; const as = ts[k]?.t === 'word' && !WORDS.has(lower(ts[k])) ? ts[k].v : ts[i].v; tables.push({ name: ts[i].v, as, table: ctes.includes(w) ? undefined : tableOf(m, ts[i].v), at: ts[i].at }); if (as !== ts[i].v) i = k; continue; }
    if (WORDS.has(w) || CALLS.has(w) || ts[i].t !== 'word') continue;
    if (lower(ts[i - 1]) === 'as' || ts[i - 1]?.v === ')' || lower(ts[i - 1]) === 'end' || (ts[i - 1]?.t === 'word' && !WORDS.has(lower(ts[i - 1])) && next?.v !== '.')) { names.add(w); continue; }
    if (next?.v === '.' && ts[i + 2]) { if (ts[i + 2].t === 'word') columns.push({ of: ts[i].v, name: ts[i + 2].v, at: ts[i].at }); i += 2; continue; }
    if (!ctes.includes(w)) columns.push({ name: ts[i].v, at: ts[i].at });
  }
  return { empty: !ts.length, tables, ctes, columns, clauses, calls, text: sql, last: lower(ts.at(-1)) || ts.at(-1)?.v || '', names };
}
export function near(word: string, list: string[]): string | undefined {
  const d = (a: string, b: string) => { const row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const t = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } } return row[b.length]; };
  const w = word.toLowerCase(); return list.map((x) => [x, x.toLowerCase().includes(w) && w.length > 3 ? 1 : d(w, x.toLowerCase())] as const).filter(([x, n]) => n <= Math.max(1, Math.floor(x.length / 3))).sort((a, b) => a[1] - b[1])[0]?.[0];
}
/** Adds a condition to simple SQL. Returns null when it cannot be done safely. */
export function addWhere(sql: string, condition: string): string | null {
  const ts = tokens(sql); if (lower(ts[0]) !== 'select' || ts.some((t) => ['union', 'with'].includes(lower(t)))) return null;
  const top = ts.filter((t) => t.depth === 0), where = top.find((t) => lower(t) === 'where'), end = top.find((t, i) => (['having', 'limit'].includes(lower(t)) || (['group', 'order'].includes(lower(t)) && lower(top[i + 1]) === 'by') || t.v === ';')), at = end?.at ?? sql.length;
  if (!top.some((t) => lower(t) === 'from')) return null;
  const head = sql.slice(0, at).trimEnd(), tail = sql.slice(at);
  if (!where) return `${head}\nWHERE ${condition}${tail.startsWith(';') ? tail : `\n${tail}`}`.trimEnd();
  const body = head.slice(where.at + 5).trim(); return `${head.slice(0, where.at)}WHERE ${tokens(body).some((t) => t.depth === 0 && lower(t) === 'or') ? `(${body})` : body}\n  AND ${condition}${tail.startsWith(';') ? tail : `\n${tail}`}`.trimEnd();
}
/** Adds a join after the ones that are there. */
export function addJoin(sql: string, join: string): string | null { const ts = tokens(sql); if (lower(ts[0]) !== 'select' || !ts.some((t) => t.depth === 0 && lower(t) === 'from')) return null; const top = ts.filter((t) => t.depth === 0), at = top.find((t, i) => ['where', 'having', 'limit', 'union'].includes(lower(t)) || (['group', 'order'].includes(lower(t)) && lower(top[i + 1]) === 'by') || t.v === ';')?.at ?? sql.length; return `${sql.slice(0, at).trimEnd()}\n${join}${sql[at] === ';' ? sql.slice(at) : `\n${sql.slice(at)}`}`.trimEnd(); }
export const readOnly = (sql: string): string | null => { const ts = tokens(sql), first = lower(ts[0]); if (!ts.length) return 'Write a query first.'; if (first !== 'select' && first !== 'with') return 'COMPASS only reads data. Start with SELECT or WITH.'; if (ts.some((t, i) => t.v === ';' && i < ts.length - 1)) return 'Run one query at a time. Remove the text after the first semicolon.'; if (ts.some((t, i) => ['insert', 'update', 'delete', 'drop', 'alter', 'create', 'attach', 'pragma', 'replace'].includes(lower(t)) && ts[i + 1]?.v !== '(' && ts[i - 1]?.v !== '.')) return 'COMPASS only reads data, so this query was not run.'; return null; };

/** What an experienced colleague would say while looking over your shoulder. */
export function review(sql: string, m: Model, ask?: Ask): Tip[] {
  const r = readSql(sql, m), tips: Tip[] = [], known = r.tables.filter((t) => t.table), all = m.tables.filter((t) => !t.avoid).map((t) => t.name), say = (t: Tip) => { tips.push(t); };
  if (r.empty) return tips;
  const swap = (a: string, b: string) => sql.replace(new RegExp(`\\b${a}\\b`, 'g'), b), asOf = (name: string) => known.find((t) => t.table!.name === name)?.as ?? name;
  for (const t of r.tables) if (!t.table && !r.ctes.includes(t.name.toLowerCase())) { const n = near(t.name, m.tables.map((x) => x.name)); if (n && n.startsWith(t.name.toLowerCase()) && sql.trimEnd().endsWith(t.name)) continue; say({ id: `table-${t.name}`, level: 'fix', text: `There is no table called ${t.name}.`, why: n ? `Did you mean ${n}?` : `You have ${all.join(', ')}.`, ...(n ? { sql: swap(t.name, n), button: `Use ${n}` } : {}) }); }
  for (const t of known) if (t.table!.avoid) say({ id: `avoid-${t.name}`, level: 'warn', text: `Do not rely on ${t.name}.`, why: t.table!.avoid });
  if (r.tables.length && known.length === r.tables.length) for (const c of r.columns) {
    const own = c.of ? known.find((t) => t.as.toLowerCase() === c.of!.toLowerCase()) : undefined, pool = own ? [own.table!] : known.map((t) => t.table!), names = pool.flatMap((t) => t.columns.map((x) => x.name));
    if (c.of && !own) { const t = tableOf(m, c.of); if (t && !tips.some((x) => x.id === `join-${t.name}`)) { const l = m.links.find((x) => (x.from === t.name && known.some((k) => k.table!.name === x.to)) || (x.to === t.name && known.some((k) => k.table!.name === x.from))); const join = l && `JOIN ${t.name} ON ${l.from === t.name ? `${t.name}.${l.fromCol} = ${asOf(l.to)}.${l.toCol}` : `${t.name}.${l.toCol} = ${asOf(l.from)}.${l.fromCol}`}`, count = (w: string[]) => tokens(sql).filter((q) => w.includes(lower(q))).length, fixed = join && count(['join']) <= count(['on', 'using']) ? addJoin(sql, join) : null; say({ id: `join-${t.name}`, level: 'fix', text: `${t.name} is used but not joined yet.`, why: l ? `It links to ${l.from === t.name ? l.to : l.from} through ${l.fromCol}.` : 'Join it, or take it out.', ...(fixed ? { sql: fixed, button: `Join ${t.name}` } : {}) }); } continue; }
    if (names.some((n) => n.toLowerCase() === c.name.toLowerCase())) { if (!c.of && pool.filter((t) => t.columns.some((x) => x.name.toLowerCase() === c.name.toLowerCase())).length > 1 && !r.names.has(c.name.toLowerCase())) say({ id: `both-${c.name}`, level: 'fix', text: `${c.name} is in more than one table.`, why: `Write the table first, such as ${pool.find((t) => t.columns.some((x) => x.name === c.name))?.name}.${c.name}.` }); continue; }
    if (r.names.has(c.name.toLowerCase()) || (sql.trimEnd().endsWith(c.name) && sql.indexOf(c.name) === sql.lastIndexOf(c.name))) continue;
    const n = near(c.name, names), home = !n && m.tables.find((t) => !t.avoid && t.columns.some((x) => x.name.toLowerCase() === c.name.toLowerCase())); if (tips.some((x) => x.id === `col-${c.name}`)) continue;
    const l = home ? m.links.find((x) => (x.from === home.name && pool.some((t) => t.name === x.to)) || (x.to === home.name && pool.some((t) => t.name === x.from))) : undefined;
    say({ id: `col-${c.name}`, level: 'fix', text: `${c.name} is not in ${pool.map((t) => t.name).join(' or ')}.`, why: n ? `Did you mean ${n}?` : home ? `It is in ${home.name}.${l ? ` Join it with ${l.from}.${l.fromCol} = ${l.to}.${l.toCol}.` : ''}` : `Columns there: ${names.slice(0, 8).join(', ')}.`, ...(n ? { sql: swap(c.name, n), button: `Use ${n}` } : l && home && l.to === home.name && addJoin(sql, 'x') && tokens(sql).filter((q) => lower(q) === 'join').length <= tokens(sql).filter((q) => ['on', 'using'].includes(lower(q))).length ? { sql: addJoin(sql, `JOIN ${home.name} ON ${home.name}.${l.toCol} = ${asOf(l.from)}.${l.fromCol}`)!, button: `Join ${home.name}` } : {}) });
  }
  const totals = ['sum', 'avg', 'count', 'min', 'max', 'total'].some((x) => r.calls.has(x)), ts = tokens(sql), simple = !r.ctes.length && ts.filter((t) => lower(t) === 'select').length === 1;
  if (simple && known.length > 1) {
    const facts = known.filter((t) => !m.links.some((l) => l.to === t.table!.name && known.some((k) => k.table!.name === l.from))).map((t) => t.table!.name), shared = facts.length > 1 && m.tables.some((t) => facts.every((f) => route(m.links, f, t.name)));
    if (shared && totals) say({ id: 'twice', level: 'fix', text: `Joining ${facts.join(' and ')} counts some rows twice.`, why: `Both have many rows for one ${facts.map((f) => m.links.find((l) => l.from === f)?.to).find(Boolean)?.replace(/s$/, '') ?? 'record'}. Add each one up on its own first, then join the totals.` });
    const joins = ts.filter((t) => lower(t) === 'join').length, ons = ts.filter((t) => ['on', 'using'].includes(lower(t))).length;
    if ((joins > ons || known.length > joins + 1) && !/\bcross\s+join\b/i.test(sql)) { const lastT = known.at(-1)!.table!, l = m.links.find((x) => (x.from === lastT.name && known.some((k) => k.table!.name === x.to)) || (x.to === lastT.name && known.some((k) => k.table!.name === x.from))); if (!r.clauses.has('where') || joins > ons) say({ id: 'on', level: 'fix', text: `Say how ${lastT.name} connects.`, why: l ? `Every row would match every other row. Use: ON ${asOf(l.from)}.${l.fromCol} = ${asOf(l.to)}.${l.toCol}` : 'Every row would match every other row, and no link between these tables is known.', ...(l && /join\s+\w+(?:\s+(?:as\s+)?\w+)?\s*;?\s*$/i.test(sql) ? { sql: `${sql.trimEnd().replace(/;$/, '')} ON ${asOf(l.from)}.${l.fromCol} = ${asOf(l.to)}.${l.toCol}`, button: 'Add the link' } : {}) }); }
  }
  if (simple && totals && r.clauses.has('from')) {
    const from = ts.findIndex((t) => lower(t) === 'from' && t.depth === 0), head = ts.slice(1, from < 0 ? undefined : from), parts: Token[][] = [[]]; for (const t of head) if (t.v === ',' && t.depth === 0) parts.push([]); else parts.at(-1)!.push(t);
    const plain = parts.filter((p) => p.length && !p.some((t) => ['sum', 'avg', 'count', 'min', 'max', 'total'].includes(lower(t))) && p.some((t) => t.t === 'word' && !WORDS.has(lower(t)))), at = (p: Token[]) => { const a = p.findIndex((t) => lower(t) === 'as' && t.depth === 0), use = a < 0 ? p : p.slice(0, a), end = use.at(-1)!; return sql.slice(use[0].at, end.at + (end.t === 'str' ? end.v.length : end.v.length)); };
    if (plain.length && !r.clauses.has('group') && plain.length < parts.length) { const keys = plain.map(at).join(', '), top = ts.filter((t) => t.depth === 0), end = top.find((t, i) => (lower(t) === 'order' && lower(top[i + 1]) === 'by') || lower(t) === 'limit' || t.v === ';')?.at ?? sql.length; say({ id: 'group', level: 'fix', text: 'Add GROUP BY, or you get one mixed row.', why: `The total needs to know what to split by: ${keys}.`, sql: `${sql.slice(0, end).trimEnd()}\nGROUP BY ${keys}\n${sql.slice(end)}`.trimEnd().replace(/\n;$/, ';'), button: 'Add GROUP BY' }); }
  }
  if (r.clauses.has('from')) {
    for (const rule of m.rules) if (r.tables.some((t) => t.table?.name === rule.table) && !new RegExp(`\\b${rule.column}\\b`, 'i').test(sql)) { const cond = rule.sql.replace(`${rule.table}.`, `${asOf(rule.table)}.`), fixed = addWhere(sql, cond); say({ id: `rule-${rule.column}`, level: 'warn', text: `Filter ${rule.table} by ${rule.column}.`, why: rule.why, ...(fixed ? { sql: fixed, button: 'Add the filter' } : {}) }); }
    const d = m.date; if (ask && d && r.tables.some((t) => t.table?.name === d.table) && !new RegExp(`${ask.period.from.slice(0, 4)}|date\\(`).test(sql) && !ask.by.includes('month')) { const col = `${asOf(d.table)}.${d.column}`, fixed = addWhere(sql, `${col} >= '${ask.period.from}' AND ${col} < '${ask.period.to}'`); say({ id: 'period', level: 'warn', text: `Limit the dates to ${ask.period.label}.`, why: 'Without dates, the query uses every order ever placed.', ...(fixed ? { sql: fixed, button: 'Add the dates' } : {}) }); }
    for (const f of ask?.filters ?? []) if (simple && known.length && !sql.toLowerCase().includes(f.value.toLowerCase())) { const dim = m.dims.find((x) => x.id === f.dim)!; const here = known.find((t) => t.table!.name === dim.table), fixed = here && addWhere(sql, `${here.as}.${dim.column} = '${f.value.replace(/'/g, "''")}'`); say({ id: `only-${f.value}`, level: 'warn', text: `The question is about ${f.value} only.`, why: here ? `Filter by ${dim.column}.` : `Join ${dim.table} and filter by ${dim.column}.`, ...(fixed ? { sql: fixed, button: `Keep only ${f.value}` } : {}) }); }
  }
  const shown = r.columns.filter((c) => known.some((t) => (!c.of || t.as.toLowerCase() === c.of.toLowerCase()) && t.table!.columns.some((x) => x.personal && x.name.toLowerCase() === c.name.toLowerCase())));
  if (shown.length) say({ id: 'personal', level: 'warn', text: `${[...new Set(shown.map((c) => c.name))].join(' and ')} can identify a person.`, why: 'Leave it out unless the question really needs it, and never put it in a report.' });
  if (/\/\s*(?:sum|count|total)\s*\(/i.test(sql) && !/nullif/i.test(sql)) say({ id: 'zero', level: 'idea', text: 'Protect the division from zero.', why: 'Put NULLIF(…, 0) around the part you divide by.' });
  if (/select\s+\*/i.test(sql) && r.clauses.has('from')) say({ id: 'star', level: 'idea', text: 'Pick the columns you need.', why: '* is fine for a first look, but it costs more and can show personal details.' });
  const ranks = ['fix', 'warn', 'idea']; return tips.sort((a, b) => ranks.indexOf(a.level) - ranks.indexOf(b.level) || Number(b.id === 'on') - Number(a.id === 'on'));
}
/** Where the writer is in the query, for the companion. */
export function stage(sql: string, m: Model): { at: 'empty' | 'select' | 'from' | 'join' | 'where' | 'group' | 'order' | 'whole'; read: Read } {
  const r = readSql(sql, m); if (r.empty) return { at: 'empty', read: r }; const s = sql.trim();
  if (/;$/.test(s) || r.clauses.has('order') || r.clauses.has('limit')) return { at: /;$/.test(s) ? 'whole' : 'order', read: r }; if (r.clauses.has('group')) return { at: 'group', read: r }; if (r.clauses.has('where')) return { at: 'where', read: r };
  if (r.clauses.has('join')) return { at: 'join', read: r }; if (r.clauses.has('from')) return { at: 'from', read: r }; return { at: 'select', read: r };
}
/** SQL explained clause by clause in plain words. */
export function explain(sql: string, m: Model): { part: string; text: string }[] {
  const r = readSql(sql, m), out: { part: string; text: string }[] = [], names = r.tables.filter((t) => t.table).map((t) => t.table!.name), main = names[0];
  if (r.ctes.length) out.push({ part: 'WITH', text: `Adds things up in ${r.ctes.length} separate steps first (${r.ctes.join(', ')}), so no row is counted twice.` });
  if (main) out.push({ part: 'FROM', text: `Starts from ${main}. ${tableOf(m, main)!.about}` });
  const joined = [...new Set(names.slice(1))].filter((n) => n !== main); if (joined.length) out.push({ part: 'JOIN', text: `Looks up details in ${joined.join(', ')}.` });
  const dates = [...new Set([...sql.matchAll(/'(\d{4}-\d\d-\d\d)'/g)].map((x) => x[1]))].sort(); if (r.clauses.has('where')) { const parts = [dates.length > 1 ? `dates from ${dates[0]} up to ${dates.at(-1)}` : '', ...[...new Set([...sql.matchAll(/(\w+)\s*=\s*'((?!\d{4}-)[^']+)'/g)].map((x) => `${x[1]} is ${x[2]}`))]].filter(Boolean); if (parts.length) out.push({ part: 'WHERE', text: `Keeps only rows where ${parts.join(', and ').replace('where dates from', 'the date is from')}.`.replace('where dates from', 'with dates from') }); }
  if (/case\s+when/i.test(sql) && dates.length > 2) out.push({ part: 'CASE', text: 'Puts each period in its own column, so you can compare them side by side.' });
  const group = /group\s+by\s+([^\n;]+)/i.exec(sql); if (group) out.push({ part: 'GROUP BY', text: `Gives one row for each ${group[1].replace(/strftime\('%Y-%m',[^)]*\)/gi, 'month').replace(/\b\w+\./g, '').trim()}.` });
  if (r.clauses.has('order')) out.push({ part: 'ORDER BY', text: /desc/i.test(sql) ? 'Puts the biggest first.' : 'Puts the rows in order.' });
  return out;
}
export const starter = (ask: Ask, m: Model) => { const f = metricOf(m, ask.metrics[0]); return f ? `-- ${ask.title}\n` : ''; };
