// Asking the atlas: the question box under the headline, and an answer drawn as the page's opening view.
//
// It shows what assistant.js returns and decides nothing about figures. Every text goes in as text, never as HTML.
// What the map shows is one part of the address (readings.js, showOf), so a link, Back and Forward bring a view back
// without a model. If anything here fails to start, nothing is mounted and the page is as it is without an assistant.
import { Assistant } from './assistant.js';
import { csvOf } from './download.js';
import { finding, title } from './finding.js';
import { onMap } from './geo.js';
import { placeName } from './ledger.js';
import { thinOf } from './readings.js';
import { SAY, refusalText } from './say.js';
import { conversation } from './site-actions.js';
import { deleteByokProfile, getSelectedByokProfile, saveTabByokSetup, upsertByokProfile } from '../runtime/byok.js';

const { Atlas, AtlasShared: { countryIn, percent } } = globalThis;
const WORDS = {
  en: {
    label: 'Ask the atlas. It answers on the map, and every figure carries its sample size and range.', ask: 'Ask about a country or a university', askShort: 'Ask about a country', next: 'Ask a follow-up', send: 'Ask', stop: 'Stop',
    examples: ['From Iran: Canada or Germany?', 'Iran: which Canadian universities?', 'Iran to Portugal, 2–3 years?'],
    first: 'US stay rates by origin', earlier: (n) => `Earlier (${n})`, reading: 'Reading the atlas', writing: 'Writing the answer', asking: (name) => `Asking ${name}`,
    tail: (f) => `(${[...f.unsaid, f.range, `${f.n} ${f.n === '1' ? 'person' : 'people'}`].join(', ')})`, noRange: 'no range published',
    figure: (f, name) => `${f.value}, ${f.entry.range ? `estimated range ${f.range}, ` : ''}${f.n} people. ${name}: show on the map`,
    moved: 'The map has moved on from this answer.', restore: 'Show the answer’s view', also: 'Also read:', openIn: (tab) => `Open in ${tab}`,
    cohort: (o) => `Published in ${o}, then worked abroad. Stayed: affiliated in the destination, not in ${o}.`, cohortAll: 'Published at home, then worked abroad. Stayed: affiliated in the destination, not at home.',
    captionTo: 'Lines locate destinations and carry no volume scale. Affiliation is a proxy for research location.', place: 'Place',
    people: (n) => `${n} ${n === '1' ? 'person' : 'people'}`, noRate: 'No rate', sample: (n) => `Sample: ${n}`, thin: (floor) => `Too few people: a rate needs ${floor}`,
    rest: 'The map shows the atlas’s first view. It does not answer this question.',
    consent: 'Ask another site?', consentText: (name, host) => `${name} (${host}) is not part of this atlas. It would receive only this:`, yes: 'Ask that site', no: 'Do not ask',
    foreign: 'Not this atlas’s data', foreignBy: (host) => `${host} answered`, foreignNone: (host) => `${host} gave no answer.`, foreignFoot: 'This atlas has not checked it.', open: 'Open on their site',
    key: 'Model key', keyTitle: 'Your own model key', provider: 'Provider', keyField: 'Key', paste: 'Paste the key', save: 'Save', remove: 'Remove', saved: 'Saved in this browser', getKey: 'Get a key',
    keyNote: 'Kept in this browser only. It goes to the provider you pick, never to this site.', needsKey: 'Asking needs a model key. The atlas works as before without one.',
    usedUp: 'The free questions are used up. With your own model key you can keep asking. The atlas works as before without one.',
    failed: { key: 'The provider did not accept this key.', limit: 'The provider says that this key has no credit left or is asked too often.', other: 'The model service did not answer. Please ask again.' },
  },
  zh: {
    label: '向地图提问。答案画在地图上，每个数字都带着样本量和估计范围。', ask: '问一个国家或一所大学', askShort: '问一个国家或一所大学', next: '接着问', send: '提问', stop: '停止',
    examples: ['从伊朗出发：加拿大还是德国？', '伊朗学者：加拿大哪些大学？', '伊朗到葡萄牙，待 2–3 年？'],
    first: '按来源看美国留任率', earlier: (n) => `之前的 ${n} 个`, reading: '正在读图集', writing: '正在写回答', asking: (name) => `正在问 ${name}`,
    tail: (f) => `（${[...f.unsaid, f.range, `${f.n} 人`].join('，')}）`, noRange: '没有公布估计范围',
    figure: (f, name) => `${f.value}，${f.entry.range ? `估计范围 ${f.range}，` : ''}${f.n} 人。${name}：在地图上显示`,
    moved: '地图已经离开这条回答的视图。', restore: '回到回答的视图', also: '还读了：', openIn: (tab) => `在「${tab}」中打开`,
    cohort: (o) => `曾在${o}发表，后来在海外工作。留下：最后任职地在目的地，不在${o}。`, cohortAll: '曾在来源国发表，后来在海外工作。留下：最后任职地在目的地，不在来源国。',
    captionTo: '线条只标示目的地，不代表人数。学术署名是科研所在地的代理指标。', place: '地点',
    people: (n) => `${n} 人`, noRate: '不给比例', sample: (n) => `样本：${n} 人`, thin: (floor) => `人数太少：至少需要 ${floor} 人`,
    rest: '地图上是图集的第一个视图，它不回答这个问题。',
    consent: '要问另一个网站吗？', consentText: (name, host) => `${name}（${host}）不属于本图集。它只会收到这一句：`, yes: '问那个网站', no: '不问',
    foreign: '不是本图集的数据', foreignBy: (host) => `${host} 的回答`, foreignNone: (host) => `${host} 没有给出回答。`, foreignFoot: '本图集没有核对。', open: '去对方网站查看',
    key: '模型密钥', keyTitle: '使用你自己的模型密钥', provider: '服务商', keyField: '密钥', paste: '粘贴密钥', save: '保存', remove: '移除', saved: '已保存在此浏览器', getKey: '获取密钥',
    keyNote: '只保存在这个浏览器里，只发给你选的服务商，不会发给本站。', needsKey: '提问需要一个模型密钥。不填，地图照常可用。',
    usedUp: '免费提问次数已用完。填入你自己的模型密钥可以继续提问；不填，地图照常可用。',
    failed: { key: '服务商不接受这个密钥。', limit: '服务商说这个密钥的额度用完了，或者提问太频繁。', other: '模型服务没有回应。请再问一次。' },
  },
};
const w = (key, ...args) => { const word = WORDS[Atlas.lang()][key]; return typeof word === 'function' ? word(...args) : word; };
const phone = matchMedia('(max-width:700px)'), wide = matchMedia('(min-width:1101px)'), still = matchMedia('(prefers-reduced-motion: reduce)');

