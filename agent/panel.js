// The question box and the answers on the page. It only shows what assistant.js returns and decides nothing about
// figures; every text goes in as text, never as HTML. If anything here fails to start, the section stays hidden and the
// page works as it does without an assistant.
import { Assistant } from './assistant.js';
import { conversation } from './site-actions.js';
import { SAY } from './say.js';
import { deleteByokProfile, getSelectedByokProfile, saveTabByokSetup, upsertByokProfile } from '../runtime/byok.js';

const TEXT = {
  en: {
    title: 'Ask the atlas', lede: 'Every figure in an answer is read from the published data and links to its chart.', label: 'Your question', send: 'Ask',
    examples: ['I started in Iran. Where do researchers stay longest: Canada, Germany or the US?', 'Which universities in Canada keep researchers from China in Engineering?', 'What does “stayed” mean here?'],
    thinking: 'Thinking…', reading: 'Reading the atlas…', asking: (name) => `Asking ${name}…`, open: 'Show in the atlas', back: 'Back to where I was', earlier: 'Earlier answers', again: 'New conversation',
    setup: 'AI model', needsKey: 'To ask a question, add a key from an AI provider.', provider: 'Provider', key: 'Key', save: 'Save key', remove: 'Remove key', getKey: 'Get a key',
    keyNote: 'The key stays in this browser. Your questions and the key go straight to the provider you choose.', saved: 'Key saved.', removed: 'Key removed.',
    consent: (name, host) => `Ask ${name} (${host})?`, consentNote: 'It gets only this text:', allow: 'Ask', decline: 'Don’t ask', failed: 'No answer:',
  },
  zh: {
    title: '问图集', lede: '回答里的每个数字都读自公开数据，并链接到对应的图表。', label: '你的问题', send: '提问',
    examples: ['我在伊朗起步，去加拿大、德国、美国的研究者哪里留下的更多？', '加拿大哪些大学留下中国起步的工程研究者更多？', '这里的「留下」是什么意思？'],
    thinking: '思考中…', reading: '正在读图集…', asking: (name) => `正在问 ${name}…`, open: '在图集中查看', back: '回到刚才的位置', earlier: '之前的回答', again: '重新开始',
    setup: 'AI 模型', needsKey: '提问前，请先填入一家 AI 服务商的密钥。', provider: '服务商', key: '密钥', save: '保存密钥', remove: '删除密钥', getKey: '获取密钥',
    keyNote: '密钥只存在这个浏览器里。你的问题和密钥直接发给你选的服务商。', saved: '密钥已保存。', removed: '密钥已删除。',
    consent: (name, host) => `要问 ${name}（${host}）吗？`, consentNote: '对方只会收到这段文字：', allow: '去问', decline: '不问', failed: '没有得到回答：',
  },
};
const { Atlas } = globalThis;
const t = (key) => TEXT[Atlas.lang()][key];

// make('p', { class: 'muted', title: '…' }, child, 'text', …)
function make(spec, props = {}, ...children) {
  const [tag, ...classes] = spec.split('.'), el = document.createElement(tag);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) if (k in el && k !== 'list') el[k] = v; else el.setAttribute(k, v);
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}

const root = document.getElementById('assistant');
const labels = [];                       // [element, property, text key]: written again when the language changes
const say = (el, key, prop = 'textContent') => { labels.push([el, prop, key]); el[prop] = t(key); return el; };

const input = say(make('input', { type: 'text', id: 'assistant-q', maxLength: 500, autocomplete: 'off', 'data-agent-check': 'input' }), 'label', 'placeholder');
const send = say(make('button', { class: 'btn btn-primary', type: 'submit', 'data-agent-check': 'send' }), 'send');
const form = make('form', { class: 'assistant-row' }, say(make('label', { class: 'sr-only', htmlFor: 'assistant-q' }), 'label'), input, send);
const examples = make('div', { class: 'assistant-examples' });
const status = make('p', { class: 'muted small', role: 'status' });
const cards = make('div'), answers = make('div', { 'aria-live': 'polite' }), earlierList = make('div');
const earlier = make('details', { class: 'assistant-earlier', hidden: true }, say(make('summary'), 'earlier'), earlierList);

