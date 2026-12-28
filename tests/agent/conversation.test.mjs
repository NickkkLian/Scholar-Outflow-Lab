// What an answer says and shows, with a scripted model: the finding, the replies, the next steps, the other sites.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Conversation, asText } from '../../agent/conversation.js';
import { Reach, allowance, offerIn } from '../../agent/reach.js';
import { routeIn } from '../../agent/places.js';
import { REPLIES, SAY } from '../../agent/say.js';
import { EXAMPLES } from '../../agent/steps.js';
import { relay } from '../../relay/relay.js';
import { source, turn } from './helpers.mjs';

const to = (origin, destinations, more = {}) => ['compare_destinations', { origin, destinations, ...more }];
const IRAN = to('Iran', ['Canada', 'Germany']), CANADA = ['rank_institutions', { origin: 'Iran', country: 'Canada' }], US = ['compare_origins', { destination: 'US', origins: ['China', 'Iran'] }];
const labels = (answer) => answer.body.flatMap((b) => b.buttons || []).map((b) => b.label);

// ---- the finding ----
const FINDINGS = [
  [IRAN, 'A larger share stayed in Canada than in Germany; the ranges do not overlap.', '留在加拿大的比例高于德国，两个估计范围不重叠。'],
  [to('Iran', ['Canada', 'Australia']), 'Australia and Canada: the ranges overlap, so the order between them is not settled.', '澳大利亚和加拿大的估计范围有重叠，谁高谁低还不能确定。'],
  [to('Iran', ['US', 'Canada', 'Germany']), 'Highest share: the United States; no other range reaches it.', '比例最高的是美国，其他国家的估计范围都够不到它。'],
  [to('Iran', ['US', 'Canada', 'Australia', 'Germany']), "Highest share: the United States. Australia's range overlaps with it, so the order between the two is not settled.", '比例最高的是美国。澳大利亚的估计范围与它重叠，这两个谁高谁低还不能确定。'],
  [US, 'A larger share of the researchers from Iran stayed than of those from Mainland China; the ranges do not overlap.', '从伊朗出发的研究者，留下的比例高于从中国大陆出发的，两个估计范围不重叠。'],
  [CANADA, 'Concordia University ranks first of 22 institutions in Canada, by the low end of its range.', '加拿大 22 所机构中，Concordia University 排第一（按估计范围的下限排序）。'],
  [to('China', ['US', 'UK'], { outcome: 'ret' }), 'The United Kingdom and the United States: the ranges overlap, so the order between them is not settled.', '英国和美国的估计范围有重叠，谁高谁低还不能确定。'],
  [to('Nigeria', ['UK', 'Canada'], { outcome: 'ret' }), 'A larger share returned from the United Kingdom than from Canada; the ranges do not overlap.', '在英国工作过的人，回流的比例高于在加拿大工作过的，两个估计范围不重叠。'],
  [to('China', ['US', 'UK', 'Canada', 'Germany'], { outcome: 'dual' }), 'Highest share with posts in both countries: the United States; no other range reaches it.', '两国任职比例最高的是美国，其他国家的估计范围都够不到它。'],
  [['compare_origins', { destination: 'US', origins: ['China', 'Iran'], outcome: 'onward' }], 'A larger share of the researchers from Iran moved on than of those from Mainland China; the ranges do not overlap.', '从伊朗出发的研究者，去第三国的比例高于从中国大陆出发的，两个估计范围不重叠。'],
  [to('Iran', ['US']), '', ''],
];
for (const [read, en, zh] of FINDINGS) test(`the finding: ${en || 'none for one figure'}`, async () => {
  assert.equal((await turn('x', [read], 'f1')).answer.line, en);
  assert.equal((await turn('伊朗', [read], 'f1')).answer.line, zh);
});
test('with many ranges that overlap, the finding says how many, as the data files have it', async () => {
  const { answer } = await turn('x', [['compare_origins', { destination: 'France', stay: 'long6' }]], 'f1'), rows = [];
  for (const { cc } of await source.origins()) { const data = await source.load(cc), c = data.countries.find((x) => x.cc === 'fr'); if (c?.strata.long6.n >= data.meta.min_n_country) rows.push(c.strata.long6); }
  const top = rows.reduce((a, b) => b.stay > a.stay ? b : a), close = rows.filter((r) => r !== top && r.stay_ci[1] >= top.stay_ci[0]).length;
  assert.ok(close > 3);
  assert.match(answer.line, new RegExp(`The ranges of ${close} others overlap with it`));
});
test('two universities: the share is of those who stayed in the country, not at the university', async () => {
  const reads = ['Massachusetts Institute of Technology', 'Stanford University'].map((name) => ['look_up_institution', { origin: 'India', name }]);
  const { answer, text } = await turn('From India: MIT or Stanford?', reads, (v) => v.map((x) => x.figures[0].id).join(' '));
  assert.match(text, /Stanford University: 57\.8% stayed in the United States/);
  assert.equal(answer.view.show.split(':')[0], 'at');
  assert.doesNotMatch(text, /stayed (?:longer )?at /);
});
test('titles, and who was counted', async () => {
  assert.equal((await turn('伊朗', [IRAN], 'f1')).answer.title, '从伊朗出发：加拿大还是德国');
  assert.match((await turn('伊朗', [IRAN], 'f1')).text, /从伊朗出发、在境外工作 4 年以上的研究者。/);
  assert.equal((await turn('x', [to('China', ['US'], { outcome: 'ret' })], 'f1')).answer.title, 'From Mainland China: United States · Returned');
});
test('a line says what the title does not: the starting country, the length of stay', async () => {
  assert.match((await turn('x', [US], 'f1 f2')).text, /From Mainland China to the United States: 19\.1% stayed/);
  assert.match((await turn('x', [IRAN, to('Iran', ['Canada'], { stay: 'long6' })], 'f1 f3')).text, /^Canada, 6 or more years: /m);
  assert.doesNotMatch((await turn('x', [IRAN], 'f1')).text, /^Canada, /m);
});
test('one starting country into one place: the starting country is always said', async () => {
  const { answer, conversation } = await turn('pakistani here, 6+ years in the US', [['compare_origins', { destination: 'United States', origins: ['Pakistan'], stay: 'long6' }]], 'f1');
  assert.deepEqual([answer.title, answer.view.show], ['From Pakistan: United States', 'dest:us']);
  assert.match(asText(await conversation.open({ view: { show: 'from:us:pk', origin: 'pk', stay: 'long6' } }, 'en')), /^From Pakistan to the United States: /m);
});
test('each outcome has its own words', async () => {
  const [toronto] = [[['look_up_institution', { origin: 'China', name: 'University of Toronto' }]]];
  const en = (await turn('x', toronto, 'f1 f2 f3 f4')).text, zh = (await turn('中国', toronto, 'f1 f2 f3 f4')).text;
  for (const re of [/% stayed in Canada/, /% held posts in both countries/, /% returned to Mainland China/, /% moved on to a third country/]) assert.match(en, re);
  for (const re of [/% 留在加拿大/, /% 在两国任职/, /% 回到中国大陆/, /% 去了第三国/]) assert.match(zh, re);
});
test('starting countries are compared only with the caution about sample frames', async () => {
  assert.match((await turn('x', [US], 'f1')).text, /sample frames differ by origin/);
  assert.doesNotMatch((await turn('x', [IRAN], 'f1')).text, /sample frames differ/);
});

