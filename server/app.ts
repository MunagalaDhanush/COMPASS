import { z } from 'zod';
import { assist } from './assist.ts';
import type { Model } from './models.ts';

const question = z.object({
  question: z.string().trim().min(2).max(500), step: z.string().max(20).default(''), facts: z.array(z.string().max(4_000)).max(60).default([]),
  history: z.array(z.object({ question: z.string().max(500), answer: z.string().max(2_000) })).max(4).default([]),
});
export const MAX_BODY = 260_000;
class Refused extends Error { readonly status: number; constructor(status: number, message: string) { super(message); this.status = status; } }

/** What went wrong with the AI service, in words a user can act on. */
function explain(error: unknown): Refused {
  const status = (error as { statusCode?: number })?.statusCode;
  // Only the kind of failure is logged, never the question or the work.
  console.error('AI request failed', status ?? (error as Error)?.name ?? 'unknown');
  if (status === 401 || (status === 400 && /api key/i.test(String((error as Error).message)))) return new Refused(502, 'The AI key was not accepted.');
  if (status === 403) return new Refused(502, 'The AI service refused the request.');
  if (status === 404) return new Refused(502, 'This AI model is not available any more.');
  if (status === 429) return new Refused(502, 'The AI limit was reached. Wait a minute and try again.');
  return new Refused(502, 'The AI service did not give a usable answer.');
}
/** The whole API as one function from request to response, so it can be tested without a network. */
export function createApp(model: Model | null) {
  return async (request: Request): Promise<Response> => {
    const say = (data: object, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
    try {
      const route = `${request.method} ${new URL(request.url).pathname}`;
      if (route === 'GET /api/health') return say({ ai: !!model, model: model?.name ?? null, free: model?.free ?? false });
      if (route !== 'POST /api/assist') throw new Refused(404, 'Not found.');
      if (!model) throw new Refused(503, 'AI is not set up.');
      // Asking for JSON stops other websites from posting here through a visitor's browser.
      if (!request.headers.get('content-type')?.includes('application/json')) throw new Refused(415, 'Send JSON.');
      const text = await request.text(); if (text.length > MAX_BODY) throw new Refused(413, 'That is too much text for one request.');
      let data: unknown; try { data = JSON.parse(text); } catch { throw new Refused(400, 'The request could not be read.'); }
      const p = question.safeParse(data); if (!p.success) throw new Refused(400, 'Something is missing or too long.');
      return say(await assist(p.data, model).catch((e) => { throw explain(e); }));
    } catch (error) { const r = error instanceof Refused ? error : new Refused(500, 'Something went wrong.'); return say({ error: r.message }, r.status); }
  };
}
