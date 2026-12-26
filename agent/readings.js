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
// end of the range (as Path finder does), so that a small sample does not top it.
const byRate = (a, b) => b.value - a.value;
const byCautious = (a, b) => b.range[0] - a.range[0];

// The 95% Wilson interval of a share, as scripts/compute.py works it out (wilson). The files hold it for "stayed"; for the
// other three outcomes it is worked out here, from the share and the sample size they do hold.
export function rangeOf(share, n, z = 1.96) {
  const p = Math.round(share * n) / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [c - m, c + m].map((x) => Math.round(x / d * 1e4) / 1e4 + 0);   // + 0: no -0
}

const link = (view, params) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return `#${view}${query ? '?' + query : ''}`;
};
const unlessDefault = (stay) => stay === 'long' ? '' : stay;

// What the opening map shows, as one word of the address: "dest:ca,de", "from:us:cn,ir", "inst:ca:Engineering:edu",
// "at:<institution>,<institution>". The starting country and the length of stay are parameters of their own there.
const listed = (items) => items.map(encodeURIComponent).join(',');
const unlisted = (text) => (text || '').split(',').filter(Boolean).map(decodeURIComponent);
export const showOf = ({ kind, of = [], to, cc, field, only, outcome = 'stay' }) => [kind,
  ...({ dest: [listed(of)], from: [to, listed(of)], inst: [cc, encodeURIComponent(field || ''), only], at: [listed(of)] })[kind], outcome === 'stay' ? '' : outcome].map((x) => x || '').join(':').replace(/:+$/, '');

// The routes of a reading that have a count and, with too few people in the sample, no rate.
export const thinOf = ({ refusals, figures, view }) => view && (view.of?.length || !figures.length) ? refusals.filter((r) => r.reason === 'sample_too_small')
  .flatMap((r) => r.origins.filter((o) => o.n !== undefined).map(({ n, ...origin }) => ({ origin, place: r.place, stay: r.stay, n, floor: r.floor }))) : [];