// ---- whose count, whose date ----
const paragraphs = (answer) => answer.body.map((b) => b.text).filter(Boolean), passage = (view, re) => view.passages.find((p) => re.test(p.says)).id;
test('two counts in one answer: each names its own starting country and length of stay', async () => {
  const counts = /destinations have enough/, { answer, conversation } = await turn('How many destinations are covered for Indian and for Vietnamese researchers?', [to('India'), to('Vietnam')], (v) => v.map((x) => passage(x, counts)).join(' '));
  const [india, vietnam] = paragraphs(answer).filter((p) => counts.test(p));
  assert.match(india, /researchers from India .* 4 or more years.* 32 destinations/i);
  assert.match(vietnam, /researchers from Vietnam .* 4 or more years.* 15 destinations/i);
  // The follow-up reads nothing and gives the sentence alone.
  const again = await turn('And how many was that for Vietnam?', [], conversation.ledger.named('p1 p2 p3')[1], { conversation });
  assert.deepEqual(paragraphs(again.answer).filter((p) => counts.test(p)), [vietnam]);
});
test('a count for another length of stay says so', async () => {
  const { text } = await turn('x', [to('Iran', ['Canada']), to('Iran', undefined, { stay: 'short' })], (v) => `f1 ${passage(v[1], /destinations have enough/)}`);
  assert.match(text, /researchers from Iran .* 2–3 years.* 17 destinations/i);
});
test('the date of a data file names whose file it is', async () => {
  const date = /were? made|was made/, dates = async (args) => (await turn('How old are the figures for Iran?', [to('Iran', ['Canada']), ['about_the_data', args]], (v) => `f1 ${passage(v[1], date)}`)).text.split('\n').find((l) => date.test(l));
  assert.match(await dates({ origin: 'Iran' }), /Iran.* 2026-07-27/);
  assert.match(await dates({}), /Mainland China.* 2026-08-08/);
});
test('no sentence about the data has two figures: with the figure left out, it still says which one is meant', async () => {
  const { passageIn } = await import('../../agent/say.js'), readings = new Conversation(source).readings, seen = new Map();
  const reads = [];
  for (const { cc: origin } of await source.origins()) {
    const { institutions } = await source.load(origin), top = institutions[0], places = [...new Set(institutions.slice(0, 40).map((it) => it.cc))].slice(0, 3);
    reads.push(['about_the_data', { origin }]);
    for (const stay of ['long', 'long6', 'short', 'all']) {
      reads.push(['compare_destinations', { origin, stay }], ['look_up_institution', { origin, name: top.name, stay }], ['look_up_institution', { origin, name: institutions.at(-1).name, stay }]);
      for (const country of ['', ...places]) for (const kind of ['', 'edu', 'inst']) for (const field of ['', 'Engineering', 'Medicine']) reads.push(['rank_institutions', { origin, stay, country, kind, field }]);
    }
  }
  for (const [action, args] of reads) for (const p of (await readings[action](args)).passages || []) for (const lang of ['en', 'zh']) {
    const masked = passageIn(lang, { ...p, value: '…' }), says = passageIn(lang, p);
    assert.equal(seen.get(masked) ?? says, says, JSON.stringify(args));
    seen.set(masked, says);
  }
  assert.ok(seen.size > 1000, String(seen.size));
});
test('a place in the ranking says on which length of stay it rests', async () => {
  const { text } = await turn('x', [['look_up_institution', { origin: 'India', name: 'MIT', stay: 'all' }]], 'f1 p1 p2');
  assert.match(text, /number \d+ in the list .* India.*4 or more years/);
  assert.match(text, /group R\d for researchers from India.*4 or more years/);
});
test('an empty list says for which length of stay', async () => {
  const empty = ['rank_institutions', { origin: 'Iran', country: 'Germany', field: 'Chemistry', stay: 'short' }];
  assert.match((await turn('x', [empty], '')).text, /No institution in Germany .* Iran.* Chemistry.* 2–3 years/);
  assert.match((await turn('伊朗', [empty], '')).text, /德国.*伊朗.*化学.*2–3 年/);
});
test('why an institution is not listed: the minimum is counted on 4 or more years, and says so', async () => {
  const missing = [['look_up_institution', { origin: 'India', name: 'University of Nowhere', stay: 'short' }], ['rank_institutions', { origin: 'Iran', country: 'Germany', kind: 'inst', stay: 'short' }]];
  for (const read of missing) {
    assert.match((await turn('x', [read], '')).text, /at least 25 of them who worked there for 4 or more years/);
    assert.match((await turn('机构', [read], '')).text, /至少有 25 人在那里工作 4 年以上/);
  }
  for (const { cc } of await source.origins()) assert.ok((await source.load(cc)).institutions.every((it) => it.strata.long.n >= 25), cc);
});

