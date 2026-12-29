import { column } from './ask.ts';
import { bases, dimOf, metricOf, tableOf } from './model.ts';
import { shapes, SHAPES } from './findings.ts';
import type { Format, Item, Link, Model } from './types.ts';

export type Dax = { name: string; code: string; why: string; format: string };
const FORMAT: Record<Format, string> = { money: '$#,0', number: '#,0', percent: '0.0%', days: '0.0' };
/** Every measure the work needs, simplest first, so each one can be pasted in order. */
export function measures(items: Item[], m: Model): Dax[] {
  const out: Dax[] = [], add = (d: Dax) => { if (!out.some((o) => o.name === d.name)) out.push(d); }, used = [...new Set(items.flatMap((i) => i.ask.metrics))];
  const need = (id: string) => { const x = metricOf(m, id); if (!x) return; x.ratio?.forEach(need); add({ name: x.name, code: `${x.name} =\n${x.dax}`, why: x.about, format: FORMAT[x.format] }); };
  used.forEach(need);
  const compare = items.find((i) => i.ask.compare !== 'none')?.ask.compare; if (compare && m.date) for (const id of [...new Set(items.filter((i) => i.ask.compare !== 'none').map((i) => i.ask.metrics[0]))]) {
    const x = metricOf(m, id), then = compare === 'year' ? 'last year' : 'before', shift = compare === 'year' ? "SAMEPERIODLASTYEAR('Date'[Date])" : "DATEADD('Date'[Date], -1, QUARTER)";
    add({ name: `${x.name} ${then}`, code: `${x.name} ${then} =\nCALCULATE([${x.name}], ${shift})`, why: `The same measure ${compare === 'year' ? 'one year earlier' : 'one quarter earlier'}, so the two can stand side by side.`, format: FORMAT[x.format] });
    if (x.format === 'percent') add({ name: `${x.name} change`, code: `${x.name} change =\n[${x.name}] - [${x.name} ${then}]`, why: 'The difference in points. A percentage of a percentage confuses people.', format: '+0.0%;-0.0%' });
    else add({ name: `${x.name} change %`, code: `${x.name} change % =\nDIVIDE([${x.name}] - [${x.name} ${then}], ABS([${x.name} ${then}]))`, why: 'How much it moved. DIVIDE leaves the cell empty instead of showing an error.', format: '+0.0%;-0.0%' });
  }
  return out;
}
export function dateTable(m: Model): string { const y0 = m.first.slice(0, 4), last = new Date(Date.parse(m.today) - 86_400_000).getUTCFullYear(); return `Date =\nADDCOLUMNS(\n    CALENDAR(DATE(${y0}, 1, 1), DATE(${last}, 12, 31)),\n    "Year", YEAR([Date]),\n    "Quarter", "Q" & QUARTER([Date]),\n    "Month", FORMAT([Date], "MMM YYYY"),\n    "Month order", YEAR([Date]) * 100 + MONTH([Date])\n)`; }
export type Relation = { from: string; to: string; kind: string; note: string };
/** The links to create in Power BI, and the ones to avoid. */
export function relations(m: Model, tables: string[]): Relation[] {
  const seen = new Set<string>(), key = (l: Link) => [l.from, l.to].sort().join();
  const list = m.links.filter((l) => tables.includes(l.from) && tables.includes(l.to) && !l.none).flatMap((l): Relation[] => { if (seen.has(key(l))) return []; seen.add(key(l)); const single = tableOf(m, l.from)?.key === l.fromCol; return [{ from: `${l.from}[${l.fromCol}]`, to: `${l.to}[${l.toCol}]`, kind: single ? 'One to one' : 'Many to one', note: single ? 'Both sides have each order once. Let both tables filter each other.' : `Let ${l.to} filter ${l.from}, and not the other way round.` }]; });
  if (m.date && tables.includes(m.date.table)) list.unshift({ from: `${m.date.table}[${m.date.column}]`, to: 'Date[Date]', kind: 'Many to one', note: 'Mark Date as a date table. The comparisons with last year need it.' });
  return list;
}
export type Visual = { title: string; visual: string; fields: string; why: string };
const PBI: Record<string, string> = { number: 'Card (new)', line: 'Line chart', bar: 'Clustered bar chart', change: 'Clustered bar chart with two measures', dots: 'Scatter chart', grid: 'Matrix with background color', table: 'Table' };
/** The page to build in Power BI, visual by visual. */
export function page(items: Item[], m: Model): Visual[] {
  return items.filter((i) => i.result?.rows.length).map((i) => { const shape = i.shape ?? shapes(i.result!, m)[0].shape, by = i.ask.by.map((d) => (d === 'month' ? 'Date[Month]' : `${dimOf(m, d)!.table}[${dimOf(m, d)!.column}]`)), then = i.ask.compare === 'year' ? ' last year' : ' before'; return { title: i.ask.title, visual: PBI[shape], fields: [...by, ...i.ask.metrics.slice(0, shape === 'number' ? 4 : 2).flatMap((x) => [`[${metricOf(m, x).name}]`, ...(shape === 'change' && x === i.ask.metrics[0] ? [`[${metricOf(m, x).name}${then}]`] : [])])].join(', '), why: `Good for ${SHAPES[shape].good}.` }; });
}
export const slicers = (items: Item[], m: Model) => ['Date[Quarter]', ...new Set(items.flatMap((i) => [...i.ask.filters.map((f) => f.dim), ...i.ask.by]).flatMap((d) => { const x = dimOf(m, d); return x ? [`${x.table}[${x.column}]`] : []; }))].slice(0, 4);
export const THEME = { name: 'COMPASS', dataColors: ['#2A63B8', '#B0307F', '#B7791F', '#1F8A78', '#6B5BC2', '#C4532D'], background: '#FFFFFF', foreground: '#14284B', tableAccent: '#2A63B8', good: '#1F7A4D', neutral: '#8A97AB', bad: '#B3261E' };
/** Everything for Power BI in one text file. */
export function pack(name: string, items: Item[], m: Model): string {
  const tables = [...new Set(items.flatMap((i) => i.ask.metrics.flatMap((x) => bases(m, x).map((b) => b.fact!)).concat(i.ask.by.flatMap((d) => dimOf(m, d)?.table ?? []))))]; if (m.date && !tables.includes(m.date.table)) tables.push(m.date.table); for (const l of m.links) if (tables.includes(l.from) && !l.none && !tables.includes(l.to)) tables.push(l.to);
  return [`// ${name}: measures and setup for Power BI`, '// Made by COMPASS. The measures were not run in Power BI, so check each one against the numbers in COMPASS.', '', '// 1. Date table (Modeling, New table)', dateTable(m), '', '// 2. Links between tables (Model view)', ...relations(m, tables).map((r) => `// ${r.from} -> ${r.to}, ${r.kind.toLowerCase()}. ${r.note}`), '', '// 3. Measures (Modeling, New measure), in this order', ...measures(items, m).flatMap((d) => [`// ${d.why} Format: ${d.format}`, d.code, '']), '// 4. The page', ...page(items, m).map((v) => `// ${v.title} ${v.visual}: ${v.fields}`), `// Slicers: ${slicers(items, m).join(', ')}`, ''].join('\n');
}
export { column };
