import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { MockLanguageModelV4 } from 'ai/test';
import { createApp } from '../server/app.ts';
import { limiter } from '../server/limit.ts';
import { model, type Model } from '../server/models.ts';
import handler from '../server/vercel.ts';

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
const says = (reply: object): Model => ({ name: 'stand-in', free: false, language: new MockLanguageModelV4({ doGenerate: async () => ({ content: [{ type: 'text', text: JSON.stringify(reply) }], finishReason: { unified: 'stop', raw: 'stop' }, usage, warnings: [] }) }) });
const post = async (m: Model | null, body: unknown, path = 'assist', type = 'application/json') => { const r = await createApp(m)(new Request(`http://localhost/api/${path}`, { method: 'POST', headers: { 'content-type': type }, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, body: (await r.json()) as any }; };

test('statements need a real quote and known numbers', async () => {
  const s = (text: string, source: number, quote: string) => ({ text, source, quote });
  const { body } = await post(says({ next: ['Why?', 'x'.repeat(200)], statements: [s('Profit fell.', 1, 'Profit was down'), s('It fell 90%.', 1, 'Profit was down'), s('Made up.', 1, 'not there'), s('Hm.', 99, 'nothing')] }), { question: 'What happened?', facts: ['Result: Profit was down 17%.'] });
  assert.deepEqual(body, { parts: [{ text: 'Profit fell.', from: 'work' }], removed: 3, next: ['Why?'] });
});
test('bad requests and AI failures get a clear answer', async () => {
  assert.equal((await post(null, { question: 'Hello' })).status, 503); assert.equal((await post(says({}), { question: '' })).status, 400); assert.equal((await post(says({}), '{')).status, 400); assert.equal((await post(says({}), {}, 'assist', 'text/plain')).status, 415); assert.equal((await post(says({}), 'x'.repeat(260_001))).status, 413); assert.equal((await post(says({}), {}, 'other')).status, 404);
  const broken: Model = { name: 'x', free: false, language: new MockLanguageModelV4({ doGenerate: async () => { throw Object.assign(new Error('no'), { statusCode: 429 }); } }) }; assert.match((await post(broken, { question: 'Hello' })).body.error, /limit/);
});
test('AI is off without a key, and the free plan is marked', () => { assert.equal(model({}), null); assert.equal(model({ GEMINI_API_KEY: 'x' })!.free, true); assert.equal(model({ GEMINI_API_KEY: 'x', GEMINI_PAID: 'true' })!.free, false); });
test('the public API refuses other sites and too many requests', async () => {
  let time = 0; const allow = limiter(1, 100, () => time); assert.deepEqual([allow('a'), allow('a'), allow('b')], [true, false, true]); time = 100; assert.ok(allow('a'));
  const server = createServer((q, r) => void handler(q, r)).listen(0), site = `http://localhost:${(server.address() as AddressInfo).port}`, send = (origin?: string) => fetch(`${site}/api/assist`, { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: '{}' }).then((r) => r.status);
  try { assert.equal((await fetch(`${site}/api/health`)).status, 200); assert.equal(await send(), 403); assert.equal(await send('https://example.com'), 403); for (let i = 0; i < 30; i++) assert.notEqual(await send(site), 429); assert.equal(await send(site), 429); } finally { server.close(); }
});