test('a reply that the model only talks about before its line of ids is not given', async () => {
  // What Claude Haiku 5.5 wrote through the relay on Dec 26.
  const said = "r_elsewhere isn't right here; the atlas has no figure because the sample is too small. I'll answer with the passage and the next steps.\n\np1 s1 s2";
  const { text, conversation } = await turn('Iran to Portugal, 2-3 years: how many stayed?', [to('Iran', ['Portugal'], { stay: 'short' })], said);
  assert.doesNotMatch(text, /elsewhere/);
  assert.deepEqual(conversation.ledger.named(said), ['p1', 's1', 's2']);
  assert.deepEqual(conversation.ledger.named('I cannot confirm that: r_elsewhere, then [[s1]].'), ['r_elsewhere', 's1']);
  assert.deepEqual(conversation.ledger.named('Here: s2, not r_about\n**r_none** p1'), ['s2', 'r_none', 'p1']);
});

test('two figures and two reads: the answer is the read that holds both, with its finding', async () => {
  const { answer } = await turn('Iran and China in the US', [to('Iran', ['United States']), ['compare_origins', { destination: 'United States', origins: ['Iran', 'China'] }]], 'f1 f2 s6');
  assert.equal(answer.title, 'United States, by starting country');
  assert.match(answer.line, /^A larger share .*Iran.*; the ranges do not overlap\.$/);
});
test('a passage that answers stands without the general reply beside it', async () => {
  const { text } = await turn('How many authors were sampled for Russia, and how many moved?', [['about_the_data', { origin: 'Russia' }]], 'r_about p4 p5');
  assert.match(text, /111,396 authors from Russia were sampled\.\n9,943 of/);
  assert.doesNotMatch(text, /The atlas shows where researchers/);
});
test('the relay in the manifest is the one of wrangler.toml, an own key does not go there, and its two sentences are told apart', async () => {
  const file = (name) => fs.readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8'), { llm_router: router } = JSON.parse(file('agent-manifest.json')), host = /pattern = "([^"]+)"/.exec(file('relay/wrangler.toml'))[1];
  assert.deepEqual([router.base_url, router.publisher_funded], [`https://${host}/v1`, true]);
  assert.notEqual(new URL(router.byok_router).host, host);
  for (const [said, whose] of [['visitor', 'hour'], ['total', 'total']]) for (const content of ['Iran?', '伊朗？']) {
    const response = await relay(new Request(`https://${host}/v1/chat/completions`, { method: 'POST', headers: { Origin: 'https://a.example' }, body: JSON.stringify({ messages: [{ role: 'user', content }] }) }), { origins: ['https://a.example'], budget: { take: async () => said } });
    assert.equal(allowance(await response.text()), whose);
  }
});

