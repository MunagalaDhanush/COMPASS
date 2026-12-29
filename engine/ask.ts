import { bases, dateOf, dimOf, metricOf, route } from './model.ts';
import type { Ask, Metric, Model, Period } from './types.ts';

const quote = (s: string) => `'${s.replace(/'/g, "''")}'`;
const move = (d: string, years: number, months: number) => { const [y, m, day] = d.split('-').map(Number); return new Date(Date.UTC(y + years, m - 1 + months, day)).toISOString().slice(0, 10); };
const months = (p: Period) => { const [a, b] = [p.from, p.to].map((d) => d.split('-').map(Number)); return (b[0] - a[0]) * 12 + b[1] - a[1]; };
/** The period to compare with, or null when the data does not reach back that far. */
export function earlier(m: Model, ask: Pick<Ask, 'period' | 'compare'>): Period | null {
  if (ask.compare === 'none') return null; const { period: p } = ask, n = Math.max(1, months(p));
  const q = ask.compare === 'year' ? { label: 'the same time a year earlier', from: move(p.from, -1, 0), to: move(p.to, -1, 0) } : { label: 'the period before', from: move(p.from, 0, -n), to: p.from };
  return q.from >= m.first.slice(0, 8) + '01' && q.to <= p.from ? q : q.from >= m.first ? q : null;
}
export const column = (metric: Metric) => metric.id.replace(/^.*?_(?=rows$)/, 'number_of_');

/** Turn a question into SQL. Joins only go from many to one, and each fact table gets its own step. */
export function toSql(m: Model, ask: Ask): string {
  const wanted = ask.metrics.map((id) => metricOf(m, id)), base = [...new Map(wanted.flatMap((w) => bases(m, w.id)).map((b) => [b.id, b])).values()], bottom = wanted.flatMap((w) => (w.ratio ? bases(m, w.ratio[1]).map((b) => b.fact!) : [])), facts = [...new Set([...bottom, ...base.map((b) => b.fact!)])], old = earlier(m, ask);
  const part = (fact: string) => {
    const joins: string[] = [], joined = new Set([fact]), date = dateOf(m, fact);
    const reach = (table: string) => { for (const l of route(m.links, fact, table) ?? []) if (!joined.has(l.to)) { joined.add(l.to); joins.push(`${l.none ? 'LEFT ' : ''}JOIN ${l.to} ON ${l.to}.${l.toCol} = ${l.from}.${l.fromCol}`); } };
    const field = (dim: string) => { if (dim === 'month') { if (date) reach(date.split('.')[0]); return `strftime('%Y-%m', ${date})`; } const own = m.own[fact]?.dims?.[dim]; if (own) return own; const d = dimOf(m, dim)!; reach(d.table); const none = (route(m.links, fact, d.table) ?? []).find((l) => l.none)?.none; return none ? `COALESCE(${d.table}.${d.column}, ${quote(none)})` : `${d.table}.${d.column}`; };
    for (const b of base.filter((x) => x.fact === fact)) for (const [, t] of b.row!.matchAll(/([a-z_][a-z0-9_]*)\.[a-z_]/gi)) reach(t);
    if (date) reach(date.split('.')[0]);
    const keys = ask.by.map((d) => ({ name: dimOf(m, d)?.id ?? d, sql: field(d) })), inside = (p: Period) => `${date} >= '${p.from}' AND ${date} < '${p.to}'`;
    const filters = ask.filters.map((f) => `${field(f.dim)} = ${quote(f.value)}`);
    if (ask.only) filters.push(`${field(ask.only.dim)} IN (${ask.only.values.map(quote).join(', ')})`);
    for (const r of m.rules) if (route(m.links, fact, r.table)) { reach(r.table); filters.push(r.sql); }
    const total = (b: Metric, when?: Period) => { const row = when ? `CASE WHEN ${inside(when)} THEN ${b.row} END` : b.row!; return b.how === 'avg' ? `AVG(${row})` : b.how === 'count' ? `COUNT(DISTINCT ${row})` : `SUM(${row})`; };
    const where = [...(date ? [old ? (old.to === ask.period.from ? inside({ ...ask.period, from: old.from }) : `((${inside(ask.period)})\n    OR (${inside(old)}))`) : inside(ask.period)] : []), ...filters];
    return { joins, keys, total, where };
  };
  const sizes = old ? [ask.period, old] : [undefined], name = (id: string, i: number) => (i ? `${id}_before` : id);
  const show = (w: Metric, get: (b: Metric, i: number) => string, i: number): string => { if (!w.ratio) return get(w, i); const [a, b] = w.ratio.map((r) => show(metricOf(m, r), get, i)); return `${w.per ? `${w.per}.0 * ` : '1.0 * '}${a} / NULLIF(${b}, 0)`; };
  const digits = (w: Metric, sql: string) => (w.ratio ? `ROUND(${sql}, 2)` : w.format === 'money' ? `ROUND(${sql}, 0)` : w.how === 'avg' ? `ROUND(${sql}, 2)` : sql);
  const order = ask.by.includes('month') ? `ORDER BY ${ask.by.map((d) => (facts.length > 1 ? `${facts[0]}_total.${d}` : d)).join(', ')}` : ask.by.length ? `ORDER BY ${column(wanted[0])} DESC` : '', limit = ask.top ? `LIMIT ${ask.top}` : '';
  const block = (fact: string, list: string[]) => { const p = part(fact); return { p, sql: [`SELECT\n  ${[...p.keys.map((k) => `${k.sql} AS ${k.name}`), ...list].join(',\n  ')}`, `FROM ${fact}`, ...p.joins, p.where.length ? `WHERE ${p.where.join('\n  AND ')}` : '', p.keys.length ? `GROUP BY ${p.keys.map((k) => k.sql).join(', ')}` : ''].filter(Boolean).join('\n') }; };
  if (facts.length === 1) {
    const p = part(facts[0]), list = wanted.flatMap((w) => sizes.map((when, i) => `${digits(w, show(w, (b) => p.total(b, when), i))} AS ${name(column(w), i)}`));
    return [block(facts[0], list).sql, order, limit].filter(Boolean).join('\n') + ';';
  }
  const steps = facts.map((fact) => { const p = part(fact); return `${fact}_total AS (\n${block(fact, base.filter((b) => b.fact === fact).flatMap((b) => sizes.map((when, i) => `${p.total(b, when)} AS ${name(column(b), i)}`))).sql.replace(/^/gm, '  ')}\n)`; });
  const first = `${facts[0]}_total`, out = wanted.flatMap((w) => sizes.map((_, i) => `${digits(w, show(w, (b, k) => { const c = `${b.fact}_total.${name(column(b), k)}`; return b.fact === facts[0] || w.ratio?.[1] === b.id ? c : `COALESCE(${c}, 0)`; }, i))} AS ${name(column(w), i)}`));
  const keys = ask.by.map((d) => dimOf(m, d)?.id ?? d);
  return [`WITH ${steps.join(',\n')}`, `SELECT\n  ${[...keys.map((k) => `${first}.${k}`), ...out].join(',\n  ')}`, `FROM ${first}`, ...facts.slice(1).map((f) => (keys.length ? `LEFT JOIN ${f}_total ON ${keys.map((k) => `${f}_total.${k} = ${first}.${k}`).join(' AND ')}` : `CROSS JOIN ${f}_total`)), order, limit].filter(Boolean).join('\n') + ';';
}

