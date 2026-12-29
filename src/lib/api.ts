export type Health = { ai: boolean; model: string | null; free: boolean };
export const OFF: Health = { ai: false, model: null, free: false };
export const FREE_PLAN = 'On this plan, Google may use what you send to improve its products, and people may read it. Do not use it for confidential work.';
export type Said = { parts: { text: string; from: 'work' | 'help' }[]; removed: number; next: string[] };
/** Without a server, for example as a single page, the app works with AI switched off. */
export async function health(): Promise<Health> { try { const b = await (await fetch('/api/health')).json(); return { ai: b.ai === true, model: b.model ?? null, free: b.free === true }; } catch { return OFF; } }
export async function assist(body: { question: string; step: string; facts: string[]; history: { question: string; answer: string }[] }): Promise<Said> {
  let reply: Response; try { reply = await fetch('/api/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('The server could not be reached.'); }
  const data = await reply.json().catch(() => ({})); if (!reply.ok) throw new Error(data.error ?? 'Something went wrong.'); return data as Said;
}
