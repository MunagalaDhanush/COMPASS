import type { Space } from '../../engine/types.ts';
/** Work is kept in this browser with IndexedDB. If the browser refuses, it lasts until the tab closes. */
const memory = new Map<string, Space>(); let base: Promise<IDBDatabase | null> | undefined;
const open = () => (base ??= new Promise((done) => { try { const r = indexedDB.open('compass', 1); r.onupgradeneeded = () => r.result.createObjectStore('work', { keyPath: 'id' }); r.onsuccess = () => done(r.result); r.onerror = () => done(null); r.onblocked = () => done(null); } catch { done(null); } }));
async function act<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> { const db = await open(); if (!db) return; return new Promise((ok) => { try { const r = f(db.transaction('work', mode).objectStore('work')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(undefined); } catch { ok(undefined); } }); }
export const all = async (): Promise<Space[]> => { const kept = await act('readonly', (s) => s.getAll() as IDBRequest<Space[]>); return (kept ?? [...memory.values()]).filter((x) => x && Array.isArray(x.items)).sort((a, b) => b.made.localeCompare(a.made)); };
export async function save(x: Space): Promise<void> { memory.set(x.id, x); await act('readwrite', (s) => s.put(x)); }
export async function remove(id: string): Promise<void> { memory.delete(id); await act('readwrite', (s) => s.delete(id) as unknown as IDBRequest<undefined>); }