/** Rewrites the parts of the SQL that differ between databases. */
export type Dialect = 'snowflake' | 'databricks' | 'oracle' | 'postgres' | 'sqlserver';
export const DIALECTS: { id: Dialect; name: string }[] = [{ id: 'snowflake', name: 'Snowflake' }, { id: 'databricks', name: 'Databricks' }, { id: 'oracle', name: 'Oracle' }, { id: 'postgres', name: 'PostgreSQL' }, { id: 'sqlserver', name: 'SQL Server' }];
export function translate(sql: string, to: Dialect): string {
  const month = (x: string) => ({ snowflake: `TO_CHAR(${x}, 'YYYY-MM')`, oracle: `TO_CHAR(${x}, 'YYYY-MM')`, postgres: `TO_CHAR(${x}, 'YYYY-MM')`, databricks: `DATE_FORMAT(${x}, 'yyyy-MM')`, sqlserver: `FORMAT(${x}, 'yyyy-MM')` })[to];
  let s = sql.replace(/strftime\('%Y-%m', ([\w.]+)\)/g, (_, x) => month(x)).replace(/(?:SUM|sum)\((CASE WHEN .+? THEN )?\(([\w.]+ > [\w.]+)\)( END)?\)/g, (_, a, c, z) => (a ? `SUM(${a}CASE WHEN ${c} THEN 1 ELSE 0 END${z})` : `SUM(CASE WHEN ${c} THEN 1 ELSE 0 END)`));
  if (to !== 'sqlserver') s = s.replace(/([<>=]) '(\d{4}-\d\d-\d\d)'/g, "$1 DATE '$2'");
  if (to === 'oracle') s = s.replace(/LIMIT (\d+)/g, 'FETCH FIRST $1 ROWS ONLY'); if (to === 'sqlserver') s = s.replace(/LIMIT (\d+)/g, 'OFFSET 0 ROWS FETCH NEXT $1 ROWS ONLY');
  return s;
}