// make('p', { class: 'qa-note' }, child, 'text', …)
function make(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k === 'class') el.className = v; else if (k in el) el[k] = v; else el.setAttribute(k, v);
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}
const icon = (d) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`; return t.content.firstChild; };
const ICON = { key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>', back: '<path d="M15 6l-6 6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>' };

// ---------- what is on the page ----------
const box = document.getElementById('finding'), byId = (id) => document.getElementById(id), headline = byId('finding-h'), lede = byId('finding-lede');
const map = box.querySelector('.map'), routes = box.querySelector('.routes g'), hub = routes.querySelector('circle'), hubHome = [hub.getAttribute('cx'), hub.getAttribute('cy')];
const trail = make('div', { class: 'qa-trail', hidden: true }), line = make('p', { class: 'qa-finding', hidden: true }), body = make('div', { class: 'qa-body', 'aria-live': 'polite' });
const steps = make('ol', { class: 'qa-steps', hidden: true, 'aria-live': 'polite' }), notes = make('div', { class: 'qa-notes' });
const label = make('label', { class: 'qa-label', htmlFor: 'qa-input' }), input = make('input', { class: 'qa-input', id: 'qa-input', type: 'text', maxLength: 500, autocomplete: 'off', enterKeyHint: 'send', 'data-agent-check': 'input' });
const keyOpen = make('button', { class: 'qa-key-open', type: 'button', 'aria-controls': 'qa-key' }, icon(ICON.key)), send = make('button', { class: 'qa-send', type: 'submit', 'data-agent-check': 'send' });
const keyTitle = make('h2'), providerLabel = make('span'), provider = make('select'), keyLabel = make('span'), key = make('input', { type: 'password', autocomplete: 'off', spellcheck: false, 'data-agent-check': 'key' });
const save = make('button', { class: 'qa-primary', type: 'button', 'data-agent-check': 'key-save' }), remove = make('button', { class: 'qa-plain', type: 'button' }), saved = make('span', { class: 'qa-saved', role: 'status' }), keyNote = make('span'), getKey = make('a', { target: '_blank', rel: 'noopener' });
const keyBox = make('div', { class: 'qa-key', id: 'qa-key', hidden: true }, keyTitle, make('label', {}, providerLabel, provider), make('label', {}, keyLabel, key), make('div', { class: 'qa-key-row' }, save, remove, saved), make('p', {}, keyNote, ' ', getKey));
const form = make('form', { class: 'qa-form', noValidate: true }, label, make('div', { class: 'qa-field' }, input, keyOpen, send), keyBox), examples = make('div', { class: 'qa-examples' });

// ---------- state: everything on the page follows from this, the page's own state and the address ----------
const turns = [];              // {question, answer, hash, key}; a turn that is still running has no answer yet
let current = -1;              // the turn on the page; -1: none, the page's own first view or a view from a link
let running = null;            // {question, read: [turns of the ledger], asking, consent}
let notice = '', historyOpen = false, selected = null, home = null, painting = 0, unsent = '', over = false, showing = null;
let providers = [], providerForApiKey = () => null;
const assistant = new Assistant({ onConsent: askConsent, onAsking: (name) => { if (running) { running.asking = name; paint(); } } });
conversation.onRead = (turn) => { if (running) { running.read.push(turn); paint(); } };

const viewKey = ({ show, origin, stay }) => [show, String(show).startsWith('from') ? '' : origin, stay].join('|');
function hashOf(view) {
  const { origin } = Atlas.state(), from = view.origin || origin, other = view.stay === 'long' ? '' : view.stay;
  const list = view.kind === 'inst' ? { field: view.field, dest: view.cc, kind: view.only, stay: other } : {};
  return `#match?${new URLSearchParams(Object.entries({ origin: from === 'cn' ? '' : from, stratum: other, show: view.show, ...list }).filter(([, v]) => v))}`.replace(/\?$/, '');
}
// The page's own first view, with the starting country the visitor has. An answer that has nothing to show stands over it.
const REST = { stay: 'long', show: '' };
const shows = (turn) => !!turn && (turn.reading.figures.length > 0 || thinOf(turn.reading).length > 0);

