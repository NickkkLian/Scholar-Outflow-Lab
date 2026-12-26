// The view on the map: every country has a place there, and the address says exactly what an answer showed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onMap } from '../../agent/geo.js';
import { csvOf } from '../../agent/download.js';
import { createReadings, rangeOf, showOf, thinOf } from '../../agent/readings.js';
import { source, turn } from './helpers.mjs';

const readings = createReadings(source), origins = await source.origins();
const rates = (reading) => reading.figures.map((f) => [f.origin.cc, f.place.cc, f.place.institution, f.field, f.stay.key, f.outcome, f.value, f.n]);

test('every country and every institution of the data has a point on the map', async () => {
  for (const { cc } of origins) {
    const data = await source.load(cc);
    for (const place of [cc, ...data.countries.map((c) => c.cc), ...data.institutions.map((it) => it.cc)]) {
      const at = onMap(place);
      assert.ok(at && at[0] >= 0 && at[0] <= 1000 && at[1] >= 0 && at[1] <= 420, place);
    }
  }
});

const READS = [
  ['compare_destinations', { origin: 'ir', destinations: ['ca', 'de'] }],
  ['compare_destinations', { origin: 'br', destinations: ['pt'], outcome: 'ret', stay: 'all' }],
  ['compare_destinations', { origin: 'tr' }],
  ['compare_origins', { destination: 'gb', stay: 'long6' }],
  ['compare_origins', { destination: 'us', origins: ['cn', 'ir'], outcome: 'dual' }],
  ['rank_institutions', { origin: 'ir', country: 'us', field: 'Engineering', kind: 'edu' }],
  ['rank_institutions', { origin: 'cn', field: 'Biochemistry & Genetics' }],
];
for (const [action, args] of READS) test(`the address of ${action} ${JSON.stringify(args)} brings back the same figures`, async () => {
  const reading = await readings[action](args), again = await readings.shown(showOf(reading.view), { origin: args.origin || 'ir', stay: args.stay || 'long' });
  assert.ok(reading.figures.length);
  assert.deepEqual(rates(again.reading), rates(reading));
});

test('the exact spelling in a link wins over a second name that reads the same', async () => {
  const { institutions } = await source.load('eg'), both = institutions.filter((it) => /^Al.Azhar University$/.test(it.name));
  assert.equal(both.length, 2);
  for (const { name, cc } of both) assert.deepEqual((await readings.shown(`at:${encodeURIComponent(name)}`, { origin: 'eg', stay: 'long' }))?.reading.figures[0]?.place.cc, cc);
});
test('single reads of one comparison become the comparison', async () => {
  const one = async (action, args, id) => { const reading = await readings[action](args); return { action, reading, ids: reading.figures.map((_, i) => `${id}${i}`), stepIds: [] }; };
  const [both, ...rest] = readings.together([await one('compare_destinations', { origin: 'ir', destinations: ['de'] }, 'a'), await one('compare_destinations', { origin: 'ir', destinations: ['ca'] }, 'b')]);
  assert.equal(rest.length, 0);
  assert.deepEqual(rates(both.reading), rates(await readings.compare_destinations({ origin: 'ir', destinations: ['ca', 'de'] })));
  assert.deepEqual(both.ids, ['b0', 'a0']);
  // Another starting country or another length of stay is another comparison.
  for (const other of [{ origin: 'in', destinations: ['ca'] }, { origin: 'ir', destinations: ['ca'], stay: 'long6' }])
    assert.equal(readings.together([await one('compare_destinations', { origin: 'ir', destinations: ['de'] }, 'a'), await one('compare_destinations', other, 'b')]).length, 2);
});

test('an address changed by hand shows nothing instead of failing', async () => {
  for (const show of ['', 'dest', 'dest:%E0%A4%A', 'from:zz:cn', 'at:Nowhere', 'inst:ca:Magic', 'other:x', 'dest:zz'])
    assert.ok(!(await readings.shown(show, { origin: 'ir', stay: 'long' }))?.reading.figures.length || show === 'dest', show);
});

test('the published texts name the number of starting countries that the data has', () => {
  for (const file of ['agent-manifest.json', 'scholar_outflow_lab.hocon', 'scholar_outflow_lab.network.json', 'agent/say.js']) {
    const said = [...fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').matchAll(/(\d+) (?:(?:starting )?countries|个国家)/g)].map((m) => Number(m[1]));
    assert.ok(said.length && said.every((n) => n === origins.length), `${file}: ${said}`);
  }
});

test('too few people: the view is that route and that length of stay, with the count and no rate', async () => {
  const { answer } = await turn('Iran to Portugal, 2-3 years?', [['compare_destinations', { origin: 'Iran', destinations: ['Portugal'], stay: 'short' }]], '');
  assert.deepEqual([answer.view.show, answer.view.origin, answer.view.stay], ['dest:pt', 'ir', 'short']);
  const again = await readings.shown(answer.view.show, answer.view), n = (await source.load('ir')).countries.find((c) => c.cc === 'pt').strata.short.n;
  assert.deepEqual(again.reading.figures, []);
  assert.deepEqual(thinOf(again.reading).map((t) => [t.place.cc, t.n]), [['pt', n]]);
  const both = await readings.shown('dest:ca,pt', { origin: 'ir', stay: 'short' });
  assert.deepEqual([both.reading.figures.map((f) => f.place.cc), thinOf(both.reading).map((t) => t.place.cc)], [['ca'], ['pt']]);
});
test('visas, own chances and a country that is not covered have no view of their own', async () => {
  for (const [q, reads] of [['What are my visa chances?', []], ['From Poland to France?', [['compare_destinations', { origin: 'Poland', destinations: ['France'] }]]]]) assert.equal((await turn(q, reads, '')).answer.view, null);
});

test('the download holds the whole view, with sample size and range in every row that has a rate', async () => {
  const state = { origin: 'ir', stay: 'long' }, rows = async (show, s = state) => csvOf((await readings.shown(show, s, Infinity)).reading).trim().split('\n').slice(1).map((r) => r.match(/("([^"]|"")*"|[^,]*)(,|$)/g).slice(0, 18).map((c) => c.replace(/,$/, '')));
  const data = await source.load('ir'), canada = data.institutions.filter((it) => it.cc === 'ca' && it.strata.long.n >= data.meta.min_n_inst), listed = await rows('inst:ca');
  assert.equal(listed.length, canada.length);
  for (const [, , name, , years, stay, , , , n, low, high, ...others] of listed) {
    const { long } = canada.find((it) => it.name === name.replace(/^"|"$/g, '')).strata;
    assert.deepEqual([years, stay, n, low, high].map(String), ['4+', long.stay, long.n, ...long.stay_ci].map(String));
    assert.deepEqual(others.map(Number), ['dual', 'ret', 'onward'].flatMap((o) => rangeOf(long[o], long.n)));
  }
  assert.deepEqual((await rows('dest:pt', { origin: 'ir', stay: 'short' })).map((r) => [r[1], r[4], r[5], r[9]]), [['Portugal', '2–3', '', String(data.countries.find((c) => c.cc === 'pt').strata.short.n)]]);
  assert.equal((await rows('at:Concordia%20University')).length, 1 + data.institutions.find((it) => it.name === 'Concordia University').fields.long.length);
});
