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
test('starting countries leave with the caution, and all answers fit the 64 KB limit', async () => {
  const out = await bridge.quoted('compare_origins', { destination: 'US' });
  assert.match(out.caution, /sample frames differ/);
  assert.ok(JSON.stringify(out).length < 65536);
  assert.ok(JSON.stringify(await bridge.quoted('about_the_data', {})).length < 65536);
});