// A country name in Chinese stays on one line.
const NAMES_ZH = new RegExp(`(${[...new Set(Object.values(AtlasShared.COUNTRY_ZH))].sort((a, b) => b.length - a.length).join('|')})`);
const tie = (text) => String(text).split(NAMES_ZH).map((part, i) => i % 2 ? make('span', { class: 'qa-name' }, part) : part).filter((part) => part !== '');

// ---------- one figure in a sentence, one pill on the map, one row: the same object ----------
const amount = (n) => n.toLocaleString('en-US');
function figure(f, linked) {
  if (f.entry.type !== 'rate') return make('span', { class: 'fig', title: f.label }, make('b', {}, f.value), ' ', make('small', {}, Atlas.lang() === 'zh' || /^（/.test(f.label) ? f.label : `(${f.label})`));
  const [low, high] = f.entry.range || [f.entry.value, f.entry.value], zh = /\p{Script=Han}/u.test(f.label), words = WORDS[zh ? 'zh' : 'en'];
  const facts = { ...f, n: amount(f.entry.n), range: f.entry.range ? `${percent(low).replace('%', '')}\u2060–\u2060${percent(high)}` : words.noRange };
  const value = make('button', { class: linked ? 'fig-v' : 'fig-v is-unlinked', type: 'button', 'data-fig': f.id, 'aria-pressed': 'false', 'aria-label': words.figure(facts, placeName(zh ? 'zh' : 'en', f.entry.place)) }, make('b', {}, f.value), make('i', { 'aria-hidden': 'true' }));
  value.style.cssText = `--v:${f.entry.value * 100}%;--low:${low * 100}%;--high:${high * 100}%`;
  return make('span', { class: 'fig', title: f.label }, value, zh ? '' : ' ', make('small', {}, words.tail(facts)));
}