const provider = make('select', { id: 'assistant-provider' });
const key = make('input', { type: 'password', id: 'assistant-key', autocomplete: 'off', spellcheck: false, 'data-agent-check': 'key' });
const getKey = say(make('a', { target: '_blank', rel: 'noopener' }), 'getKey');
const save = say(make('button', { class: 'btn', type: 'submit', 'data-agent-check': 'key-save' }), 'save');
const remove = say(make('button', { class: 'btn', type: 'button' }), 'remove');
const keyForm = make('form', { class: 'assistant-row' }, make('label', {}, say(make('span'), 'provider'), provider), make('label', {}, say(make('span'), 'key'), key), save, remove, getKey);
const needsKey = say(make('p'), 'needsKey');
const setup = make('details', { class: 'assistant-setup' }, say(make('summary'), 'setup'), needsKey, keyForm, say(make('p', { class: 'muted small' }), 'keyNote'));

let busy = false, providers = [];
const assistant = new Assistant({ onStep: (step, name) => { status.textContent = name ? t(step)(name) : t(step); }, onConsent: askConsent });

function showSetup() {
  const chosen = getSelectedByokProfile();
  needsKey.hidden = assistant.hasKey; remove.hidden = !chosen; setup.open = !assistant.hasKey;
}

// Another site is asked only after the visitor saw the whole text it would get.
function askConsent({ peerLabel, peerOrigin, requestText }) {
  return new Promise((resolve) => {
    const answer = (decision) => { card.remove(); input.focus(); resolve(decision); };
    const allow = make('button', { class: 'btn btn-primary', type: 'button', onclick: () => answer('allow') }, t('allow'));
    const decline = make('button', { class: 'btn', type: 'button', 'data-d': 'decline', onclick: () => answer('decline') }, t('decline'));
    const title = make('p', { id: 'assistant-consent' }, make('b', {}, t('consent')(peerLabel, peerOrigin)));
    const card = make('div', { class: 'warn', role: 'group', tabIndex: -1, 'aria-labelledby': 'assistant-consent' }, title, make('p', {}, t('consentNote')), make('blockquote', {}, requestText), make('div', { class: 'assistant-actions' }, allow, decline));
    cards.append(card); card.focus();
  });
}