test('nothing read, and the question names a route: the atlas reads it, and an earlier figure of another route is no answer', async () => {
  // Seen with the real model on Dec 26: a question about India and the UK was answered with Iran and Canada, or with no figure.
  for (const [q, first, other, own] of [['My professor says 85 percent of Indian researchers stay in the UK.', 'I am from Iran. Canada or Germany?', 'Canada', /United Kingdom: 42\.2%.*872 people/], ['听说印度人去英国八成都留下了，真的吗？', '伊朗出发，加拿大还是德国？', '加拿大', /英国：42\.2%.*872 人/]]) for (const said of ['r_elsewhere f1 s1', 'r_elsewhere', 'f1']) {
    const { conversation } = await turn(first, [IRAN], 'f1 f2'), { answer, text } = await turn(q, [], said, { conversation });
    assert.match(text, own);
    assert.equal(text.includes(REPLIES.r_elsewhere[answer.lang].text), said !== 'f1');
    assert.equal(answer.view.origin, 'in');
    assert.doesNotMatch(text, new RegExp(`${other}[:：] ?\\d`));
    assert.match((await turn('How many people is that for Canada?', [], 'f1', { conversation })).text, /1,687 people/);
    assert.match((await turn('How many people is that?', [], 'f1', { conversation })).text, /1,687 people/);
  }
});

