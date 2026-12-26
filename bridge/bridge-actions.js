// The five reads, shared with every other agent site through the action bridge. Their agents call them from their own
// page; each call runs here, in a hidden frame on this site's origin, on the published data files.
//
// Another site does not have our page, so no code there writes a value for an id. It gets every
// figure as a finished quote instead: value, starting country, place, length of stay, sample size and range in one
// piece, with the link to its chart, and the finding as this site words it.
import { ACTIONS } from '../agent/actions.js';
import { finding } from '../agent/finding.js';
import { comparison } from '../agent/ledger.js';
import { createReadings } from '../agent/readings.js';
import { passageIn, quoteOf, refusalInFull } from '../agent/say.js';
import '../atlas-shared.js';

const { wording } = globalThis.AtlasShared;
const SITE = new URL('../', import.meta.url).href;
const kept = new Map();
const json = (name) => {
  if (!kept.has(name)) kept.set(name, fetch(new URL(`data/${name}.json`, SITE)).then((r) => { if (!r.ok) throw new Error(`${name}.json is not available: HTTP ${r.status}.`); return r.json(); }));
  return kept.get(name);
};
const readings = createReadings({ load: (cc) => json(`data-${cc}`), origins: async () => (await json('origins')).origins });

// How a figure stands to the first one of its reading: only ranges that do not touch settle an order.
const STANDS = { higher: 'higher, the ranges do not overlap', lower: 'lower, the ranges do not overlap', overlap: 'the ranges overlap, the order is not settled', no_range: 'no range is published, the order is not settled' };

export async function quoted(action, args) {
  const reading = await readings[action](args), { figures } = reading, said = finding('en', { action, reading });
  return {
    source: `Scholar Outflow Lab, ${SITE}`, researchers: said.who || undefined, finding: said.line || undefined,
    figures: figures.map((f, i) => ({ quote: quoteOf('en', f), link: SITE + f.link, ...(i && action !== 'look_up_institution' ? { compared_with_first: STANDS[comparison(f, figures[0])] } : {}) })),
    about_the_data: (reading.passages || []).map((p) => passageIn('en', p)), link: SITE + (reading.link || ''),
    not_in_this_data: reading.refusals.map((r) => refusalInFull('en', r)),
    caution: new Set(figures.map((f) => f.origin.cc)).size > 1 ? wording.en.caution : undefined,
    limits: action === 'about_the_data' ? undefined : wording.en.notHere,
    how_to_use: 'Copy a quote word for word, with its link and the name of this site. Do not round it, shorten it or add a figure of your own.',
  };
}

export function registerActions(actions) {
  for (const action of ACTIONS) actions.register({ ...action, availability: 'bridge', callerOrigins: ['*'], execute: (args) => quoted(action.name, args) });
}
