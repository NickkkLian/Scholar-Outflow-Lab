// The 20 questions: what the reader gets against expected.py, which works from the data files without agent/.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { turn } from './helpers.mjs';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
const questions = JSON.parse(fs.readFileSync(here('questions.json'), 'utf8'));
const expected = JSON.parse(execFileSync(process.env.PYTHON || 'python3', [here('expected.py')], { encoding: 'utf8' }));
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