// The rows, arcs and pills of a reading. waiting: names only, no figure anywhere until the answer is ready.
function draw(reading, ids, waiting) {
  undraw();
  const { figures, view } = reading, zh = Atlas.lang(), inst = view.kind === 'inst' || view.kind === 'at', from = view.kind === 'from';
  const rows = [...figures.map((f, i) => ({ f, id: ids[i] || `v${i}` })).filter(({ f }) => view.kind !== 'at' || f.outcome === 'stay'), ...thinOf(reading).map((f, i) => ({ f, id: `t${i}`, thin: true }))];
  const nameOf = ({ f }) => from ? countryIn(zh, f.origin.cc, f.origin.name) : placeName(zh, f.place) + (f.field && view.kind === 'at' ? ` · ${AtlasShared.fieldIn(zh, f.field)}` : '');
  box.dataset.qaView = inst ? 'inst' : 'dest';

  const top = rows[0].f, centre = from ? top.place : top.origin, middle = onMap(centre.cc) || hubHome.map(Number);
  hub.setAttribute('cx', middle[0]); hub.setAttribute('cy', middle[1]);
  const ends = [...new Map(rows.map((r) => [from ? r.f.origin.cc : r.f.place.cc, r])).entries()].filter(([cc]) => onMap(cc) && cc !== centre.cc);
  for (const [cc, r] of ends) {
    const [x, y] = onMap(cc), [ox, oy] = middle, arc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arc.setAttribute('d', `M${from ? `${x} ${y}` : `${ox} ${oy}`}Q${(ox + x) / 2} ${Math.min(oy, y) - 20 - Math.abs(ox - x) * 0.12} ${from ? `${ox} ${oy}` : `${x} ${y}`}`);
    arc.setAttribute('class', waiting ? 'qa-arc is-pending' : 'qa-arc'); routes.insertBefore(arc, hub);
    const place = from ? r.f.origin : r.f.place, words = countryIn(zh, place.cc, place.name);
    const pill = make(inst ? 'span' : 'button', { class: waiting ? 'origin-label qa-pin is-pending' : 'origin-label qa-pin' }, waiting || inst ? words : `${words} ${r.thin ? w('people', amount(r.f.n)) : percent(r.f.value)}`);
    if (!inst) { pill.type = 'button'; pill.setAttribute('aria-pressed', 'false'); pill.dataset.fig = arc.dataset.fig = r.id; }
    pill.dataset.x = x; pill.dataset.y = y; map.append(pill);
  }
  const mark = make('span', { class: 'destination-label qa-origin' }, countryIn(zh, centre.cc, centre.name));
  mark.style.left = `${middle[0] / 10}%`; mark.style.top = `${middle[1] / 4.2}%`; map.append(mark);

  const items = rows.filter((r) => !r.thin).map((r) => ({ name: nameOf(r), s: { ...r.f.shares, n: r.f.n, stay_ci: r.f.range }, outcome: r.f.outcome }));
  if (waiting) byId('finding-grid').replaceChildren(...rows.map((r) => make('div', { class: 'f-row qa-row is-pending' }, make('div', { class: 'f-label' }, make('h2', {}, nameOf(r))), make('div', { class: 'bar' }), make('div', { class: 'cmp-n' }, '\u00a0'))));
  else {
    byId('finding-grid').innerHTML = items.map((item, i) => Atlas.row(item, `data-fig="${rows[i].id}" aria-pressed="false"`)).join('');
    // Too few people: the route and the count, an empty bar, no rate.
    byId('finding-grid').append(...rows.filter((r) => r.thin).map((r) => make('div', { class: 'f-row is-thin', 'data-fig': r.id, 'aria-pressed': 'false', role: 'button', tabIndex: 0 },
      make('div', { class: 'f-label' }, make('h2', {}, nameOf(r)), make('b', { class: 'mono' }, w('noRate'), ' ', make('small', {}, w('sample', amount(r.f.n))))), make('div', { class: 'bar' }), make('div', { class: 'cmp-n' }, w('thin', r.f.floor)))));
    if (items.length) byId('finding-grid').insertAdjacentHTML('beforeend', Atlas.axis);
    byId('finding-grid').querySelectorAll('.f-row').forEach((row, i) => {
      const [low, high] = rows[i].f.range || []; row.classList.add('qa-row');
      if (low !== undefined) { row.style.setProperty('--low', `${low * 100}%`); row.style.setProperty('--high', `${high * 100}%`); }
    });
  }
  const staying = items.filter((i) => i.outcome === 'stay' && i.s.stay_ci);
  byId('finding-chart').innerHTML = waiting || !staying.length ? '' : `<div class="chart">${Atlas.plot(staying.map(({ name, s }) => ({ name, c: s })))}</div>`;
  byId('atlas-table').innerHTML = waiting ? '' : Atlas.table(rows.map((r) => ({ name: nameOf(r), s: r.thin ? { n: r.f.n, stay: null } : { stay: r.f.shares.stay, n: r.f.n } })), w('place'));
  byId('cohort-definition').textContent = from ? w('cohortAll') : w('cohort', countryIn(zh, top.origin.cc, top.origin.name));
  if (!from) box.querySelector('.map-caption').textContent = w('captionTo');
  // The panel's button opens the page's own view of the same comparison.
  const origin = top.origin.cc, stay = top.stay.key;
  const link = view.kind === 'inst' ? `#inst?${new URLSearchParams(Object.entries({ origin: origin === 'cn' ? '' : origin, stratum: stay === 'long' ? '' : stay, kind: view.only, country: view.cc, field: view.field }).filter(([, v]) => v))}` : reading.link;
  byId('finding-cta').textContent = w('openIn', Atlas.tab(/^#(\w+)/.exec(link)[1])); byId('finding-cta').dataset.link = link;
}
function undraw() {
  box.querySelectorAll('.qa-arc, .qa-pin, .qa-origin').forEach((n) => n.remove());
  hub.setAttribute('cx', hubHome[0]); hub.setAttribute('cy', hubHome[1]);
  delete box.dataset.qaView; delete byId('finding-cta').dataset.link;
}

function select(id) {
  selected = id;
  box.querySelectorAll('[data-fig]').forEach((n) => { const on = n.dataset.fig === id; if (n.classList.contains('qa-arc')) n.classList.toggle('active', on); else n.setAttribute('aria-pressed', String(on)); });
}
function hover(id) {
  box.querySelectorAll('[data-fig]').forEach((n) => { if (n.classList.contains('qa-arc')) n.classList.toggle('active', n.dataset.fig === (id || selected)); else n.classList.toggle('is-hot', !!id && n.dataset.fig === id); });
}

// ---------- the answer ----------
const linked = (text) => text.split(/(https:\/\/[^\s<>"')\]，。）]+)/).map((part, i) => i % 2 ? make('a', { href: part, target: '_blank', rel: 'noopener noreferrer nofollow' }, part) : part);
const note = (...children) => make('p', { class: 'qa-note' }, ...children);
const plain = (text, onclick, props = {}) => make('button', { class: 'qa-plain', type: 'button', onclick, ...props }, text);

function writeAnswer(answer, live) {
  const say = SAY[answer.lang], [main, ...others] = answer.findings, led = !!main?.view, inView = new Set(main?.items.map((i) => i.figure?.id));
  const paragraphs = []; let list = null;
  for (const { kind, parts } of answer.blocks) {
    const words = parts.map((p, i) => p.held ? [i ? ' ' : '', make('span', { class: 'fig fig-held' }, say.removed), ' '] : p.figure ? figure(p.figure, live && inView.has(p.figure.id)) : tie(p.text)).flat();
    if (kind === 'li') { if (!list) paragraphs.push(list = make('ul', { class: 'qa-answer' })); list.append(make('li', {}, ...words)); } else { list = null; paragraphs.push(make('p', { class: 'qa-answer' }, ...words)); }
  }
  // Who was counted comes first, from code, so that no figure stands without its starting country and length of stay.
  if (main?.who) { if (paragraphs[0]?.localName === 'p') paragraphs[0].prepend(...tie(main.who), answer.lang === 'zh' ? '' : ' '); else paragraphs.unshift(make('p', { class: 'qa-answer' }, ...tie(main.who))); }
  const refused = answer.refusals.map((text) => make('p', { class: 'qa-answer' }, ...tie(main ? `${say.notInData}${answer.lang === 'zh' ? '' : ' '}${text}` : text)));
  body.replaceChildren(...(led ? [...paragraphs, ...refused] : [...refused, ...paragraphs]));
  body.lang = line.lang = answer.lang === 'zh' ? 'zh-CN' : 'en';
  line.replaceChildren(...tie(main?.line || '')); line.hidden = !main?.line;

  if (answer.covered.length) notes.append(make('div', { class: 'qa-chips' }, answer.covered.map((o) => plain(countryIn(answer.lang, o.cc, o.name), () => open({ kind: 'dest', show: 'dest', origin: o.cc, stay: 'long' })))));
  if (main && !led) notes.append(...main.items.map((i) => note(i.name)));
  if (!answer.view) notes.append(note(w('rest')));
  for (const text of [answer.caution, ...answer.notes].filter(Boolean)) notes.append(note(text));
  for (const f of others.filter((o) => o.view)) notes.append(note(w('also'), ' ', plain(f.title, () => open(f.view))));
  for (const p of answer.partners) {
    const host = new URL(p.url).host;
    notes.append(p.text ? make('section', { class: 'qa-foreign' }, make('header', {}, make('b', {}, w('foreignBy', host)), make('span', { class: 'qa-tag' }, w('foreign'))), make('blockquote', { cite: p.url }, ...linked(p.text)), make('p', {}, w('foreignFoot'), ' ', make('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, w('open')))) : note(w('foreignNone', host)));
  }
}

// Another site is asked only after the visitor saw the whole text it would get.
function askConsent({ peerLabel, peerOrigin, requestText }) {
  return new Promise((resolve) => {
    if (!running) return resolve('decline');
    running.consent = { name: peerLabel, host: peerOrigin.replace(/^https?:\/\//, ''), text: sentWords(requestText), answer: (decision) => { running.consent = null; resolve(decision); paint(); input.focus(); } };
    paint().then(() => notes.querySelector('.qa-consent')?.focus());
  });
}
// The runtime sends the question as {"inquiry": "…"}: the reader sees the words. Anything else is shown as it is.
function sentWords(text) {
  try { const sent = JSON.parse(text); if (Object.keys(sent).join() === 'inquiry' && typeof sent.inquiry === 'string') return sent.inquiry; } catch { /* plain words */ }
  return text;
}
const consentCard = ({ name, host, text, answer }) => make('div', { class: 'qa-consent', role: 'group', tabIndex: -1, 'aria-labelledby': 'qa-consent-h' },
  make('h2', { id: 'qa-consent-h' }, w('consent')), make('p', {}, w('consentText', name, host), ' ', make('q', {}, text)),
  make('div', { class: 'qa-consent-row' }, make('button', { class: 'qa-primary', type: 'button', onclick: () => answer('allow') }, w('yes')), plain(w('no'), () => answer('decline'), { 'data-d': 'decline' })));

// ---------- paint ----------
async function paint() {
  // The step of the browser's history says which answer is on the page, also after Back and Forward.
  const step = history.state?.load === LOAD && turns[history.state.turn] ? history.state.turn : -1;
  if (step !== current) { current = step; historyOpen = false; notice = ''; }
  const mine = ++painting, state = Atlas.state(), turn = turns[current];
  const drawn = !running && state.show ? await conversation.readings.shown(state.show, state) : null;
  if (mine !== painting) return;
  paintForm(turn);
  const stale = !!turn?.key && !!state.show && turn.key !== viewKey(state), view = running ? running.read.find(shows) : drawn;
  trail.hidden = steps.hidden = line.hidden = true; notes.replaceChildren(); body.replaceChildren(); lede.hidden = true;
  if (notice) notes.append(make('p', { class: 'qa-note qa-limit', role: 'status' }, w(...notice)));
  box.classList.toggle('is-rest', !!turn && !running && !shows(drawn));
  if (shows(view)) draw(view.reading, view.ids.map((id, i) => id || idOf(view.reading.figures[i])), !!running); else undraw();

  if (running) {
    paintTrail(running.question);
    headline.textContent = running.consent ? running.consent.name : view ? title(Atlas.lang(), view) : running.asking ? w('asking', running.asking) : w('reading');
    const done = running.read.map((t) => title(Atlas.lang(), t)), now = running.asking ? [...done, w('asking', running.asking)] : [...done, done.length ? w('writing') : w('reading')];
    steps.replaceChildren(...now.map((text, i) => make('li', i < now.length - 1 ? { 'data-done': '' } : {}, text))); steps.hidden = !!running.consent;
    if (running.consent) notes.append(consentCard(running.consent));
  } else if (turn) {
    paintTrail(turn.question);
    headline.replaceChildren(...tie(turn.answer.title));
    writeAnswer(turn.answer, !stale);
    if (!shows(drawn)) byId('affiliations-title').textContent = w('first');
    for (const el of [line, ...body.children]) el.classList.toggle('is-stale', stale);
    if (stale) notes.append(note(w('moved'), ' ', plain(w('restore'), restore)));
  } else if (shows(drawn)) {                            // a view from a link, or one the reader picked: all of it from code
    const lang = Atlas.lang(), f = finding(lang, drawn);
    paintTrail('');
    headline.replaceChildren(...tie(title(lang, drawn)));
    if (f) { line.replaceChildren(...tie(f.line)); line.hidden = !f.line; body.append(make('p', { class: 'qa-answer' }, ...tie(f.who))); }
    if (new Set(drawn.reading.figures.map((x) => x.origin.cc)).size > 1) notes.append(note(AtlasShared.wording[lang].caution));
    body.append(...drawn.reading.refusals.filter((r) => r.reason !== 'no_field_sample').map((r) => make('p', { class: 'qa-answer' }, ...tie(refusalText(lang, r)))));
  } else {
    if (over) { over = false; Atlas.redraw(); return; }   // the page writes its own first view, and paint runs again
    lede.hidden = false; basis();
  }
  over = !!(running || turn || shows(drawn));
  showing = running ? null : shows(drawn) ? state : null;
  if (shows(view) && !running) { const ids = [...box.querySelectorAll('.qa-row')].map((r) => r.dataset.fig); select(ids.includes(selected) ? selected : ids[0]); }
  fit();
}
// The id the conversation gave a figure, so that sentence, pill and row are one; a figure nobody asked about has none.
const idOf = (f) => conversation.ledger.ids.get(JSON.stringify(f));

function paintForm(turn) {
  const own = current < 0 && !running && !Atlas.state().show;
  label.textContent = w('label'); label.hidden = !own || !!notice; input.setAttribute('aria-label', w('label'));
  input.placeholder = own ? w(phone.matches ? 'askShort' : 'ask') : w('next');
  send.textContent = running ? w('stop') : w('send'); send.toggleAttribute('data-stop', !!running);
  for (const [el, words] of [[keyTitle, 'keyTitle'], [providerLabel, 'provider'], [keyLabel, 'keyField'], [save, 'save'], [remove, 'remove'], [keyNote, 'keyNote'], [getKey, 'getKey']]) el.textContent = w(words);
  key.placeholder = w('paste'); keyOpen.title = w('key'); keyOpen.setAttribute('aria-label', w('key')); keyOpen.setAttribute('aria-expanded', String(!keyBox.hidden));
  remove.hidden = !assistant.hasOwnKey; saved.textContent = assistant.hasOwnKey ? w('saved') : '';
  examples.hidden = !own || !!notice;
  examples.replaceChildren(...w('examples').map((text) => make('button', { class: 'qa-ex', type: 'button', onclick: () => ask(text) }, text)));
}

function paintTrail(question) {
  const at = running ? turns.length : current, last = turns[at - 1], before = at > 0 ? (last.answer.findings.length ? last.answer.title : last.question) : w('first');
  const earlier = turns.map((turn, i) => ({ turn, i })).filter(({ i }) => i !== at).reverse();
  trail.hidden = false;
  trail.replaceChildren(...[
    make('button', { class: 'qa-back', type: 'button', onclick: () => running ? stop() : go(current > 0 ? current - 1 : -1) }, icon(ICON.back), make('span', {}, before)),
    earlier.length && !running && make('button', { class: 'qa-earlier', type: 'button', 'aria-expanded': String(historyOpen), onclick: () => { historyOpen = !historyOpen; paint().then(() => trail.querySelector(historyOpen ? '.qa-history button' : '.qa-earlier')?.focus()); } }, w('earlier', earlier.length), icon(ICON.down)),
    question && make('p', { class: 'qa-asked', title: question }, question),
    historyOpen && !running && make('ul', { class: 'qa-history' }, ...earlier.map(({ turn, i }) => make('li', {}, make('button', { type: 'button', onclick: () => go(i) }, make('b', {}, turn.question), make('span', {}, turn.answer.title)))), make('li', {}, make('button', { type: 'button', onclick: () => go(-1) }, make('b', {}, w('first'))))),
  ].filter(Boolean));
}

// The first view's own large figure stood without its sample size and range.
function basis() {
  const us = document.querySelector('#finding-grid [aria-pressed=true]'), at = byId('origin-detail');
  if (!us || at.querySelector('.qa-basis')) return;
  at.append(make('span', { class: 'qa-basis' }, `${us.querySelector('small').textContent} · ${us.querySelector('.cmp-n').textContent}`));
}

// The map starts under the words, and no pill lies on another, on the words or outside the page: measured, not guessed.
function fit() {
  for (const name of ['--qa-shift-px', '--qa-low', 'min-height']) box.style.removeProperty(name);
  if (box.hidden) return;
  if (wide.matches) {
    const top = box.getBoundingClientRect().top, low = (examples.hidden ? form : examples).getBoundingClientRect().bottom - top, own = !box.dataset.qaView && !box.classList.contains('is-rest');
    const shift = Math.max(0, Math.round(low - map.offsetTop - map.offsetHeight * 0.05)), panel = box.querySelector('.comparison'), chart = box.classList.contains('chart-view');
    box.style.setProperty('--qa-shift-px', `${shift}px`); box.style.setProperty('--qa-low', `${Math.round(low + 24)}px`);
    box.style.minHeight = `${Math.round(chart ? panel.offsetTop + panel.offsetHeight + 24 : Math.max(map.offsetTop + shift + map.offsetHeight * (own ? 1.56 : 1.08), panel.offsetTop + panel.offsetHeight + map.offsetHeight * 0.2))}px`;
  }
  placePills();
}
const SIDES = [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]];
function placePills() {
  // Where the map will stand: on a wide page it is still gliding there when this runs.
  const { left: mapLeft, width: mapWidth, height: mapHeight, top: mapTop } = map.getBoundingClientRect();
  const area = { left: mapLeft, width: mapWidth, height: mapHeight, top: wide.matches ? box.getBoundingClientRect().top + map.offsetTop + (parseFloat(box.style.getPropertyValue('--qa-shift-px')) || 0) : mapTop }, panel = wide.matches ? box.querySelector('.comparison').getBoundingClientRect().left - 8 : innerWidth - 16, placed = [];
  const origin = map.querySelector('.qa-origin')?.getBoundingClientRect(); if (origin) placed.push({ x: origin.left - area.left, y: origin.top - mapTop, w: origin.width, h: origin.height });
  // The lower edge of the field as it stands in the page (on a phone it sticks to the top while the page scrolls).
  const above = box.querySelector('.atlas-title').getBoundingClientRect().bottom + parseFloat(getComputedStyle(form).marginTop) + form.offsetHeight + (examples.hidden ? 0 : examples.offsetHeight + 12);
  const left = 16 - area.left, right = panel - area.left, top = above + 4 - area.top, bottom = area.height;
  for (const pill of map.querySelectorAll('.qa-pin')) {
    const width = pill.offsetWidth, h = pill.offsetHeight, x = pill.dataset.x / 1000 * area.width, y = pill.dataset.y / 420 * area.height;
    let spot = null;
    for (const far of [1, 1.8]) for (const [dx, dy] of SIDES) {
      if (spot) break;
      const px = Math.min(right - width, Math.max(left, x - width / 2 + dx * (width / 2 + 8) * (dy ? 0.7 : 1) * (dy ? far : 1))), py = y - h / 2 + dy * (h / 2 + 8) * far;
      const fits = py >= top && py + h <= bottom && placed.every((o) => px + width + 4 <= o.x || o.x + o.w + 4 <= px || py + h + 4 <= o.y || o.y + o.h + 4 <= py);
      if (fits) spot = { x: px, y: py, w: width, h };
    }
    pill.hidden = !spot;                        // no room: its arc and its row stay
    if (spot) { placed.push(spot); pill.style.left = `${spot.x}px`; pill.style.top = `${spot.y}px`; }
  }
}

// ---------- behaviour ----------
// The browser keeps its steps over a reload, but the answers are gone then: a step counts only in the load that made it.
const LOAD = performance.timeOrigin, stepOf = (turn) => ({ turn, load: LOAD });
const openKey = (show) => { keyBox.hidden = !show; keyOpen.setAttribute('aria-expanded', String(show)); };
async function move(hash, turn) { historyOpen = false; selected = null; await Atlas.openLink(hash, stepOf(turn)); await paint(); }
async function open(view) { current = -1; notice = ''; home ??= location.hash; await move(hashOf(view), -1); trail.querySelector('.qa-back')?.focus(); }
// To an earlier answer, or (-1) to where the visitor was before the first one.
async function go(i) {
  current = i; notice = '';
  await move(i < 0 ? home ?? '' : turns[i].hash, i);
  (i < 0 ? input : trail.querySelector('.qa-back'))?.focus({ preventScroll: true });
}
// The table of what the map shows; a list out of many comes whole, not only its first ten.
async function download(state) {
  const { reading } = await conversation.readings.shown(state.show, state, Infinity), url = URL.createObjectURL(new Blob(['\ufeff', csvOf(reading)], { type: 'text/csv' }));
  make('a', { href: url, download: `scholar-outflow-${[state.show.startsWith('from') ? '' : state.origin, state.show, state.stay].join('-').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-/, '').slice(0, 80)}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function restore() { history.replaceState(stepOf(current), '', turns[current].hash); selected = null; await Atlas.openLink(turns[current].hash); await paint(); trail.querySelector('.qa-back')?.focus({ preventScroll: true }); }
function stop() { const { question, consent } = running; assistant.stop(); consent?.answer('decline'); running = null; input.value = question; paint(); input.focus(); }

async function ask(question) {
  if (running || !question) return;
  if (!assistant.canAsk) { unsent = question; input.value = question; notice = ['needsKey']; openKey(true); await paint(); key.focus(); return; }
  const turn = running = { question, read: [], asking: null, consent: null };
  notice = ''; historyOpen = false; selected = null; openKey(false); input.value = ''; paint();
  let answer = null, failed = null;
  try { answer = await assistant.ask(question); } catch (error) { failed = error; console.warn('No answer:', error); }
  if (running !== turn) return;                 // stopped, and perhaps asked something else since
  running = null;
  if (answer?.usedUp) { notice = ['usedUp']; input.value = question; openKey(true); }
  else if (failed || !answer || answer.stopped) { const status = failed?.status || failed?.httpStatus; notice = ['failedWith', [401, 403].includes(status) ? 'key' : [402, 429].includes(status) ? 'limit' : 'other']; input.value = question; }
  else {
    home ??= location.hash;
    const here = Atlas.state();
    turns.push({ question, answer, hash: hashOf(answer.view || REST), key: answer.view ? viewKey({ origin: here.origin, ...answer.view }) : null });
    current = turns.length - 1;
    return move(turns[current].hash, current);
  }
  await paint();
}
for (const lang of ['en', 'zh']) WORDS[lang].failedWith = (kind) => WORDS[lang].failed[kind];

form.addEventListener('submit', (e) => { e.preventDefault(); if (running) stop(); else if (input.value.trim()) ask(input.value.trim()); else input.focus(); });
input.addEventListener('keydown', (e) => {
  // Enter that only confirms a word in a Chinese input method must not send the question (Safari).
  if (e.key === 'Enter' && (e.isComposing || e.keyCode === 229)) e.preventDefault();
});
keyOpen.addEventListener('click', () => { openKey(keyBox.hidden); if (!keyBox.hidden) key.focus(); });
key.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } });
key.addEventListener('input', () => { const found = providerForApiKey(key.value.trim()); if (found) { provider.value = providers.indexOf(found); provider.dispatchEvent(new Event('change')); } });
provider.addEventListener('change', () => { getKey.href = providers[provider.value].keyUrl; });
async function useKey(profile) { saveTabByokSetup(profile); await assistant.start(); key.value = ''; notice = ''; await paint(); }
save.addEventListener('click', async () => {
  const value = key.value.trim(), { name, router, model } = providers[provider.value];
  if (!value) return key.focus();
  await useKey(upsertByokProfile({ id: getSelectedByokProfile()?.id, name, router, model, key: value }).profile);
  if (unsent) { openKey(false); input.value ||= unsent; unsent = ''; }
  input.focus();
});
remove.addEventListener('click', async () => { deleteByokProfile(getSelectedByokProfile()?.id); await useKey(null); key.focus(); });

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!keyBox.hidden) { openKey(false); keyOpen.focus(); } else if (historyOpen) { historyOpen = false; paint().then(() => trail.querySelector('.qa-earlier')?.focus()); }
});
box.addEventListener('click', (e) => {
  if (showing && e.target.closest('#download')) { e.stopPropagation(); download(showing); return; }
  const link = e.target.closest('#finding-cta')?.dataset.link;
  if (link) { e.stopPropagation(); Atlas.openLink(link, stepOf(current)); return; }
  const at = e.target.closest('[data-fig]');
  if (!at || at.classList.contains('is-unlinked') || at.classList.contains('qa-arc')) return;
  select(at.dataset.fig);
  if (at.classList.contains('fig-v') && phone.matches) box.querySelector(`.qa-row[data-fig="${at.dataset.fig}"]`)?.scrollIntoView({ block: 'center', behavior: still.matches ? 'auto' : 'smooth' });
}, true);
box.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.qa-row')) { e.preventDefault(); select(e.target.dataset.fig); } });
for (const type of ['pointerover', 'focusin']) box.addEventListener(type, (e) => hover(e.target.closest('[data-fig]')?.dataset.fig));
box.addEventListener('pointerleave', () => hover(null));
addEventListener('resize', fit); document.fonts.ready.then(fit);

// ---------- start ----------
(async () => {
  const [ui] = await Promise.all([import('../runtime/ui.js'), assistant.start(), conversation.atlas]);
  providers = ui.API_KEY_PROVIDERS; providerForApiKey = ui.providerForApiKey;
  provider.append(...providers.map((p, i) => make('option', { value: i }, p.name)));
  provider.value = Math.max(0, providers.findIndex((p) => p.router === getSelectedByokProfile()?.router)); provider.dispatchEvent(new Event('change'));
  const words = box.querySelector('.atlas-title');
  box.classList.add('has-qa');
  words.prepend(trail); headline.after(line); lede.after(body, steps, notes); words.after(form, examples);
  document.addEventListener('atlas-rendered', paint);     // the page drew its own view again: language, length of stay, data
  await paint();
})().catch((error) => console.warn('The assistant did not start; the atlas works without it.', error));
