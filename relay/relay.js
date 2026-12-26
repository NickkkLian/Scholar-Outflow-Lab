// Lets a visitor without a key use the assistant. The page's runtime speaks the OpenAI chat format; this turns a request
// into one call of the Claude Messages API and the answer back into that format. The page chooses neither the model nor
// the length of an answer. No question and no answer is stored or logged.
import { NANO } from './budget.js';

const MODEL = 'claude-haiku-5-5';
// Dollars per million tokens, https://platform.claude.com/docs/en/about-claude/pricing (read on 2026-12-26). Above
// 100,000 tokens in a request the price is higher; MAX_BYTES keeps every request below that, since a token has at least one byte.
const PRICE = { input: 0.10, output: 0.50 }, LONG = { above: 100_000, input: 0.50, output: 2.50 };
const MAX_BYTES = 90_000, OVERHEAD = 2_000, MAX_TOKENS = 1_000;
export const USED_UP = 'allowance-used-up'; // the model name on an answer that no model gave; the page opens the key field on it

const nano = (tokens, dollarsPerMillion) => Math.ceil(tokens * dollarsPerMillion * NANO / 1e6);
export const worstCase = (bytes) => nano(bytes + OVERHEAD, PRICE.input) + nano(MAX_TOKENS, PRICE.output);
export function costOf(usage) {
  // A report of nothing or less is no report: the worst case stays spent.
  const input = usage?.input_tokens, output = usage?.output_tokens, cached = [usage?.cache_creation_input_tokens || 0, usage?.cache_read_input_tokens || 0];
  if (![input, output].every((n) => Number.isInteger(n) && n > 0) || !cached.every((n) => Number.isInteger(n) && n >= 0)) return null;
  const all = input + cached[0] + cached[1], price = all > LONG.above ? LONG : PRICE;
  return nano(all, price.input) + nano(output, price.output);
}

const SAY = {
  total: { en: 'The free allowance of this site is used up. With your own key the assistant goes on: open the key field beside the question.', zh: '本站提供的免费额度已经用完。用你自己的密钥可以继续：打开提问框旁边的密钥栏。' },
  visitor: { en: 'You have used the free allowance for this hour. It comes back later, or you can go on now with your own key: open the key field beside the question.', zh: '你这一小时的免费额度已经用完。稍后会恢复，也可以现在用你自己的密钥继续：打开提问框旁边的密钥栏。' },
  refused: { en: 'The model did not answer this question.', zh: '模型没有回答这个问题。' },
};

const text = (content) => typeof content === 'string' ? content : Array.isArray(content) ? content.map((p) => p?.type === 'text' ? p.text || '' : '').join('') : '';
const parsed = (json) => { try { const value = JSON.parse(json || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };

export function toClaude({ messages, tools }) {
  const system = [], turns = [];
  const add = (role, blocks) => { if (!blocks.length) return; if (turns.at(-1)?.role === role) turns.at(-1).content.push(...blocks); else turns.push({ role, content: blocks }); };
  const words = (content) => text(content).trim() ? [{ type: 'text', text: text(content) }] : [];
  for (const m of messages) {
    if (m.role === 'system' || m.role === 'developer') system.push(text(m.content));
    else if (m.role === 'tool') add('user', [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: text(m.content) }]);
    else if (m.role === 'assistant') add('assistant', [...words(m.content), ...(m.tool_calls || []).map((c) => ({ type: 'tool_use', id: c.id, name: c.function.name, input: parsed(c.function.arguments) }))]);
    else add('user', words(m.content));
  }
  return {
    model: MODEL, max_tokens: MAX_TOKENS, messages: turns,
    // The chat format has no place for the model's thinking between two tool calls, so there is none to lose.
    thinking: { type: 'disabled' }, output_config: { effort: 'low' },
    ...(system.length ? { system: system.join('\n\n') } : {}),
    ...(tools?.length ? { tools: tools.map(({ function: f }) => ({ name: f.name, description: f.description || '', input_schema: f.parameters || { type: 'object', properties: {} } })) } : {}),
  };
}

const chunk = (model, delta, finish) => `data: ${JSON.stringify({ id: 'relay', object: 'chat.completion.chunk', model, choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;
export function toChat(message, zh) {
  const said = message.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  if (message.stop_reason === 'refusal') return chunk(MODEL, { role: 'assistant', content: SAY.refused[zh ? 'zh' : 'en'] }, 'stop');
  // A tool call that was cut off is not passed on.
  const calls = message.stop_reason === 'tool_use' ? message.content.filter((b) => b.type === 'tool_use') : [];
  return chunk(MODEL, { role: 'assistant', content: said, ...(calls.length ? { tool_calls: calls.map((b, index) => ({ index, id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input) } })) } : {}) },
    calls.length ? 'tool_calls' : message.stop_reason === 'max_tokens' ? 'length' : 'stop');
}

// budget: { take, settle }; wait keeps the work going when the visitor has left, so that the bill is still settled.
export async function relay(request, { origins, key, budget, wait = () => {}, call = fetch }) {
  const origin = request.headers.get('Origin');
  const headers = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Cache-Control': 'no-store' };
  const plain = (status, words) => new Response(words, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
  const stream = (body) => new Response(body + 'data: [DONE]\n\n', { headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8' } });

  if (!origins.includes(origin)) return new Response('This relay serves one site only.', { status: 403 });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' } });
  if (request.method !== 'POST' || !new URL(request.url).pathname.endsWith('/chat/completions')) return plain(404, 'There is nothing here.');

  let body, zh = false;
  try {
    const chat = JSON.parse(await request.text());
    zh = /\p{Script=Han}/u.test(text(chat.messages.findLast((m) => m.role === 'user')?.content));
    const claude = toClaude(chat);
    if (claude.messages.at(-1)?.role !== 'user') throw new Error('no question');
    body = JSON.stringify(claude);
  } catch { return plain(400, 'This is not a question the relay can pass on.'); }
  const bytes = new TextEncoder().encode(body).length;
  if (bytes > MAX_BYTES) return plain(413, zh ? '这段对话太长了。请重新开始一个问题。' : 'This conversation has become too long. Please start a new one.');

  const worst = worstCase(bytes), answer = await budget.take(request.headers.get('CF-Connecting-IP') || 'unknown', worst);
  if (answer !== 'ok') return stream(chunk(USED_UP, { role: 'assistant', content: SAY[answer][zh ? 'zh' : 'en'] }, 'stop'));

  const work = (async () => {
    const response = await call('https://api.anthropic.com/v1/messages', {
      method: 'POST', body, signal: AbortSignal.timeout(60_000),
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const message = await response.json(), cost = costOf(message.usage);
    if (cost !== null) await budget.settle(worst, cost);
    return message;
  })();
  wait(work.catch(() => {}));
  try { return stream(toChat(await work, zh)); } catch { return plain(502, zh ? '模型服务没有回应。请再问一次。' : 'The model service did not answer. Please ask again.'); }
}
