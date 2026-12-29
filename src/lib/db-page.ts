import initSqlJs from 'sql.js/dist/sql-asm.js';
import type { Data } from '../../engine/sample.ts';
import { fill, run, type Db } from './db-core.ts';
/** The same database, on the page itself. Used when the whole site is one file. */
export async function openDb(data: Data | null): Promise<Db> { await new Promise((r) => setTimeout(r, 60)); const db = fill(await initSqlJs(), data); return { run: async (sql) => { await new Promise((r) => setTimeout(r, 20)); return run(db, sql); }, close: () => db.close() }; }
