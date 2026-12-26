// What other sites get through the bridge: finished quotes, the finding as the page words it, and no write.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ActionRegistry } from '../../runtime/actions.js';

globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(fileURLToPath(url), 'utf8')) });
const bridge = await import('../../bridge/bridge-actions.js'), page = JSON.parse(fs.readFileSync(new URL('../../agent-manifest.json', import.meta.url)));
const actions = new ActionRegistry(), scope = { base: 'https://atlas.example', network: 'scholar_outflow_lab' };
bridge.registerActions({ register: (definition) => actions.register(scope, definition) });

test('the bridge shares the five reads of the manifest, with every site, and nothing that writes', () => {
  const shared = [...actions.entries.values()];
  assert.deepEqual(shared.map((a) => a.name), page.actions.agentTools);
  for (const a of shared) assert.deepEqual([a.effect, a.availability, a.callerOrigins], ['read', 'bridge', ['*']]);
});
test('a figure leaves this site only with what it stands for', async () => {
  const out = await bridge.quoted('compare_destinations', { origin: 'Iran', destinations: ['Canada', 'Germany', 'Poland'] });
  assert.equal(out.finding, 'A larger share stayed in Canada than in Germany; the ranges do not overlap.');
  assert.equal(out.figures[0].quote, '68.9% (Stayed · Iran → Canada · 4 or more years · sample 1,687 · 95% range 66.6%–71.0%)');
  assert.match(out.figures[0].link, /#compare\?dest=ca$/);
  assert.equal(out.not_in_this_data.length, 1);
});
test('how a figure stands to the first one: higher, lower, or not settled', async () => {
  const said = async (destinations, more) => (await bridge.quoted('compare_destinations', { origin: 'Iran', destinations, ...more })).figures.map((f) => f.compared_with_first);
  assert.deepEqual(await said(['Canada', 'Germany']), [undefined, 'lower, the ranges do not overlap']);
  assert.deepEqual(await said(['Canada', 'Australia']), [undefined, 'the ranges overlap, the order is not settled']);
  assert.deepEqual(await said(['Canada', 'Germany'], { outcome: 'ret' }), [undefined, 'the ranges overlap, the order is not settled']);
  assert.deepEqual(await said(['UK', 'Canada'], { origin: 'Nigeria', outcome: 'ret' }), [undefined, 'lower, the ranges do not overlap']);
  // A list that goes by the low end of the ranges can have a higher one further down; the words follow the ranges.
  const { figures } = await bridge.quoted('compare_origins', { destination: 'US' });
  for (const { quote, compared_with_first: words } of figures.slice(1)) {
    const [low, high] = quote.match(/range ([\d.]+)%–([\d.]+)%/).slice(1).map(Number), [from, until] = figures[0].quote.match(/range ([\d.]+)%–([\d.]+)%/).slice(1).map(Number);
    if (high < from) assert.match(words, /^lower/); else if (low > until) assert.match(words, /^higher/); else assert.match(words, /overlap, the order/);
  }
});
test('starting countries leave with the caution, and all answers fit the 64 KB limit', async () => {
  const out = await bridge.quoted('compare_origins', { destination: 'US' });
  assert.match(out.caution, /sample frames differ/);
  assert.ok(JSON.stringify(out).length < 65536);
  assert.ok(JSON.stringify(await bridge.quoted('about_the_data', {})).length < 65536);
});
