import type { Data } from '../../engine/sample.ts';
import type { Result } from '../../engine/types.ts';
import type { Db } from './db-core.ts';

const LIMIT = 15_000;
/** The database runs beside the page, so a slow query never freezes it. A query that takes too long is stopped. */
export async function openDb(data: Data | null): Promise<Db> {
  let worker: Worker, ready: Promise<unknown>, n = 0; const waiting = new Map<number, { ok(r: Result): void; no(e: Error): void }>();
  const send = (body: object) => new Promise<Result>((ok, no) => { const id = ++n; waiting.set(id, { ok, no }); worker.postMessage({ id, ...body }); });
  const start = () => { worker = new Worker(new URL('./db.task.ts', import.meta.url), { type: 'module' }); worker.onmessage = ({ data: { id, result, error } }) => { const w = waiting.get(id); waiting.delete(id); if (error) w?.no(new Error(error)); else w?.ok(result); }; worker.onerror = () => { for (const w of waiting.values()) w.no(new Error('The database could not start in this browser.')); waiting.clear(); }; ready = send({ load: { data } }); };
  start(); await ready!;
  return {
    async run(sql) { await ready; let timer = 0; const stop = new Promise<never>((_, no) => { timer = window.setTimeout(() => { worker.terminate(); waiting.clear(); start(); no(new Error('This query took more than 15 seconds, so it was stopped. A join without ON is the usual reason.')); }, LIMIT); }); try { return await Promise.race([send({ sql }), stop]); } finally { clearTimeout(timer); } },
    close: () => worker.terminate(),
  };
}