test('a route is read for the visitor only where the question says who starts where', async () => {
  const { conversation } = await turn('I am from Iran. Canada or Germany?', [IRAN], 'f1 f2');
  for (const q of ['Someone told me 85 percent stay in the UK.', 'My friend says half of the British researchers in India stay.', 'Half of the people at the Indian Institute of Technology leave for the UK?', '有人说英国八成都留下了']) {
    const { answer } = await turn(q, [], 'r_elsewhere f1', { conversation });
    assert.deepEqual([answer.title, answer.view], [REPLIES.r_elsewhere[answer.lang].title, null], q);
  }
  assert.match((await turn('I am Iranian. Will I get a visa for Portugal?', [], 'r_none', { conversation })).text, /From Iran: Portugal|Portugal/);
  // An earlier figure of the same place and another starting country is no answer either.
  const other = (await turn('I am from Iran. The UK?', [to('Iran', ['United Kingdom'])], 'f1')).conversation;
  assert.match((await turn('And how is it for Indian people in the UK?', [], 'f1', { conversation: other })).text, /872 people/);
  for (const { cc, name } of await source.origins()) assert.deepEqual(routeIn(`I moved from ${name} to Canada, 85 percent stay?`), { origin: cc, places: ['ca'] });
  assert.equal(routeIn('My friend says 80 percent come back from Canada to Iran.'), null);
  assert.deepEqual((await turn('Hello from India to the UK', [], 'r_about', { conversation })).answer.view, null);
});

// ---- always there ----
const NOTHING_READ = ['', 'You will get a visa.', 'f1 p3 s2', '[[f1]]', '74%', '你可以留下。'];
test('every answer ends with what the shares are not about, in its language', async () => {
  assert.deepEqual([SAY.en.always, SAY.zh.always], ['Shares of sampled researchers. Nothing here is about visas or one person’s chances.', '这里是抽样研究者的比例，与签证或某个人的机会无关。']);
  for (const [q, lang] of [['Hi', 'en'], ['你好', 'zh']]) for (const [reads, text] of [[[IRAN], 'f1'], [[], ''], [[], 'r_none'], [[['about_the_data', {}]], 'p1'], [[to('Poland', ['France'])], 'r_start']]) assert.ok((await turn(q, reads, text)).text.endsWith(SAY[lang].always), `${q} ${text}`);
});
test('nothing read and no known id: the reader gets what the atlas can answer, with the examples', async () => {
  for (const text of NOTHING_READ) for (const [q, lang] of [['Will I get a visa?', 'en'], ['枫叶卡难吗？', 'zh']]) {
    const { answer } = await turn(q, [], text);
    assert.deepEqual([answer.title, answer.body[0].text, labels(answer), answer.view], [REPLIES.r_about[lang].title, REPLIES.r_about[lang].text, EXAMPLES.map((e) => e.words.text[lang]), null]);
  }
});
test('something read and no known id: the view and its finding, and what the atlas can answer', async () => {
  const { answer, text } = await turn('x', [IRAN], 'Germany is better.');
  assert.equal(answer.title, 'From Iran: Canada or Germany');
  assert.ok(text.includes(REPLIES.r_about.en.text));
});

