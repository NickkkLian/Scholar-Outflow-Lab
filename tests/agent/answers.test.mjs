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
const has = (figure, want) => figure.value === want.value && figure.label.includes(want.n) && (!want.range || figure.label.includes(want.range));

test('there are 20 questions', () => assert.equal(questions.length, 20));

questions.forEach((question, i) => test(`${i + 1}. ${question.q}`, async () => {
  const want = expected[i];
  // The model names every id it got, and nothing else.
  const { answer, views, text } = await turn(question.q, [question.read], (v) => [...v[0].figures, ...v[0].counts].map((f) => `[[${f.id}]]`).join('\n'));
  const cited = answer.blocks.flatMap((b) => b.parts).filter((p) => p.figure).map((p) => p.figure);
  const found = answer.findings.flatMap((f) => f.items).map((i) => i.figure).filter(Boolean);
  assert.equal(answer.notes.length, 0, text);
  assert.doesNotMatch(JSON.stringify(views).replace(/"id":"\w+"|"[fn]\d+"/g, ''), /\d+\.\d|\d%|"(?:value|n|range|sample)"/, 'the model must not see a value');

  for (const w of want.rates || []) for (const [where, list] of [['the finding', found], ['the prose', cited]]) assert.ok(list.some((f) => has(f, w)), `${JSON.stringify(w)} missing in ${where}\n${text}`);
  if (want.verdict) {
    const { line, items } = answer.findings[0];
    assert.match(line, want.verdict === 'overlap' ? /the ranges overlap, so the order between them is not settled|的估计范围有重叠，谁高谁低还不能确定/ : /^(?:A larger share .*; the ranges do not overlap\.|.*的比例高于.*，两个估计范围不重叠。)$/);
    const higher = items.find((i) => has(i.figure, want.rates[want.verdict === 'first' ? 0 : 1])).name, other = items.find((i) => i.name !== higher).name;
    if (want.verdict !== 'overlap') assert.ok(line.indexOf(higher) >= 0 && line.indexOf(higher) < line.indexOf(other), `${higher} is the higher one: ${line}`);
  }
  if (want.ordered) {
    const { items } = answer.findings[0];
    assert.equal(items.length, want.ordered.length);
    want.ordered.forEach((w, k) => assert.ok(has(items[k].figure, w) && (question.q.match(/[一-龥]/) || items[k].name.includes(w.name)), `place ${k + 1}: ${JSON.stringify(w)}\n${text}`));
  }
  for (const w of want.counts || []) assert.ok(cited.some((f) => f.value === w), `${w}\n${text}`);
}));