export function createReadings({ load, origins }) {
  // One rate with everything that has to stand beside it.
  const figure = (data, record, stay, outcome, extra) => {
    const ranges = Object.fromEntries(OUTCOMES.map((o) => [o, o === 'stay' ? record.stay_ci : rangeOf(record[o], record.n)]));
    return {
      type: 'rate', outcome, value: record[outcome], n: record.n, shares: Object.fromEntries(OUTCOMES.map((o) => [o, record[o]])), range: ranges[outcome], ranges,
      origin: originIn(data), stay: { key: stay, ...data.meta.strata[stay] }, ...extra,
    };
  };
  const originIn = (data) => ({ cc: data.meta.origin, name: data.meta.origin_name });
  // A figure about the data goes with whose it is: the starting country and the length of stay it was counted for. Its
  // sentence (say.js) needs no headline to be true.
  const passage = (data, stay, unit, value, extra) => ({ unit, value, origin: originIn(data), stay: { key: stay, ...data.meta.strata[stay] }, ...extra });
  // An institution is in a file only with the minimum sample in the default length of stay.
  const listing = (data) => ({ origin: originIn(data), floor: data.meta.min_n_inst, stay: { key: data.meta.default_stratum, ...data.meta.strata[data.meta.default_stratum] } });
  const refuse = (reason, extra = {}) => ({ figures: [], refusals: [{ reason, ...extra }], link: null });
  const originOf = async (text) => {
    const cc = countryCode(text);
    return { cc, covered: (await origins()).some((o) => o.cc === cc) };
  };
  // want: the comparison that was asked for, so that it can be offered for the countries that are covered.
  const notCovered = async (text, cc, want) => refuse('origin_not_covered', { asked: cc ? { cc } : { text }, covered: (await origins()).map((o) => ({ cc: o.cc, name: o.name })), want });
  const placeOf = (country) => ({ cc: country.cc, name: country.name });

  async function compareDestinations({ origin, destinations = [], stay = 'long', outcome = 'stay' }, limit = LISTED) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc, { of: destinations.map(countryCode).filter(Boolean), stay });
    const data = await load(from.cc), floor = data.meta.min_n_country, refusals = [], picked = [], named = [];
    for (const text of destinations) {
      const cc = countryCode(text), country = data.countries.find((c) => c.cc === cc);
      if (!country) refusals.push({ reason: 'destination_not_in_data', asked: cc ? { cc } : { text }, origin: originIn(data) });
      else if (named.push(cc) && country.strata[stay].n < floor) refusals.push({ reason: 'sample_too_small', place: placeOf(country), origins: [{ ...originIn(data), n: country.strata[stay].n }], floor, stay: { key: stay, ...data.meta.strata[stay] } });
      else if (!picked.includes(country)) picked.push(country);
    }
    const qualifying = data.countries.filter((c) => c.strata[stay].n >= floor);
    const href = link('country', { origin: from.cc === 'cn' ? '' : from.cc, dest: picked.map((c) => c.cc).join(), stratum: unlessDefault(stay) });
    const figures = (destinations.length ? picked : qualifying)
      .map((c) => figure(data, c.strata[stay], stay, outcome, { place: placeOf(c), link: link('compare', { dest: c.cc, stratum: unlessDefault(stay) }) }))
      .sort(destinations.length ? byRate : byCautious).slice(0, limit);
    return { figures, order: destinations.length ? 'rate' : 'cautious', total: qualifying.length, passages: [passage(data, stay, 'destinations', qualifying.length)], refusals, link: figures.length || named.length ? href : null, view: { kind: 'dest', of: [...new Set(named)], outcome } };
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
      if (!record || record.n < floor) tooSmall.push({ ...originIn(data), n: record?.n });
      else figures.push(figure(data, record, stay, outcome, { place, link: link('compare', { dest: to, stratum: unlessDefault(stay) }) }));
    }
    if (tooSmall.length && !place) refusals.push({ reason: 'destination_not_in_data', asked: to ? { cc: to } : { text: destination } });
    else if (tooSmall.length) refusals.push({ reason: 'sample_too_small', place, origins: tooSmall, floor, stay: bounds });
    figures.sort(byRate);
    return { figures, order: 'rate', refusals, link: place ? link('compare', { dest: to, stratum: unlessDefault(stay) }) : null, view: { kind: 'from', to, of: asked.length ? [...new Set(codes)] : [], outcome } };
  }

  const instPlace = (it) => ({ cc: it.cc, name: it.country, institution: it.name });

  async function lookUpInstitution({ origin, name, stay = 'long' }) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), floor = data.meta.min_n_inst, who = originIn(data);
    const found = institutionsNamed(data.institutions, name);
    if (!found.length) return refuse('institution_not_listed', { asked: { text: name }, ...listing(data) });
    if (found.length > 1) return refuse('institution_unclear', { asked: { text: name }, options: found.slice(0, LISTED).map((it) => it.name) });
    const it = found[0], record = it.strata[stay], href = link('inst', { origin: from.cc === 'cn' ? '' : from.cc, stratum: unlessDefault(stay), q: it.name });
    if (!record || record.n < floor) return { ...refuse('sample_too_small', { place: instPlace(it), origins: [{ ...who, n: record?.n }], floor, stay: { key: stay, ...data.meta.strata[stay] } }), link: href, view: { kind: 'at', of: [it.name] } };
    const place = instPlace(it);
    const fields = [...(it.fields?.[stay] || [])].sort((a, b) => b.n - a.n).slice(0, FIELDS_LISTED);
    return {
      figures: [...OUTCOMES.map((o) => figure(data, record, stay, o, { place, link: href })),
        ...fields.map((f) => figure(data, f, stay, 'stay', { place, field: f.field, link: href }))],
      passages: [['tier', it.tier], ['rank', it.rank]].map(([unit, value]) => passage(data, data.meta.default_stratum, unit, value, { institution: it.name })),
      refusals: fields.length ? [] : [{ reason: 'no_field_sample', place, origin: who, stay: { key: stay, ...data.meta.strata[stay] } }], link: href, view: { kind: 'at', of: [it.name] },
    };
  }

  async function rankInstitutions({ origin, country = '', field = '', kind = '', stay = 'long' }, limit = LISTED) {
    const from = await originOf(origin);
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), floor = data.meta.min_n_inst, who = originIn(data);
    const cc = country && countryCode(country), label = field && fieldLabel(field);
    if (field && !label) return refuse('field_unknown', { asked: { text: field }, origin: who });
    const here = data.institutions.filter((it) => (!country || it.cc === cc) && (!kind || (it.kind || 'edu') === kind));
    if (country && !here.length) return refuse('no_institution_in_country', { asked: cc ? { cc } : { text: country }, kind, ...listing(data) });
    // With a field, that field's own record in the same length of stay; the files carry a field only above its own minimum.
    const rows = here.map((it) => ({ it, record: label ? (it.fields?.[stay] || []).find((f) => f.field === label) : it.strata[stay] }))
      .filter(({ record }) => record && (label || record.n >= floor));
    if (!rows.length) return refuse('nothing_above_minimum', { origin: who, place: cc ? { cc, name: here[0].country } : null, field: label || null, kind, stay: { key: stay, ...data.meta.strata[stay] } });
    const href = link('match', { origin: from.cc === 'cn' ? '' : from.cc, field: label, dest: cc, kind, stay: unlessDefault(stay) });
    const figures = rows.map(({ it, record }) => figure(data, record, stay, 'stay', { place: instPlace(it), field: label || undefined, link: href })).sort(byCautious);
    const people = new Map();
    for (const { it } of rows) for (const f of it.fields?.[stay] || []) people.set(f.field, (people.get(f.field) || 0) + f.n);
    const fields = [...people].sort(([, a], [, b]) => b - a).slice(0, 2).map(([name]) => name);   // the largest ones, for the next steps
    return { figures: figures.slice(0, limit), order: 'cautious', total: rows.length, fields, passages: [passage(data, stay, 'institutions', rows.length, { ...(cc ? { place: { cc, name: here[0].country } } : {}), ...(label ? { field: label } : {}), kind })], refusals: [], link: href, oneCountry: !!cc, view: { kind: 'inst', cc: cc || '', field: label || '', only: kind } };
  }

  async function aboutTheData({ origin = '' } = {}) {
    const list = await origins(), from = origin ? await originOf(origin) : { cc: list[0].cc, covered: true };
    if (!from.covered) return notCovered(origin, from.cc);
    const data = await load(from.cc), { meta } = data, who = originIn(data);
    return {
      figures: [], refusals: [], link: link('doc', { origin: from.cc === 'cn' ? '' : from.cc }),
      passages: [
        { unit: 'origins', value: list.length, list: list.map((o) => ({ cc: o.cc, name: o.name })) }, { unit: 'outcomes' }, { unit: 'stays', list: STAYS.map((key) => ({ key, ...meta.strata[key] })) },
        { unit: 'authors_sampled', value: meta.sampled_authors, origin: who }, { unit: 'movers', value: meta.movers, origin: who }, { unit: 'minimum_country', value: meta.min_n_country }, { unit: 'minimum_institution', value: meta.min_n_inst },
        { unit: 'years_followed', value: meta.followup_years }, { unit: 'last_arrival', value: meta.arrival_year_cutoff }, { unit: 'generated', value: meta.generated_at.slice(0, 10), origin: who }, ...meta.caveats.map((text) => ({ unit: 'caveat', text })),
      ],
    };
  }

  // Several reads that are one comparison (one country or one institution after the other) become one, with the same view
  // as if they had been asked for together.
  function together(turns) {
    const out = [];
    for (const turn of turns) {
      const { view, figures } = turn.reading, f = figures[0], same = view?.of?.length && f && out.find((o) => {
        const g = o.reading.figures[0];
        return o.reading.view?.kind === view.kind && o.reading.view.of?.length && o.reading.view.to === view.to && o.reading.view.outcome === view.outcome && g && g.stay.key === f.stay.key && (view.kind === 'from' || g.origin.cc === f.origin.cc);
      });
      if (!same) { out.push(turn); continue; }
      const pairs = [same, turn].flatMap((x) => (view.kind === 'at' ? [0] : [...x.reading.figures.keys()]).map((i) => [x.reading.figures[i], x.ids[i]]));
      const unique = pairs.filter(([, id], i) => pairs.findIndex(([, other]) => other === id) === i).sort(([a], [b]) => byRate(a, b));
      if (unique.length === 1) continue;
      out[out.indexOf(same)] = { action: view.kind === 'at' ? 'compare_institutions' : turn.action, ids: unique.map(([, id]) => id), stepIds: [...new Set([...same.stepIds, ...turn.stepIds])],
        reading: { ...same.reading, figures: unique.map(([x]) => x), order: 'rate', refusals: [...same.reading.refusals, ...turn.reading.refusals], view: { ...view, of: [...new Set([...same.reading.view.of, ...view.of])] } } };
    }
    return out;
  }

  // The reading an address stands for (see showOf), or null. limit: how long a list out of many may be.
  async function shown(show, { origin, stay }, limit = LISTED) {
    const [kind, a, b, c] = String(show).split(':'), outcome = (x) => OUTCOMES.includes(x) ? x : 'stay';
    const read = async (action, reading) => { const r = await reading; return { action, reading: r, ids: r.figures.map(() => null), stepIds: [] }; };
    try {
      if (kind === 'dest') return await read('compare_destinations', compareDestinations({ origin, stay, destinations: unlisted(a), outcome: outcome(b) }, limit));
      if (kind === 'from') return await read('compare_origins', compareOrigins({ destination: a, stay, origins: unlisted(b), outcome: outcome(c) }));
      if (kind === 'inst') return await read('rank_institutions', rankInstitutions({ origin, stay, country: a, field: decodeURIComponent(b || ''), kind: c }, limit));
      if (kind !== 'at') return null;
      const all = await Promise.all(unlisted(a).slice(0, LISTED).map((name) => read('look_up_institution', lookUpInstitution({ origin, stay, name }))));
      all.forEach((turn, i) => { turn.ids = turn.ids.map((_, j) => `${i}-${j}`); });
      return together(all)[0] || null;
    } catch { return null; }   // an address somebody changed by hand
  }

  const lengths = async (cc) => (await load(cc)).meta.strata;

  return { together, shown, lengths, compare_destinations: compareDestinations, compare_origins: compareOrigins, look_up_institution: lookUpInstitution, rank_institutions: rankInstitutions, about_the_data: aboutTheData };
}
