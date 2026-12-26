// The assistant's read actions, as pure reads of the published data files.
// A reading names every figure with its origin, place, length of stay, sample size and range, and says what it leaves
// out and why. Minimum samples and lengths of stay come from the data files, wording from atlas-shared.js.
// It knows nothing of the page or of a model: the page, the bridge and the tests hand in how a file is loaded.
import { countryCode, fieldLabel, institutionsNamed } from './places.js';

export const OUTCOMES = ['stay', 'dual', 'ret', 'onward'];
export const STAYS = ['long', 'long6', 'short', 'all'];
const LISTED = 10;        // how many institutions or destinations one reading names; the page's list shows the rest
const FIELDS_LISTED = 5;

// Two orders, both the page's own: a comparison goes by the rate (as its chart does), a list out of many by the cautious
// end of the range (as Path finder does), so that a small sample does not top it. Only "stayed" has a published range.
const byRate = (a, b) => b.value - a.value;
const cautious = (figure) => figure.range ? figure.range[0] : figure.value;
const byCautious = (a, b) => cautious(b) - cautious(a);

const link = (view, params) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return `#${view}${query ? '?' + query : ''}`;
};
const unlessDefault = (stay) => stay === 'long' ? '' : stay;

export function createReadings({ load, origins }) {
  // One rate with everything that has to stand beside it.
  const figure = (data, record, stay, outcome, extra) => ({
    type: 'rate', outcome, value: record[outcome], n: record.n, range: outcome === 'stay' && record.stay_ci || null,
    origin: originIn(data), stay: { key: stay, ...data.meta.strata[stay] }, ...extra,
  });
  const originIn = (data) => ({ cc: data.meta.origin, name: data.meta.origin_name });
  const refuse = (reason, extra = {}) => ({ figures: [], counts: [], refusals: [{ reason, ...extra }], link: null });
  const originOf = async (text) => {
    const cc = countryCode(text);
    return { cc, covered: (await origins()).some((o) => o.cc === cc) };
  };
  const notCovered = async (text, cc) => refuse('origin_not_covered', { asked: cc ? { cc } : { text }, covered: (await origins()).map((o) => ({ cc: o.cc, name: o.name })) });
  const placeOf = (country) => ({ cc: country.cc, name: country.name });

  async function compareDestinations({ origin, destinations = [], stay = 'long', outcome = 'stay' }) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), floor = data.meta.min_n_country, refusals = [], picked = [];
    for (const text of destinations) {
      const cc = countryCode(text), country = data.countries.find((c) => c.cc === cc);
      if (!country) refusals.push({ reason: 'destination_not_in_data', asked: cc ? { cc } : { text }, origin: originIn(data) });
      else if (country.strata[stay].n < floor) refusals.push({ reason: 'sample_too_small', place: placeOf(country), origin: originIn(data), floor, stay: { key: stay, ...data.meta.strata[stay] } });
      else if (!picked.includes(country)) picked.push(country);
    }
    const qualifying = data.countries.filter((c) => c.strata[stay].n >= floor);
    const href = link('country', { origin: from.cc === 'cn' ? '' : from.cc, dest: picked.map((c) => c.cc).join(), stratum: unlessDefault(stay) });
    const figures = (destinations.length ? picked : qualifying)
      .map((c) => figure(data, c.strata[stay], stay, outcome, { place: placeOf(c), link: link('compare', { dest: c.cc, stratum: unlessDefault(stay) }) }))
      .sort(destinations.length ? byRate : byCautious).slice(0, LISTED);
    return { figures, order: destinations.length ? 'rate' : 'cautious', counts: [{ unit: 'destinations', value: qualifying.length }], refusals, link: figures.length ? href : null };
  }

  async function compareOrigins({ destination, origins: asked = [], stay = 'long', outcome = 'stay' }) {
    const list = await origins(), to = countryCode(destination), refusals = [], codes = [];
    for (const text of asked) {
      const from = await originOf(text);
      if (from.covered) codes.push(from.cc); else refusals.push(...(await notCovered(text, from.cc)).refusals);
    }
    const figures = [], tooSmall = [];
    let place = null, floor = 0, bounds = null;
    if (!asked.length || codes.length) for (const cc of asked.length ? new Set(codes) : list.map((o) => o.cc)) {
      const data = await load(cc), country = data.countries.find((c) => c.cc === to), record = country?.strata[stay];
      floor = data.meta.min_n_country; bounds = { key: stay, ...data.meta.strata[stay] };
      if (country) place = placeOf(country);
      if (!record || record.n < floor) tooSmall.push(originIn(data));
      else figures.push(figure(data, record, stay, outcome, { place, link: link('compare', { dest: to, stratum: unlessDefault(stay) }) }));
    }
    if (tooSmall.length && !place) refusals.push({ reason: 'destination_not_in_data', asked: to ? { cc: to } : { text: destination } });
    else if (tooSmall.length) refusals.push({ reason: 'sample_too_small', place, origins: tooSmall, floor, stay: bounds });
    figures.sort(byRate);
    return { figures, order: 'rate', counts: figures.length ? [{ unit: 'origins', value: figures.length }] : [], refusals, link: figures.length ? link('compare', { dest: to, stratum: unlessDefault(stay) }) : null };
  }

  const instPlace = (it) => ({ cc: it.cc, name: it.country, institution: it.name });

  async function lookUpInstitution({ origin, name, stay = 'long' }) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), floor = data.meta.min_n_inst, who = originIn(data);
    const found = institutionsNamed(data.institutions, name);
    if (!found.length) return refuse('institution_not_listed', { asked: { text: name }, origin: who, floor });
    if (found.length > 1) return refuse('institution_unclear', { asked: { text: name }, options: found.slice(0, LISTED).map((it) => it.name) });
    const it = found[0], record = it.strata[stay], href = link('inst', { origin: from.cc === 'cn' ? '' : from.cc, stratum: unlessDefault(stay), q: it.name });
    if (!record || record.n < floor) return { ...refuse('sample_too_small', { place: instPlace(it), origin: who, floor, stay: { key: stay, ...data.meta.strata[stay] } }), link: href };
    const place = instPlace(it);
    const fields = [...(it.fields?.[stay] || [])].sort((a, b) => b.n - a.n).slice(0, FIELDS_LISTED);
    return {
      figures: [...OUTCOMES.map((o) => figure(data, record, stay, o, { place, link: href })),
        ...fields.map((f) => figure(data, f, stay, 'stay', { place, field: f.field, link: href }))],
      counts: [], group: { tier: it.tier, rank: it.rank, institution: it.name, origin: who, of: data.institutions.length },
      refusals: fields.length ? [] : [{ reason: 'no_field_sample', place }], link: href,
    };
  }

  async function rankInstitutions({ origin, country = '', field = '', kind = '', stay = 'long' }) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), floor = data.meta.min_n_inst, who = originIn(data);
    const cc = country && countryCode(country), label = field && fieldLabel(field);
    if (field && !label) return refuse('field_unknown', { asked: { text: field } });
    const here = data.institutions.filter((it) => (!country || it.cc === cc) && (!kind || (it.kind || 'edu') === kind));
    if (country && !here.length) return refuse('no_institution_in_country', { asked: cc ? { cc } : { text: country }, origin: who, floor });
    // With a field, that field's own record in the same length of stay; the files carry a field only above its own minimum.
    const rows = here.map((it) => ({ it, record: label ? (it.fields?.[stay] || []).find((f) => f.field === label) : it.strata[stay] }))
      .filter(({ record }) => record && (label || record.n >= floor));
    if (!rows.length) return refuse('nothing_above_minimum', { origin: who, place: cc ? { cc, name: here[0].country } : null, field: label || null });
    const href = link('match', { origin: from.cc === 'cn' ? '' : from.cc, field: label, dest: cc, kind, stay: unlessDefault(stay) });
    const figures = rows.map(({ it, record }) => figure(data, record, stay, 'stay', { place: instPlace(it), field: label || undefined, link: href })).sort(byCautious);
    return { figures: figures.slice(0, LISTED), order: 'cautious', counts: [{ unit: 'institutions', value: rows.length }], refusals: [], link: href, oneCountry: !!cc };
  }

  async function aboutTheData({ origin = '' } = {}) {
    const list = await origins(), from = origin ? await originOf(origin) : { cc: list[0].cc, covered: true };
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), { meta } = data, who = originIn(data);
    const count = (unit, value, extra) => ({ unit, value, ...extra });
    return {
      figures: [], refusals: [], link: link('doc', { origin: from.cc === 'cn' ? '' : from.cc }),
      counts: [count('origins', list.length), count('authors_sampled', meta.sampled_authors, { origin: who }), count('movers', meta.movers, { origin: who }),
        count('minimum_country', meta.min_n_country), count('minimum_institution', meta.min_n_inst), count('years_followed', meta.followup_years),
        count('last_arrival', meta.arrival_year_cutoff), count('generated', meta.generated_at.slice(0, 10))],
      covered: list.map((o) => ({ cc: o.cc, name: o.name })), stays: STAYS.map((key) => ({ key, ...meta.strata[key] })), caveats: meta.caveats,
    };
  }

  return { compare_destinations: compareDestinations, compare_origins: compareOrigins, look_up_institution: lookUpInstitution, rank_institutions: rankInstitutions, about_the_data: aboutTheData };
}
