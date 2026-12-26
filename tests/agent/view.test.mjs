// The view on the map: every country has a place there, and the address says exactly what an answer showed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onMap } from '../../agent/geo.js';
import { createReadings, showOf } from '../../agent/readings.js';
import { source } from './helpers.mjs';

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

test('single reads of one comparison become the comparison', async () => {
  const one = async (action, args, id) => { const reading = await readings[action](args); return { action, reading, ids: reading.figures.map((_, i) => `${id}${i}`), countIds: [] }; };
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
  for (const file of ['agent-manifest.json', 'scholar_outflow_lab.hocon', 'scholar_outflow_lab.network.json']) {
    const said = [...fs.readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8').matchAll(/(\d+) starting countries/g)].map((m) => Number(m[1]));
    assert.ok(said.length && said.every((n) => n === origins.length), `${file}: ${said}`);
  }
});
