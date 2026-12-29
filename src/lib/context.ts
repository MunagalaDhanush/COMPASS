import type { Now } from '../../engine/advise.ts';
import { metricOf } from '../../engine/model.ts';
import { findings, groupLines } from '../../engine/findings.ts';
/** What the AI may see: names of tables and columns, the brief, and results already on the screen. Never whole tables, and never personal columns. */
export function contextFor({ space: s, model: m, sql, error, item }: Now): string[] {
  if (!s || !m) return []; const b = s.brief, out: string[] = [], hidden = new Set(m.tables.flatMap((t) => t.columns.filter((c) => c.personal).map((c) => c.name)));
  if (b) out.push(`Brief: ${b.goal} Period: ${b.period.label}. For: ${b.audience}. Assumptions: ${b.unclear.map((u) => u.assume).join(' ')}`);
  for (const t of m.tables) out.push(`Table ${t.name}: ${t.about} ${t.avoid ? `Do not use it. ${t.avoid}` : ''} Columns: ${t.columns.map((c) => `${c.name} (${c.type}${c.note ? `, ${c.note}` : ''}${c.values && c.values.length <= 12 ? `, values ${c.values.join(', ')}` : ''})`).join('; ')}`);
  if (m.links.length) out.push(`Links: ${m.links.map((l) => `${l.from}.${l.fromCol} = ${l.to}.${l.toCol}`).join('; ')}`);
  for (const id of new Set(s.items.flatMap((i) => i.ask.metrics))) { const x = metricOf(m, id); if (x) out.push(`Measure ${x.name}: ${x.about}${x.row ? ` Formula: ${x.row}` : ''}`); }
  for (const i of s.items) if (i.result) { const keep = i.result.columns.map((c, k) => [c, k] as const).filter(([c]) => !hidden.has(c.toLowerCase())); out.push(`Result for “${i.ask.title}”: ${findings(i.result, m, i.ask).map((f) => f.text).join(' ')} Rows: ${keep.map(([c]) => c).join(', ')} | ${i.result.rows.slice(0, 24).map((r) => keep.map(([, k]) => r[k] ?? 'none').join(', ')).join(' | ')}`); }
  out.push(...s.items.flatMap((i) => (i.result ? groupLines(i.result, m, i.ask, hidden) : [])).slice(0, 24));
  if (item) out.push(`The question being worked on: ${item.ask.title}`); if (sql.trim()) out.push(`SQL in the editor: ${sql}`); if (error) out.push(`The last error: ${error}`);
  if (s.notes.length) out.push(`Story so far: ${s.notes.slice(-20).map((n) => n.text).join(' ')}`); return out.map((x) => x.slice(0, 3900)).slice(0, 60);
}
