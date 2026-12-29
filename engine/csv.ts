import type { Cell } from './types.ts';
/** Reads a CSV or tab-separated file, with quotes and line breaks inside quotes. */
export function readCsv(text: string): { columns: string[]; rows: Cell[][] } {
  const s = text.replace(/^\uFEFF/, ''), head = s.slice(0, s.search(/\r?\n|$/)), mark = [',', '\t', ';'].map((m) => [m, head.split(m).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const out: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"' && !cell) quoted = true; else if (c === mark) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); if (row.some((x) => x.trim())) out.push(row); row = []; cell = ''; } else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) out.push(row);
  const seen = new Map<string, number>(), columns = (out[0] ?? []).map((h, i) => { let n = h.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '') || `column_${i + 1}`; if (/^\d/.test(n)) n = `c_${n}`; const k = (seen.get(n) ?? 0) + 1; seen.set(n, k); return k > 1 ? `${n}_${k}` : n; });
  return { columns, rows: out.slice(1).map((r) => columns.map((_, i) => { const v = (r[i] ?? '').trim(); return v === '' || /^(?:null|n\/a|nan)$/i.test(v) ? null : v; })) };
}
const NUM = /^[-(]?\s*[$€£]?\s*[-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*%?\)?$/;
export const asNumber = (v: string) => { const n = Number(v.replace(/[$€£,%()\s]/g, '')); return /^\(.*\)$/.test(v) ? -n : n; };
/** Dates become YYYY-MM-DD. For 03/04/2026 the order is taken from the whole column. */
export function dateReader(values: string[]): ((v: string) => string | null) | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/, slash = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})(?:\s.*)?$/, two = (x: string | number) => String(x).padStart(2, '0');
  if (values.every((v) => iso.test(v))) return (v) => { const m = iso.exec(v); return m && +m[2] <= 12 && +m[3] <= 31 ? `${m[1]}-${two(m[2])}-${two(m[3])}` : null; };
  if (values.every((v) => slash.test(v))) { const dayFirst = values.some((v) => +slash.exec(v)![1] > 12); return (v) => { const m = slash.exec(v); if (!m) return null; const [d, mo] = dayFirst ? [m[1], m[2]] : [m[2], m[1]]; return +mo <= 12 && +d <= 31 ? `${m[3]}-${two(mo)}-${two(d)}` : null; }; }
  return null;
}
export const isNumeric = (values: string[]) => values.length > 0 && values.every((v) => NUM.test(v)) && !values.some((v) => /^0\d+$/.test(v));
export const toCsv = (columns: string[], rows: Cell[][]) => [columns, ...rows].map((r) => r.map((v) => { let s = v === null ? '' : String(v); if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\n');