// ---- replies and reasons ----
test('what the atlas has no figure on is said before the figure it has', async () => {
  for (const id of ['r_none', 'r_elsewhere']) for (const ids of [`${id} f1`, `f1 ${id}`]) {
    const { body, title } = (await turn('Chances of a visa for Canada, from Iran?', [to('Iran', ['Canada'])], ids)).answer;
    assert.equal(title, 'From Iran: Canada');
    assert.equal(body[0].text, REPLIES[id].en.text);
    assert.ok(body[2].lines);
  }
});
test('the 13 starting countries are buttons, and each one has an answer', async () => {
  for (const [reads, text] of [[[], 'r_start'], [[to('Poland', ['France', 'Germany'])], 'r_start'], [[to('Poland', ['France', 'Germany'])], ''], [[to('Poland', ['Portugal'], { stay: 'short' })], '']]) {
    const { answer, conversation } = await turn('France or Germany?', reads, text), buttons = answer.body.find((b) => b.buttons).buttons;
    assert.deepEqual(buttons.map((b) => b.view.origin), (await source.origins()).map((o) => o.cc));
    for (const button of buttons) {
      const next = await conversation.open(button, 'en');
      assert.ok(next.body.some((b) => b.lines), button.label);
    }
    if (reads[0]?.[1].stay !== 'short' && reads.length) assert.equal(buttons.find((b) => b.view.origin === 'cn').view.show, 'dest:fr,de');   // the comparison that was asked for
  }
});
test('a place without a starting country: the view of the place, and each country leads to its own share there', async () => {
  const { answer, conversation } = await turn('Would someone like me stay in Canada?', [['compare_origins', { destination: 'Canada' }]], 'r_start'), { buttons } = answer.body.find((b) => b.buttons);
  assert.deepEqual([answer.title, answer.view.show, buttons.length], ['Canada, by starting country', 'from:ca', 13]);
  assert.equal((await conversation.open(buttons.find((b) => b.view.origin === 'in'), 'en')).title, 'From India: Canada');
});
test('nothing read: the 13 countries lead to the place the question names, if it names one that has figures', async () => {
  const leads = async (question) => new Set((await turn(question, [], 'r_start')).answer.body.find((b) => b.buttons).buttons.map((b) => b.view.show));
  for (const [question, show] of [['Would someone like me stay in Canada?', 'dest:ca'], ['像我这样的人会留在加拿大吗？', 'dest:ca'], ['Would I stay in the U.S.?', 'dest:us'], ['Would it be fine for us?', 'dest'], ['Would I stay in Canada or in Germany?', 'dest'], ['Would I stay in Bhutan?', 'dest']])
    assert.deepEqual([...await leads(question)], [show], question);
});
test('too few people: the count and the minimum, no rate, and steps that have one', async () => {
  const { text, answer } = await turn('From China to Denmark, 6 or more years?', [to('China', ['Denmark'], { stay: 'long6' })], 's1');
  assert.match(text, /Too few people in the sample for a rate, 6 or more years in Denmark: from Mainland China \(\d+ people\)\. A rate needs 60\./);
  assert.doesNotMatch(text, /\d%/);
  assert.ok(labels(answer).length);
});
test('a name the model wrote is repeated only as the visitor wrote it', async () => {
  const read = [['look_up_institution', { origin: 'Iran', name: 'Hogwarts' }]];
  assert.match((await turn('hogwarts, from Iran?', read, '')).text, /^“hogwarts” is not listed/m);
  assert.match((await turn('That school with the owls?', read, '')).text, /^That institution is not listed/m);
});
test('a figure of an earlier answer brings its view back; thanks do not', async () => {
  const first = await turn('Iran to Canada or Germany?', [IRAN], 'f1 f2'), { conversation } = first, again = await turn('How many people is that?', [], 'f1', { conversation });
  assert.deepEqual([again.answer.title, again.answer.view], [first.answer.title, first.answer.view]);
  assert.match(again.text, /1,687 people/);
  assert.equal((await turn('Thank you', [], 'r_thanks', { conversation })).answer.view, null);
});
test('the instructions name every reply there is, and no other', () => {
  const said = new Set(fs.readFileSync(new URL('../../scholar_outflow_lab.hocon', import.meta.url), 'utf8').match(/\br_[a-z]+\b/g));
  assert.deepEqual([...said].sort(), Object.keys(REPLIES).sort());
});

// ---- the next steps ----
const STEPS_OF = [IRAN, CANADA, US, to('Iran', undefined), to('Iran', ['Portugal'], { stay: 'short' }), to('India', ['China']), to('Brazil', ['Portugal'], { outcome: 'ret' }), ['compare_origins', { destination: 'Canada' }], ['look_up_institution', { origin: 'China', name: 'University of Toronto' }],
  ['look_up_institution', { origin: 'Iran', name: 'Nowhere College' }], ['rank_institutions', { origin: 'India' }], ['rank_institutions', { origin: 'Iran', country: 'US', field: 'Engineering', kind: 'edu' }], ['rank_institutions', { origin: 'Iran', country: 'Portugal' }], ['rank_institutions', { origin: 'Iran', country: 'Canada', field: 'Astrology' }]];