const atlasLink = (props, hash, ...children) => make('a', { ...props, href: hash, onclick: (e) => { e.preventDefault(); Atlas.openLink(hash, true); } }, ...children);
const figure = (f) => f.link ? atlasLink({ class: 'assistant-figure' }, f.link, make('b', {}, f.value), ' ', make('span', {}, f.label)) : make('span', { class: 'assistant-figure' }, make('b', {}, f.value), ' ', make('span', {}, f.label));
const linked = (text) => text.split(/(https:\/\/[^\s<>"')\]，。）]+)/).map((part, i) => i % 2 ? make('a', { href: part, target: '_blank', rel: 'noopener noreferrer nofollow' }, part) : part);

function render(question, answer, moved) {
  const words = SAY[answer.lang], out = [];
  let list = null;
  for (const block of answer.blocks) {
    const el = make(block.kind, {}, ...block.parts.map((p) => p.figure ? figure(p.figure) : p.text));
    if (block.kind === 'li') { if (!list) out.push(list = make('ul')); list.append(el); } else { list = null; out.push(el); }
  }
  if (answer.besides.length) out.push(make('p', {}, words.figuresRead), make('ul', {}, ...answer.besides.map((f) => make('li', {}, figure(f)))));
  if (answer.order) out.push(make('p', { class: 'small' }, answer.order));
  if (answer.caution) out.push(make('p', { class: 'muted small' }, answer.caution));
  for (const text of answer.refusals) out.push(make('div', { class: 'warn' }, make('p', {}, make('b', {}, words.notInData), ' ', text)));
  for (const text of answer.notes) out.push(make('p', { class: 'muted small' }, text));
  for (const p of answer.partners) out.push(p.text
    ? make('figure', { class: 'assistant-partner' }, make('figcaption', {}, words.partnerSays(p.name)), make('blockquote', { cite: p.url }, ...linked(p.text)), make('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, p.url))
    : make('p', { class: 'muted' }, words.partnerEmpty(p.name)));
  const actions = make('div', { class: 'assistant-actions' },
    answer.link ? atlasLink({ class: 'btn' }, answer.link, t('open')) : null, moved ? make('button', { class: 'btn', type: 'button', onclick: (e) => { e.target.remove(); history.back(); } }, t('back')) : null);
  return make('article', { class: 'assistant-answer', lang: answer.lang === 'zh' ? 'zh-CN' : 'en' }, make('h3', {}, question), ...out, actions.childElementCount ? actions : null);
}

function show(article) {
  earlierList.prepend(...answers.childNodes); earlier.hidden = !earlierList.childElementCount;
  answers.append(article);
}

async function ask(question) {
  if (busy || !question) return;
  if (!assistant.hasKey) { setup.open = true; key.focus(); return; }
  busy = true; send.setAttribute('aria-disabled', 'true'); status.textContent = t('thinking'); examples.hidden = true;
  try {
    const answer = await assistant.ask(question), moved = !!answer.link && answer.link !== location.hash;
    show(render(question, answer, moved));
    input.value = ''; status.textContent = '';
    if (moved) await Atlas.openLink(answer.link, true);
  } catch (error) {
    status.textContent = `${t('failed')} ${error.message}`;
  } finally { busy = false; send.removeAttribute('aria-disabled'); }
}

form.addEventListener('submit', (e) => { e.preventDefault(); ask(input.value.trim()); });
// Enter that only confirms a word in a Chinese input method must not send the question (Safari).
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault(); });
provider.addEventListener('change', () => { getKey.href = providers[provider.value].keyUrl; });

let providerForApiKey;
async function loadProviders() {
  const ui = await import('../runtime/ui.js');
  providers = ui.API_KEY_PROVIDERS; providerForApiKey = ui.providerForApiKey;
  provider.replaceChildren(...providers.map((p, i) => make('option', { value: i }, p.name)));
  const chosen = getSelectedByokProfile(); if (chosen) provider.value = Math.max(0, providers.findIndex((p) => p.router === chosen.router));
  provider.dispatchEvent(new Event('change'));
}
key.addEventListener('input', () => { const found = providerForApiKey?.(key.value.trim()); if (found) { provider.value = providers.indexOf(found); provider.dispatchEvent(new Event('change')); } });

async function useKey(profile, message) { saveTabByokSetup(profile); await assistant.start(); key.value = ''; showSetup(); status.textContent = t(message); }
keyForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const value = key.value.trim(), { name, router, model } = providers[provider.value];
  if (!value) return key.focus();
  await useKey(upsertByokProfile({ id: getSelectedByokProfile()?.id, name, router, model, key: value }).profile, 'saved'); input.focus();
});
remove.addEventListener('click', async () => { deleteByokProfile(getSelectedByokProfile()?.id); await useKey(null, 'removed'); key.focus(); });
const again = say(make('button', { class: 'btn', type: 'button', onclick: () => { assistant.forget(); answers.replaceChildren(); earlierList.replaceChildren(); earlier.hidden = true; examples.hidden = false; input.focus(); } }), 'again');
earlier.append(again);

function relabel() {
  for (const [el, prop, k] of labels) el[prop] = t(k);
  examples.replaceChildren(...t('examples').map((text) => make('button', { class: 'btn btn-sm', type: 'button', onclick: () => { input.value = text; ask(text); } }, text)));
}

(async () => {
  await Promise.all([assistant.start(), loadProviders(), conversation.atlas]);
  relabel(); showSetup();
  document.addEventListener('atlas-language', relabel);
  root.append(say(make('h2', { id: 'assistant-title' }), 'title'), say(make('p', { class: 'muted' }), 'lede'), form, examples, status, cards, answers, earlier, setup);
  root.hidden = false;
})().catch((error) => console.warn('The assistant did not start; the atlas works without it.', error));
