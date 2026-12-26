// The ledger of one conversation. A read action hands every figure to the ledger and the model gets only its id: what
// the figure is about and where it stands in the order, never its value. The page writes the value, the sample size,
// the range and the link when the answer names the id.
import '../atlas-shared.js';
const { countryIn, fieldIn, percent, stayIn, wording } = globalThis.AtlasShared;

const number = (n) => n.toLocaleString('en-US');
const nameOf = (lang, place) => countryIn(lang, place.cc, place.name);
export const placeName = (lang, place) => place.institution || nameOf(lang, place);

// What a count is, in words: for the model without its value, for the reader beside it.
const COUNTS = {
  en: {
    origins: () => 'starting countries', destinations: () => 'destinations with enough people in the sample', institutions: () => 'institutions with enough people in the sample',
    authors_sampled: (o) => `authors sampled for ${o}`, movers: (o) => `authors from ${o} who later worked abroad`,
    minimum_country: () => 'people at least, or the atlas shows no figure for a country', minimum_institution: () => 'people at least, or the atlas shows no figure for an institution',
    years_followed: () => 'years of records after each arrival', last_arrival: () => 'last year of arrival counted', generated: () => 'day the data files were made',
    tier: (o, i) => `ranking group of ${i} for researchers from ${o} (R1 highest, R4 lowest)`, rank: (o, i) => `place of ${i} among the institutions listed for ${o}`,
  },
  zh: {
    origins: () => '个起点', destinations: () => '个样本足够的目的地', institutions: () => '所样本足够的机构',
    authors_sampled: (o) => `位${o}起点的抽样作者`, movers: (o) => `位${o}起点、后来在境外任职的作者`,
    minimum_country: () => '人：样本不到这个数，国家不出数字', minimum_institution: () => '人：样本不到这个数，机构不出数字',
    years_followed: () => '年：到达之后的观察期', last_arrival: () => '年：计入的最晚到达年份', generated: () => '（数据文件生成日期）',
    tier: (o, i) => `（${i} 对${o}起点研究者的分组，R1 最高，R4 最低）`, rank: (o, i) => `（${i} 在${o}起点所列机构中的位次）`,
  },
};

// Whether two rates can be told apart: only when their published ranges do not touch.
export function comparison(a, b) {
  if (!a.range || !b.range) return 'no_range';
  return a.range[0] > b.range[1] ? 'higher' : a.range[1] < b.range[0] ? 'lower' : 'overlap';
}
const COMPARED = {
  higher: 'higher, the ranges do not overlap', lower: 'lower, the ranges do not overlap',
  overlap: 'the ranges overlap, so the data does not show which is higher', no_range: 'no range is published for this outcome, so say nothing about how clear the difference is',
};

export class Ledger {
  constructor() { this.entries = new Map(); this.ids = new Map(); this.turn = []; }

  beginTurn() { this.turn = []; }

  // The same figure keeps its id through the conversation.
  add(prefix, entry) {
    const key = JSON.stringify(entry);
    if (!this.ids.has(key)) { const id = `${prefix}${this.entries.size + 1}`; this.ids.set(key, id); this.entries.set(id, entry); }
    return this.ids.get(key);
  }

