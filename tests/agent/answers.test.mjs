// The 20 questions: what the reader gets against expected.py, which works from the data files without agent/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rangeOf } from '../../agent/readings.js';
import { source, turn } from './helpers.mjs';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const questions = JSON.parse(fs.readFileSync(here('questions.json'), 'utf8'));
const { questions: expected, returned } = JSON.parse(execFileSync(process.env.PYTHON || 'python3', [here('expected.py')], { encoding: 'utf8' }));
// A figure is right when the line of its place has the value, the number of people and the range.
const plain = (line) => `${line.value} ${line.tail}`.replace(/\u2060/g, '').replace(/([\d.]+)–([\d.]+%)/, '$1%–$2');
const has = (line, want) => line.value === want.value && new RegExp(`(?<![\\d,])${want.n} (?:people|person|人)`).test(plain(line)) && (!want.range || plain(line).includes(want.range));

test('there are 20 questions', () => assert.equal(questions.length, 20));

questions.forEach((question, i) => test(`${i + 1}. ${question.q}`, async () => {
  const want = expected[i];
  // The model names every id it got, and nothing else.
  const { answer, views, text } = await turn(question.q, [question.read], (v) => [...v[0].figures, ...v[0].passages].map((x) => x.id).join(' '));
  const lines = answer.body.find((b) => b.lines)?.lines || [];
  const { figures, passages } = views[0];
  assert.doesNotMatch(JSON.stringify([figures, passages]), /\d+\.\d|\d%|\d,\d{3}|"(?:value|n|range|sample)"/, 'the model must not see a value');

  for (const w of want.rates || []) assert.ok(lines.some((l) => has(l, w)), `${JSON.stringify(w)}\n${text}`);
  if (want.verdict) {
    assert.match(answer.line, want.verdict === 'overlap' ? /the ranges overlap, so the order between them is not settled|的估计范围有重叠，谁高谁低还不能确定/ : /^(?:A larger share .*; the ranges do not overlap\.|.*的比例高于.*，两个估计范围不重叠。)$/);
    const short = (line) => question.read[0] === 'compare_origins' ? line.name.replace(/^(?:From |从)/, '').replace(/ to .*|到.*/, '') : line.name;
    const higher = short(lines.find((l) => has(l, want.rates[want.verdict === 'first' ? 0 : 1]))), other = short(lines.find((l) => short(l) !== higher));
    if (want.verdict !== 'overlap') assert.ok(answer.line.indexOf(higher) >= 0 && answer.line.indexOf(higher) < answer.line.indexOf(other), `${higher} is the higher one: ${answer.line}`);
  }
  if (want.ordered) {
    assert.equal(lines.length, want.ordered.length);
    want.ordered.forEach((w, k) => assert.ok(has(lines[k], w) && (question.q.match(/[一-龥]/) || lines[k].name.includes(w.name)), `place ${k + 1}: ${JSON.stringify(w)}\n${text}`));
  }
  for (const w of want.counts || []) assert.ok(answer.body.some((b) => b.text?.includes(w)), `${w}\n${text}`);
}));

test('the ranges the page works out: the same as every published one', async () => {
  let compared = 0;
  for (const { cc } of await source.origins()) {
    const { countries, institutions } = await source.load(cc);
    for (const { stay, n, stay_ci: published } of [...countries, ...institutions].flatMap((x) => [...Object.values(x.strata), ...Object.values(x.fields || {}).flat()])) {
      if (!n) continue;
      const own = rangeOf(stay, n);
      assert.ok(own.every((x, i) => Math.abs(x - published[i]) < 0.00011), `${cc} ${stay} ${n}: ${own}, published ${published}`);
      compared++;
    }
  }
  assert.ok(compared > 6000);
});
test('the pairs hold all three outcomes', () => assert.deepEqual([returned.length, ...new Set(returned.map((r) => r.verdict))].map(String).sort(), ['10', 'first', 'overlap', 'second']));
for (const { origin, places, names, verdict, ranges } of returned) test(`more returned from: ${origin}, ${names.join(' or ')}`, async () => {
  const { answer } = await turn('x', [['compare_destinations', { origin, destinations: places, outcome: 'ret' }]], 'f1 f2'), the = (name) => name.replace(/^(?=United|Netherlands)/, 'the '), [first, second] = names.map(the);
  if (verdict === 'overlap') assert.match(answer.line, /the ranges overlap, so the order between them is not settled/);
  else assert.equal(answer.line, `A larger share returned from ${verdict === 'first' ? first : second} than from ${verdict === 'first' ? second : first}; the ranges do not overlap.`);
  const { lines } = answer.body.find((b) => b.lines);
  names.forEach((name, i) => assert.ok(plain(lines.find((l) => l.name === name)).includes(ranges[i]), `${name} ${ranges[i]}`));
});
