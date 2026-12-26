// The relay against a stand-in for the model service. No key, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Budget, NANO, TOTAL } from './budget.js';
import { USED_UP, costOf, relay, worstCase } from './relay.js';
import { LlmClient } from '../runtime/llm.js';

const SITE = 'https://atlas.example', KEY = 'test-key-not-real', NEVER = 1e9;
// Storage that is slow in an uneven way, as real storage can be; what is in it can be read back by a new instance.
const slow = (kept = new Map()) => { let n = 0; const pause = () => new Promise((r) => setTimeout(r, (n++ * 7) % 5)); return { kept, get: async (k) => { await pause(); return kept.get(k); }, put: async (k, v) => { await pause(); kept.set(k, v); } }; };
const reply = (content, stop_reason = 'end_turn', usage = { input_tokens: 4000, output_tokens: 200 }) => ({ type: 'message', role: 'assistant', content, stop_reason, usage });
const service = (answer = reply([{ type: 'text', text: 'Hello.' }])) => { const sent = []; const call = async (url, init) => { sent.push({ url, init, body: JSON.parse(init.body) }); if (answer instanceof Error) throw answer; return answer instanceof Response ? answer.clone() : Response.json(answer); }; return { sent, call }; };
const ask = (body, headers = {}) => new Request('https://relay.example/v1/chat/completions', { method: 'POST', headers: { Origin: SITE, 'CF-Connecting-IP': '192.0.2.7', 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const chat = (content = 'Where do researchers from Iran stay?', more = {}) => ({ model: 'any/model', stream: true, messages: [{ role: 'system', content: 'You are the guide.' }, { role: 'user', content }], ...more });
const setup = (options, answer) => { const storage = slow(), budget = new Budget(storage, options), s = service(answer); return { storage, budget, ...s, go: (request) => relay(request, { origins: [SITE], key: KEY, budget, call: s.call }) }; };

test('1. calls at the same moment cannot pass the total together', async () => {
  const each = worstCase(new TextEncoder().encode(JSON.stringify({})).length + 5000), storage = slow(), budget = new Budget(storage, { total: each * 7 + 1, calls: NEVER });
  const answers = await Promise.all(Array.from({ length: 200 }, (_, i) => budget.take(`v${i}`, each)));
  assert.equal(answers.filter((a) => a === 'ok').length, 7);
  assert.ok(storage.kept.get('spent') <= each * 7 + 1);
});
test('1. the same through the whole relay: the model service is not called once the total is reached', async () => {
  const usage = { input_tokens: 1500, output_tokens: 1000 }, r = setup({ total: 0.01 * NANO, calls: NEVER }, reply([{ type: 'text', text: 'Yes.' }], 'end_turn', usage));
  const bodies = await Promise.all(Array.from({ length: 60 }, async () => (await r.go(ask(chat()))).text()));
  assert.ok(r.sent.length * costOf(usage) <= 0.01 * NANO, 'what was really spent stays under the total');
  assert.equal(bodies.filter((b) => b.includes(USED_UP)).length, 60 - r.sent.length);
  assert.ok(r.sent.length > 0 && r.sent.length < 60);
});
test('2. no call can cost more than was taken for it', async () => {
  const r = setup({ calls: NEVER });
  for (const text of ['x', '这'.repeat(5000), '🧪'.repeat(9000), 'a"\\\n'.repeat(9000)]) await r.go(ask(chat(text)));
  for (const { init, body } of r.sent) {
    const bytes = new TextEncoder().encode(init.body).length;
    // A token has at least one byte; the longest answer is what the call allows.
    assert.ok(worstCase(bytes) >= costOf({ input_tokens: bytes, output_tokens: body.max_tokens }));
  }
  assert.equal(r.sent.length, 4);
});
for (const [name, answer] of [['fails', new Error('down')], ['answers with an error', new Response('{"error":"secret detail"}', { status: 529 })], ['does not say what it cost', reply([{ type: 'text', text: 'Hi.' }], 'end_turn', undefined)], ...[{ input_tokens: 0, output_tokens: 0 }, { input_tokens: 900, output_tokens: -900 }, { input_tokens: 900, output_tokens: 1, cache_read_input_tokens: -800 }].map((usage) => [`reports a use of ${Object.values(usage)}`, reply([{ type: 'text', text: 'Hi.' }], 'end_turn', usage)])]) test(`3. when the service ${name}, the worst case stays spent`, async () => {
  const r = setup({}, name === 'does not say what it cost' ? { ...answer, usage: undefined } : answer), response = await r.go(ask(chat())), text = await response.text();
  assert.equal(r.storage.kept.get('spent'), worstCase(new TextEncoder().encode(r.sent[0].init.body).length));
  assert.doesNotMatch(text, /secret|test-key/);
});
test('4 and 5. the sum is written before the call and read again by a relay that starts anew', async () => {
  const storage = slow(); let during;
  const r = { budget: new Budget(storage) };
  await relay(ask(chat()), { origins: [SITE], key: KEY, budget: r.budget, call: async () => { during = storage.kept.get('spent'); throw new Error('the relay stopped'); } });
  assert.ok(during > 0);
  storage.kept.set('spent', TOTAL - 1);
  assert.equal(await new Budget(slow(storage.kept)).take('someone', 2), 'total');
});
test('6. one visitor has a number of calls per hour, others are not touched, and it comes back', async () => {
  let clock = 0; const budget = new Budget(slow(), { calls: 3, now: () => clock });
  const take = (who) => budget.take(who, 1);
  assert.deepEqual([await take('a'), await take('a'), await take('a'), await take('a'), await take('b')], ['ok', 'ok', 'ok', 'visitor', 'ok']);
  clock = 3600_001; assert.equal(await take('a'), 'ok');
  assert.equal(budget.visits.size, 1, 'who is older than an hour is forgotten');
});
test('the real cost replaces the worst case', async () => {
  const r = setup(); await (await r.go(ask(chat()))).text();
  assert.equal(r.storage.kept.get('spent'), 4000 * 100 + 200 * 500); // $0.10 and $0.50 per million tokens
  assert.equal(TOTAL, 10e9);
});
test('nothing of a question, an answer or a visitor is stored', async () => {
  const r = setup(); await (await r.go(ask(chat('My name is Example Person')))).text();
  assert.deepEqual([...r.storage.kept.keys()], ['spent']);
  assert.equal(typeof r.storage.kept.get('spent'), 'number');
});
test('used up is a normal answer that asks for a key, in the language of the question', async () => {
  const r = setup({ total: 0 }), en = await r.go(ask(chat())), zh = await r.go(ask(chat('伊朗起点的研究者去哪里？')));
  assert.equal(en.status, 200); assert.match(await en.text(), /your own key/); assert.match(await zh.text(), /你自己的密钥/);
  assert.equal(r.sent.length, 0);
});
test('other origins, other paths and requests that are too long reach nothing', async () => {
  const r = setup();
  assert.equal((await r.go(ask(chat(), { Origin: 'https://other.example' }))).status, 403);
  assert.equal((await r.go(new Request('https://relay.example/v1/chat/completions', { method: 'POST', body: '{}' }))).status, 403);
  assert.equal((await r.go(new Request('https://relay.example/v1/models', { headers: { Origin: SITE } }))).status, 404);
  assert.equal((await r.go(ask(chat('x'.repeat(90_001))))).status, 413);
  for (const bad of [{}, { messages: [] }, { messages: 'x' }, { messages: [{ role: 'assistant', content: 'go on' }] }]) assert.equal((await r.go(ask(bad))).status, 400);
  assert.equal(r.sent.length, 0); assert.equal(r.storage.kept.size, 0);
  const preflight = await r.go(new Request('https://relay.example/v1/chat/completions', { method: 'OPTIONS', headers: { Origin: SITE } }));
  assert.equal(preflight.status, 204); assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), SITE);
});
test('the page chooses neither the model nor the length', async () => {
  const r = setup(); await r.go(ask(chat('Hi', { model: 'claude-opus-5-6', max_tokens: 100000, temperature: 0 })));
  const { body, init } = r.sent[0];
  assert.deepEqual([body.model, body.max_tokens, body.temperature, body.system], ['claude-haiku-5-5', 1000, undefined, 'You are the guide.']);
  assert.equal(init.headers['x-api-key'], KEY);
});
test("the organiser's runtime understands the answers, with a tool call and its result", async () => {
  const tools = [{ type: 'function', function: { name: 'website_compare_destinations', description: 'Compares.', parameters: { type: 'object', properties: { origin: { type: 'string' } } } } }];
  const r = setup({}, reply([{ type: 'text', text: 'I look.' }, { type: 'tool_use', id: 'toolu_1', name: 'website_compare_destinations', input: { origin: 'Iran' } }], 'tool_use'));
  const before = globalThis.fetch; globalThis.fetch = (url, init) => r.go(new Request(url, { ...init, headers: { ...init.headers, Origin: SITE } }));
  try {
    const client = new LlmClient({ baseUrl: 'https://relay.example/v1', apiKey: '', mock: false, publisherFunded: true });
    const run = Object.getOwnPropertyNames(LlmClient.prototype).find((n) => /complet|chat|stream/i.test(n));
    const messages = [{ role: 'user', content: 'Iran?' }], first = await client[run]({ model: 'any/model', messages, tools });
    assert.equal(first.finishReason, 'tool_calls'); assert.deepEqual(JSON.parse(first.toolCalls[0].function.arguments), { origin: 'Iran' });
    await client[run]({ model: 'any/model', messages: [...messages, { role: 'assistant', content: first.content, tool_calls: first.toolCalls }, { role: 'tool', tool_call_id: 'toolu_1', content: '{"figures":[]}' }, { role: 'user', content: 'Go on.' }], tools });
  } finally { globalThis.fetch = before; }
  const { body } = r.sent[1];
  assert.deepEqual(body.messages.map((m) => [m.role, m.content.map((b) => b.type)]), [['user', ['text']], ['assistant', ['text', 'tool_use']], ['user', ['tool_result', 'text']]]);
  assert.equal(body.tools[0].input_schema.type, 'object');
});
test('a refusal says so, and a tool call that was cut off is not passed on', async () => {
  assert.match(await (await setup({}, reply([], 'refusal')).go(ask(chat()))).text(), /did not answer this question/);
  const cut = await (await setup({}, reply([{ type: 'tool_use', id: 't', name: 'x', input: {} }], 'max_tokens')).go(ask(chat()))).text();
  assert.doesNotMatch(cut, /tool_calls/); assert.match(cut, /"finish_reason":"length"/);
});
