import { asNumber, dateReader, isNumeric, readCsv } from './csv.ts';
import { sampleData, SAMPLE_PARTS, type Data } from './sample.ts';
import type { Cell, Column, Dim, Link, Metric, Model, Table } from './types.ts';

const PERSONAL = /(?:^|_)(?:e?mail|phone|mobile|address|full_?name|first_?name|last_?name|surname|ssn|birth|dob|passport|card|iban)(?:_|$)/;
const nextDay = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10);
export const words = (s: string) => s.replace(/_/g, ' ').trim();
const title = (s: string) => { const w = words(s); return w.charAt(0).toUpperCase() + w.slice(1); };

function study(name: string, columns: string[], rows: Cell[][]): Column[] {
  return columns.map((c, i) => {
    const seen = new Set<Cell>(); let missing = 0, number = true, date = true;
    for (const r of rows) { const v = r[i]; if (v === null) { missing++; continue; } seen.add(v); if (typeof v !== 'number') number = false; if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(v)) date = false; }
    const type = !seen.size ? 'text' : number ? 'number' : date ? 'date' : 'text', personal = PERSONAL.test(c) || (name === 'customers' && c === 'name');
    return { name: c, type, missing: rows.length ? missing / rows.length : 0, distinct: seen.size, ...(personal ? { personal: true } : {}), ...(type === 'text' && !personal && seen.size <= 40 ? { values: [...seen].map(String).sort() } : {}) } as Column;
  });
}
const span = (columns: Column[], rows: Cell[][], prefer?: string) => { const i = Math.max(0, prefer ? columns.findIndex((c) => c.name === prefer) : columns.findIndex((c) => c.type === 'date')); if (columns[i]?.type !== 'date') return {}; let from = '9999', to = ''; for (const r of rows) { const v = r[i] as string | null; if (v) { if (v < from) from = v; if (v > to) to = v; } } return to ? { from, to } : {}; };

export function sampleModel(data: Data = sampleData()): Model {
  const { notes, ...parts } = SAMPLE_PARTS;
  const tables = Object.entries(data).map(([name, d]): Table => {
    const n = notes[name], columns = study(name, d.columns, d.rows).map((c) => ({ ...c, ...(n.columns?.[c.name] ? { note: n.columns[c.name] } : {}), ...(n.personal?.includes(c.name) ? { personal: true, values: undefined } : {}) }));
    return { name, about: n.about, rows: d.rows.length, key: n.key, columns, avoid: n.avoid, ...(name === 'products' ? {} : span(columns, d.rows)) };
  });
  return { tables, ...parts, first: '2025-01-01', today: '2026-12-01' };
}

