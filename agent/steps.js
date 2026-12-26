// The next steps a read hands out: other views of the atlas that make sense after it. Each is an address (readings.js,
// showOf), so a press needs no model, and each was read once before it is offered, so it has an answer.
import { showOf, thinOf } from './readings.js';

const country = ({ cc, name }) => ({ cc, name });
const step = (view, words = {}) => ({ view: { ...view, show: showOf(view) }, words });

// The three questions the page offers by itself.
export const EXAMPLES = [
  step({ kind: 'dest', of: ['ca', 'de'], origin: 'ir', stay: 'long' }, { text: { en: 'From Iran: Canada or Germany?', zh: '从伊朗出发：加拿大还是德国？' } }),
  step({ kind: 'inst', cc: 'ca', only: 'edu', origin: 'ir', stay: 'long' }, { text: { en: 'Iran: which Canadian universities?', zh: '伊朗学者：加拿大哪些大学？' } }),
  step({ kind: 'dest', of: ['pt'], origin: 'ir', stay: 'short' }, { text: { en: 'Iran to Portugal, 2–3 years?', zh: '伊朗到葡萄牙，待 2–3 年？' } }),
];

// One step per starting country, into the comparison that was asked for, else to all destinations.
export const startsOf = (covered, { of = [], stay = 'long' } = {}) => covered.map(({ cc, name }) => ({
  ...step({ kind: 'dest', of, origin: cc, stay }, { country: { cc, name } }), or: step({ kind: 'dest', of: [], origin: cc, stay: 'long' }).view,
}));

export async function stepsFor({ readings, origins }, { reading }) {
  const { figures, refusals, view } = reading, lead = figures[0] || thinOf(reading)[0], refused = refusals[0], from = lead?.origin || refused?.origin || refused?.origins?.[0];
  if (!from) return [];
  const list = [], meta = (await readings.lengths(from.cc)), stay = lead?.stay.key || 'long', at = { origin: from.cc, stay }, place = lead && country(lead.place), outcome = view?.outcome;
  const places = [...new Map(figures.filter((f) => !f.field).map((f) => [f.place.cc, country(f.place)])).values()];
  const universities = (p, field = '') => list.push(step({ kind: 'inst', cc: p.cc, only: 'edu', field, ...at }, { places: [p], field }));
  const all = () => list.push(step({ kind: 'dest', of: [], ...at, stay: 'long' }, { origin: from }));
  // The same view for another length of stay.
  const others = (words) => { for (const key of stay === 'long' ? ['short', 'long6'] : ['long']) list.push(step({ ...view, ...at, stay: key }, { ...words, stay: { key, ...meta[key] } })); };

  if (view?.kind === 'dest' && lead) {
    places.slice(0, view.of.length ? 2 : 1).forEach((p) => universities(p));
    others(view.of.length > 2 ? { several: view.of.length } : view.of.length ? { places: places.length ? places : [place] } : { origin: from });
    if ((await origins()).some((o) => o.cc === place.cc)) list.push(step({ kind: 'dest', of: [from.cc], origin: place.cc, stay, outcome }, { origin: place, places: [from] }));
    if (figures.length) list.push(step({ kind: 'from', to: place.cc, of: [], ...at }, { places: [place] }));
    if (view.of.length) all();
  } else if (view?.kind === 'from' && lead) {
    others({ places: [place] });
    if (view.of.length) list.push(step({ ...view, of: [], ...at }, { places: [place] }));
    all();
  } else if (view?.kind === 'at') {
    const field = figures.find((f) => f.field)?.field;
    if (field) universities(place, field);
    if (place) universities(place);
    others({ institutions: view.of });
  } else if (view?.kind === 'inst') {
    if (view.field) universities(place); else if (view.cc) for (const field of reading.fields) universities(place, field);
    if (!view.cc) universities(place, view.field);
    if (view.cc) others({ places: [place], field: view.field });
    list.push(step({ kind: 'at', of: [lead.place.institution], ...at }, { institutions: [lead.place.institution] }));
  } else {
    const cc = refused.place?.cc || refused.asked?.cc;
    if (refused.field && cc) universities(country(refused.place));
    if (cc && figures.length === 0) list.push(step({ kind: 'dest', of: [cc], ...at }, { places: [refused.place ? country(refused.place) : { cc, name: cc.toUpperCase() }] }));
    list.push(step({ kind: 'inst', only: 'edu', ...at }, { origin: from }));
    all();
  }
  const answered = await Promise.all(list.map(async (s) => s.view.kind === 'from' || !!(await readings.shown(s.view.show, s.view))?.reading.figures.length));
  return list.filter((_, i) => answered[i]);
}
