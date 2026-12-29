import initSqlJs from 'sql.js/dist/sql-wasm-browser.js';
import wasm from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type { Database } from 'sql.js';
import { fill, run } from './db-core.ts';
let db: Database;
self.onmessage = async ({ data: { id, load, sql } }: MessageEvent) => {
  try { if (load) { db = fill(await initSqlJs({ locateFile: () => wasm }), load.data); postMessage({ id }); } else postMessage({ id, result: run(db, sql) }); } catch (e) { postMessage({ id, error: e instanceof Error ? e.message : String(e) }); }
};