  // Takes a reading in and returns what the model may see of it.
  take(action, reading) {
    const ids = reading.figures.map((f) => this.add('f', f));
    const counts = [...reading.counts, ...(reading.group ? [{ unit: 'tier', value: reading.group.tier, ...reading.group }, { unit: 'rank', value: reading.group.rank, ...reading.group }] : [])];
    const countIds = counts.map((c) => this.add('n', { type: 'count', link: reading.link, ...c }));
    this.turn.push({ action, reading, ids, countIds });
    const first = {};
    const view = {
      figures: reading.figures.map((f, i) => {
        const group = action === 'look_up_institution' ? `${f.outcome}${f.field ? ' by field' : ''}` : f.outcome;
        const row = { id: ids[i], figure: wording.en.legend[f.outcome], researchers_from: countryIn('en', f.origin.cc, f.origin.name), in: placeName('en', f.place), length_of_stay: stayIn('en', f.stay) };
        if (f.place.institution) row.country = nameOf('en', f.place);
        if (f.field) row.field = f.field;
        if (first[group]) row.compared_with = { [this.ids.get(JSON.stringify(first[group]))]: COMPARED[comparison(f, first[group])] }; else first[group] = f;
        return row;
      }),
      counts: counts.map((c, i) => ({ id: countIds[i], count: countLabel('en', c) })),
      not_in_this_data: reading.refusals.map((r) => ({ reason: r.reason.replace(/_/g, ' '), about: about(r) })),
    };
    if (reading.figures.length > 1 && action !== 'look_up_institution') view.order = 'highest first, by the cautious end of each range';
    if (new Set(reading.figures.map((f) => f.origin.cc)).size > 1) view.caution = wording.en.caution;
    if (reading.caveats) {
      view.definitions = [...Object.values(wording.en.legend), ...reading.caveats.map((c) => globalThis.AtlasShared.caveatIn('en', c))];
      view.starting_countries = reading.covered.map((o) => countryIn('en', o.cc, o.name));
      view.lengths_of_stay = reading.stays.map((s) => stayIn('en', s));
    }
    return view;
  }
}

// Whom or what a refusal is about. The reason in words, with its minimum sample, goes to the reader (say.js).
function about(refusal) {
  const { asked, origin, origins = origin ? [origin] : [], place, options = [] } = refusal;
  return [asked && (asked.text || countryIn('en', asked.cc, asked.cc.toUpperCase())), ...origins.map((o) => nameOf('en', o)), place && placeName('en', place), ...options].filter(Boolean);
}

function countLabel(lang, c) {
  const origin = c.origin && countryIn(lang, c.origin.cc, c.origin.name);
  return COUNTS[lang][c.unit](origin, c.institution);
}

// The reader's form of an entry: its value and, always beside it, what the value stands for.
export function describe(lang, entry) {
  if (entry.type === 'count') return { value: typeof entry.value === 'number' && entry.unit !== 'last_arrival' ? number(entry.value) : String(entry.value), label: countLabel(lang, entry), link: entry.link };
  const zh = lang === 'zh', bits = [
    wording[lang].out[entry.outcome],
    `${countryIn(lang, entry.origin.cc, entry.origin.name)} → ${placeName(lang, entry.place)}`,
    ...(entry.field ? [fieldIn(lang, entry.field)] : []),
    stayIn(lang, entry.stay),
    zh ? `样本 ${number(entry.n)} 人` : `sample ${number(entry.n)}`,
    entry.range ? `${zh ? '95% 区间' : '95% range'} ${percent(entry.range[0])}–${percent(entry.range[1])}` : zh ? '没有公布区间' : 'no range published',
  ];
  return { value: percent(entry.value), label: bits.join(' · '), link: entry.link };
}

// The order of the rates an answer names, written by code, because the model's prose about it cannot be checked.
export function orderLine(lang, entries) {
  const rates = entries.filter((e) => e.type === 'rate');
  const same = (key) => new Set(rates.map(key)).size === 1;
  if (rates.length < 2 || !same((e) => e.outcome) || !same((e) => e.stay.key) || !same((e) => !e.field)) return null;
  const sorted = [...rates].sort((a, b) => b.value - a.value), zh = lang === 'zh';
  const vary = { origin: !same((e) => e.origin.cc), place: !same((e) => placeName('en', e.place)), field: !same((e) => e.field) };
  const name = (e) => [vary.origin && countryIn(lang, e.origin.cc, e.origin.name), vary.place && placeName(lang, e.place), vary.field && fieldIn(lang, e.field)].filter(Boolean).join(' → ');
  const line = sorted.map((e, i) => i === 0 ? name(e) : (comparison(sorted[i - 1], e) === 'higher' ? ' > ' : ' ≈ ') + name(e)).join('');
  const legend = sorted[0].range
    ? (zh ? '（> 表示两个区间不重叠；≈ 表示区间重叠，数据分不出高低）' : ' (> the ranges do not overlap; ≈ they overlap, so the data does not show which is higher)')
    : (zh ? '（≈：没有公布区间，无法判断差别是否明显）' : ' (≈ no range is published, so the data does not show how clear the difference is)');
  return (zh ? '从高到低：' : 'From high to low: ') + line + legend;
}
