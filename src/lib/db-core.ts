import type { Database, SqlJsStatic } from 'sql.js';
import { sampleData, type Data } from '../../engine/sample.ts';
import { readOnly } from '../../engine/sql.ts';
import type { Cell, Result } from '../../engine/types.ts';

export const MOST_ROWS = 1000;
export type Load = { data: Data | null };
/** Fills the database and then locks it, so queries can only read. */
export function fill(SQL: SqlJsStatic, data: Data | null): Database {
  const db = new SQL.Database(); db.run('BEGIN');
  for (const [name, t] of Object.entries(data ?? sampleData())) { db.run(`CREATE TABLE "${name}" (${t.columns.map((c) => `"${c}"`).join(', ')})`); const add = db.prepare(`INSERT INTO "${name}" VALUES (${t.columns.map(() => '?').join(', ')})`); for (const r of t.rows) add.run(r); add.free(); }
  db.run('COMMIT'); db.run('PRAGMA query_only = 1'); return db;
}
export function run(db: Database, sql: string): Result {
  const no = readOnly(sql); if (no) throw new Error(no); const start = performance.now(), s = db.prepare(sql), rows: Cell[][] = []; let more = false;
  try { while (s.step()) { if (rows.length >= MOST_ROWS) { more = true; break; } rows.push(s.get() as Cell[]); } return { columns: s.getColumnNames(), rows, ms: Math.max(1, Math.round(performance.now() - start)), more }; } finally { s.free(); }
}
export interface Db { run(sql: string): Promise<Result>; close(): void }