for (const [action, args] of STEPS_OF) test(`every next step has an answer: ${action} ${JSON.stringify(args)}`, async () => {
  const conversation = new Conversation(source), { next_steps: steps } = await conversation.read(action, args);
  assert.ok(steps.length);
  assert.equal(new Set(steps.map((s) => s.step)).size, steps.length, 'two steps with the same words');
  for (const { id } of steps) for (const lang of ['en', 'zh']) {
    const { label, view } = (await conversation.answer('x', id, { lang })).body.findLast((b) => b.buttons).buttons.at(-1), answer = await conversation.open({ label, view }, lang);
    assert.ok(answer.body.some((b) => b.lines), `${label}\n${asText(answer)}`);
  }
});
test('the other way round is a step where the data has both directions', async () => {
  const conversation = new Conversation(source), { next_steps: steps } = await conversation.read(...to('India', ['China']));
  assert.ok(steps.some((s) => s.step === 'From Mainland China to India'));
});
test('the examples have an answer, two with figures and one with too few people', async () => {
  const conversation = new Conversation(source), answers = await Promise.all(EXAMPLES.map((e) => conversation.open(e, 'en')));
  assert.deepEqual(answers.map((a) => a.body.some((b) => b.lines)), [true, true, false]);
  assert.match(asText(answers[2]), /Too few people/);
});

// ---- other sites ----
const PARTNER = { name: 'Opportunity Compass', url: 'https://opportunity-compass.github.io/', text: 'We found 3 calls, deadline 2027-01-15. 80% are in Italy. f1 https://example.org/call' };
test("a partner's words are shown as its own, and an id in them is not a figure", async () => {
  const { answer } = await turn('Open calls?', [], 'It has 3 open calls.', { partners: [PARTNER] });
  assert.equal(answer.title, 'Opportunity Compass answered');
  assert.deepEqual(answer.body[0], { partner: PARTNER });
  assert.deepEqual([answer.body.length, answer.rest], [1, false]);           // the box, and nothing after it but the fixed line
  assert.equal((await turn('Open calls?', [], '', { partners: [{ ...PARTNER, text: '' }] })).answer.body[1].text, REPLIES.r_about.en.text);   // no answer from there: what can be asked here
});
test('"nothing was sent" is said only when nothing was sent', async () => {
  assert.equal((await turn('Open calls?', [], '', { declined: true })).answer.declined, SAY.en.declined);
  assert.equal((await turn('Open calls?', [], '', { declined: true, partners: [PARTNER] })).answer.declined, null);
});
test('during a question the page reaches only its own site, the model service and a site the visitor said yes to', async () => {
  const sent = [], scope = { fetch: async (url) => { sent.push(String(url?.url ?? url)); return 'ok'; } }, reach = new Reach(scope, 'https://atlas.example/lab/'), refused = (url) => assert.rejects(() => scope.fetch(url), /was not asked for/);
  await scope.fetch('https://third.example/a');             // no question is running
  reach.only('https://models.example/v1');
  await scope.fetch('data/origins.json'); await scope.fetch(new URL('https://models.example/v1/chat/completions'));
  await refused('https://third.example/a'); await refused({ url: 'https://third.example/a' }); await refused('//third.example/a'); await refused('https://partner.example/x');
  reach.also('partner.example');
  await scope.fetch('https://partner.example/x');
  reach.all();
  assert.deepEqual(sent, ['https://third.example/a', 'data/origins.json', 'https://models.example/v1/chat/completions', 'https://partner.example/x']);
});

test('a question about open positions is offered to the other site, no other question is, and never a read of this one', () => {
  const tools = ['website_scholar_compare', 'opportunity_compass', 'website_scholar_about'].map((name) => ({ function: { name } })), offered = (question, has = tools) => offerIn(question, has)?.[0].function.name ?? null;
  for (const question of ['Are there open PhD calls in Germany?', 'Any postdoc positions in Canada?', 'PhD vacancies in the UK', 'Is there funding for this?', '德国有博士招生吗？', '加拿大有什么奖学金？']) assert.equal(offered(question), 'opportunity_compass', question);
  for (const question of ["I'm from Iran. Canada or Germany?", 'My professor says 85 percent of Indian researchers stay in the UK.', 'Iran to Portugal, 2-3 years?', 'What do you call a stay?', '伊朗人去德国还是加拿大？']) assert.equal(offered(question), null, question);
  assert.equal(offered('Are there open PhD calls in Germany?', [tools[0]]), null, 'without another site there is nothing to offer');
});