/** Clean up files a person brought: numbers and dates get their real type, and nothing is thrown away. */
export function readFiles(files: { name: string; text: string }[]): Data {
  const data: Data = {};
  for (const f of files) {
    const { columns, rows } = readCsv(f.text); if (!columns.length || !rows.length) throw new Error(`${f.name} has no rows to read.`);
    columns.forEach((_, i) => {
      const values = rows.map((r) => r[i]).filter((v): v is string => v !== null) as string[]; if (!values.length) return;
      if (isNumeric(values)) { for (const r of rows) if (r[i] !== null) r[i] = asNumber(String(r[i])); return; }
      const read = dateReader(values); if (read) for (const r of rows) if (r[i] !== null) r[i] = read(String(r[i]));
    });
    let name = f.name.replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'table'; if (/^\d/.test(name)) name = `t_${name}`; let n = name, k = 2; while (data[n]) n = `${name}_${k++}`;
    data[n] = { columns, rows };
  }
  return data;
}
const isId = (c: string) => /(?:^|_)(?:id|key|code|no|number)$/.test(c);
/** Work out keys, links, measures and groupings from the files alone. It is a first guess, and the app says so. */
export function guessModel(data: Data, fixed?: Link[]): Model {
  const tables = Object.entries(data).map(([name, d]): Table => {
    const columns = study(name, d.columns, d.rows), key = columns.find((c) => c.distinct === d.rows.length && !c.missing && (isId(c.name) || c.name === 'id'))?.name;
    return { name, about: `${d.rows.length.toLocaleString('en-US')} rows from your file.`, rows: d.rows.length, key, columns, ...span(columns, d.rows) };
  });
  const links: Link[] = fixed ? [...fixed] : [];
  if (!fixed) for (const a of tables) for (const c of a.columns) {
    if (c.name === a.key) continue;
    for (const b of tables) {
      if (a === b || !b.key) continue; const stem = b.name.replace(/ies$/, 'y').replace(/s$/, ''); if (!(c.name === b.key && c.name !== 'id') && !(b.key === 'id' && c.name === `${stem}_id`)) continue;
      const ids = new Set(data[b.name].rows.map((r) => r[data[b.name].columns.indexOf(b.key!)])), i = data[a.name].columns.indexOf(c.name), rows = data[a.name].rows.slice(0, 2000), hit = rows.filter((r) => r[i] === null || ids.has(r[i])).length;
      if (hit / Math.max(1, rows.length) > 0.8) links.push({ from: a.name, fromCol: c.name, to: b.name, toCol: b.key });
    }
  }
  const facts = [...tables].sort((a, b) => b.rows - a.rows), dated = facts.flatMap((t) => t.columns.filter((c) => c.type === 'date').map((c) => ({ table: t.name, column: c.name, rows: t.rows, goodName: /order|sale|invoice|date|month|day/.test(c.name) ? 1 : 0, reach: tables.filter((x) => route(links, x.name, t.name)).length }))).sort((a, b) => b.reach - a.reach || b.rows - a.rows || b.goodName - a.goodName)[0];
  const metrics: Metric[] = [], dims: Dim[] = [];
  for (const t of facts) {
    const dimension = links.some((l) => l.to === t.name) && !links.some((l) => l.from === t.name) && t !== facts[0];
    for (const c of t.columns) {
      if (c.type === 'number' && !isId(c.name) && c.name !== t.key && !dimension && !/^(?:year|month|day|lat|lon|latitude|longitude|zip|postcode)$/.test(c.name) && !links.some((l) => l.from === t.name && l.fromCol === c.name)) {
        const mean = /(?:pct|percent|rate|ratio|price|score|age|rating|avg|average|temp)/.test(c.name), money = /(?:amount|revenue|sales|cost|price|profit|spend|total|budget|refund|salary|fee)/.test(c.name), id = `${t.name}_${c.name}`;
        metrics.push({ id, name: mean ? `Average ${words(c.name)}` : title(c.name), about: `${mean ? 'The average' : 'The total'} of ${c.name} in ${t.name}.`, words: [words(c.name), ...words(c.name).split(' ').filter((w) => w.length > 3)], format: money ? 'money' : /pct|percent/.test(c.name) ? 'percent' : 'number', good: 'none', fact: t.name, how: mean ? 'avg' : 'sum', row: `${t.name}.${c.name}`, dax: `${mean ? 'AVERAGE' : 'SUM'}(${t.name}[${c.name}])` });
      }
      if (c.type === 'text' && !c.personal && (c.distinct ?? 0) > 1 && (c.distinct ?? 0) <= 60 && !isId(c.name)) { const taken = dims.some((d) => d.id === c.name); dims.push({ id: taken ? `${t.name}_${c.name}` : c.name, name: taken ? `${title(t.name)} ${words(c.name)}` : title(c.name), many: `${words(c.name)}${/s$/.test(c.name) ? '' : 's'}`, words: [words(c.name)], table: t.name, column: c.name }); }
    }
    if (!dimension) metrics.push({ id: `${t.name}_rows`, name: `Number of ${words(t.name)}`, about: `How many rows ${t.name} has.`, words: [words(t.name), `number of ${words(t.name)}`], format: 'number', good: 'none', fact: t.name, how: t.key ? 'count' : 'sum', row: t.key ? `${t.name}.${t.key}` : '1', dax: `COUNTROWS(${t.name})` });
  }
  const own: Model['own'] = {}; for (const t of tables) if (dated && t.name !== dated.table && !route(links, t.name, dated.table)) { const d = t.columns.find((c) => c.type === 'date'); if (d) own[t.name] = { date: `${t.name}.${d.name}` }; }
  const at = dated && tables.find((t) => t.name === dated.table), rows = at ? data[at.name].rows.map((r) => r[data[at.name].columns.indexOf(dated.column)] as string).filter(Boolean).sort() : [];
  return { tables, links, metrics, dims, ...(dated ? { date: { table: dated.table, column: dated.column } } : {}), rules: [], own, first: rows[0] ?? '2000-01-01', today: rows.length ? nextDay(rows.at(-1)!) : '2100-01-01' };
}
/** The steps from one table to another that only go from many rows to one, so nothing is counted twice. */
export function route(links: Link[], from: string, to: string): Link[] | null {
  if (from === to) return []; const queue: { at: string; path: Link[] }[] = [{ at: from, path: [] }], seen = new Set([from]);
  while (queue.length) { const { at, path } = queue.shift()!; for (const l of links) if (l.from === at && !seen.has(l.to)) { const p = [...path, l]; if (l.to === to) return p; seen.add(l.to); queue.push({ at: l.to, path: p }); } }
  return null;
}
/** "the West", but "Online". */
export const spoken = (f: { dim: string; value: string }) => (/^(?:north|south|east|west|midwest|north-?east|north-?west|south-?east|south-?west)$/i.test(f.value) ? `the ${f.value}` : f.value);
export const metricOf = (m: Model, id: string) => m.metrics.find((x) => x.id === id)!;
export const dimOf = (m: Model, id: string): Dim | undefined => m.dims.find((x) => x.id === id);
export const tableOf = (m: Model, name: string) => m.tables.find((t) => t.name.toLowerCase() === name.toLowerCase());
/** The simple measures a measure is made of. */
export const bases = (m: Model, id: string): Metric[] => { const x = metricOf(m, id); return x.ratio ? x.ratio.flatMap((r) => bases(m, r)) : [x]; };
/** Can this measure be split by this grouping without counting anything twice? */
export function splits(m: Model, metric: string, dim: string): boolean {
  if (dim === 'month') return bases(m, metric).every((b) => !!dateOf(m, b.fact!));
  const d = dimOf(m, dim); return !!d && bases(m, metric).every((b) => !!m.own[b.fact!]?.dims?.[dim] || (!m.own[b.fact!]?.dims && !!route(m.links, b.fact!, d.table)));
}
export const dateOf = (m: Model, fact: string) => m.own[fact]?.date ?? (m.date && route(m.links, fact, m.date.table) ? `${m.date.table}.${m.date.column}` : null);
