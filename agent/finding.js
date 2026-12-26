// The finding of a reading, in words, worked out from the published ranges. This is the sentence the reader gets first.
// It says that one share is larger only when the two ranges do not overlap. "Stayed" is about the country, also after a
// university: the last affiliation is in that country, not at that university.
import '../atlas-shared.js';
import { comparison } from './ledger.js';
import { SAY, placeName, withThe } from './say.js';
const { countryIn, fieldIn, stayIn, wording } = globalThis.AtlasShared;

const originOf = (lang, f) => countryIn(lang, f.origin.cc, f.origin.name);
const upper = (text) => text[0].toUpperCase() + text.slice(1);
// What the people did, after "a larger share …" and after 「…的比例」, and how a place follows it.
const DID = {
  en: { stay: ['stayed', 'in'], dual: ['held posts in both countries', 'after'], ret: ['returned', 'from'], onward: ['moved on', 'from'] },
  zh: { stay: ['留下'], dual: ['在两国任职'], ret: ['回流'], onward: ['去第三国'] },
};
const FIRST = {
  en: { stay: 'Highest share', dual: 'Highest share with posts in both countries', ret: 'Highest share that returned', onward: 'Highest share that moved on' },
  zh: { stay: '比例最高的', dual: '两国任职比例最高的', ret: '回流比例最高的', onward: '去第三国比例最高的' },
};

// The sentence about two or more rates of one outcome and one length of stay. It speaks of shares, never of how many
// people, and ranges that overlap mean that the order is not settled, not that the rates are equal.
export function compare(lang, figures) {
  const zh = lang === 'zh', { outcome } = figures[0], [did, at] = DID[lang][outcome], first = FIRST[lang][outcome], rows = [...figures].sort((a, b) => b.value - a.value), [top, next] = rows;
  const byOrigin = new Set(rows.map((f) => f.origin.cc)).size > 1, inst = !!top.place.institution;
  const name = (f) => byOrigin ? originOf(lang, f) : placeName(lang, f.place), spaced = (f) => zh && /^[\p{Script=Latin}]/u.test(name(f)) ? ` ${name(f)} ` : withThe(lang, name(f));
  const close = rows.slice(1).filter((f) => comparison(top, f) !== 'higher');
  if (rows.length === 2) {
    if (close.length) return zh ? `${spaced(top)}和${spaced(next)}的估计范围有重叠，谁高谁低还不能确定。`.trim() : `${upper(spaced(top))} and ${spaced(next)}: the ranges overlap, so the order between them is not settled.`;
    if (byOrigin) return zh ? `从${name(top)}出发的研究者，${did}的比例高于从${name(next)}出发的，两个估计范围不重叠。` : `A larger share of the researchers from ${spaced(top)} ${did} than of those from ${spaced(next)}; the ranges do not overlap.`;
    if (zh) return inst || outcome !== 'stay' ? `在${spaced(top)}工作过的人，${outcome === 'stay' ? '留在当地国家' : did}的比例高于在${spaced(next)}工作过的，两个估计范围不重叠。` : `留在${spaced(top)}的比例高于${spaced(next)}，两个估计范围不重叠。`;
    return inst ? `After ${spaced(top)} a larger share ${outcome === 'stay' ? 'stayed in the country' : did} than after ${spaced(next)}; the ranges do not overlap.` : `A larger share ${did} ${at} ${spaced(top)} than ${at} ${spaced(next)}; the ranges do not overlap.`;
  }
  const others = close.map(spaced), kind = byOrigin ? '出发国' : inst ? '机构' : '国家';
  if (!close.length) return zh ? `${first}是${spaced(top)}，其他${kind}的估计范围都够不到它。` : `${first}: ${spaced(top)}; no other range reaches it.`;
  if (close.length === 1) return zh ? `${first}是${spaced(top)}。${others[0].trimStart()}的估计范围与它重叠，这两个谁高谁低还不能确定。` : `${first}: ${spaced(top)}. ${upper(others[0])}'s range overlaps with it, so the order between the two is not settled.`;
  const many = close.length > 3;
  return zh ? `${first}是${spaced(top)}。${many ? `另有 ${close.length} 个${kind}` : others.join('、').trimStart()}的估计范围与它重叠，它们之间谁高谁低还不能确定。`
    : `${first}: ${spaced(top)}. The ranges of ${many ? `${close.length} others` : others.slice(0, -1).join(', ') + ' and ' + others.at(-1)} overlap with it, so the order among them is not settled.`;
}

// A list picked out of many goes by the low end of each range (readings.js), so its sentence says so: a small sample
// outside the list can have a higher rate.
function firstOfMany(lang, { action, reading }) {
  const f = reading.figures[0], n = reading.total, inst = action === 'rank_institutions', zh = lang === 'zh';
  const name = placeName(lang, f.place), where = reading.oneCountry ? countryIn(lang, f.place.cc, f.place.name) : '';
  if (zh) return `${where ? where + ' ' : ''}${n} ${inst ? '所机构' : '个目的地'}中，${name}${/\p{Script=Latin}$/u.test(name) ? ' ' : ''}排第一（按估计范围的下限排序）。`;
  return `${upper(withThe(lang, name))} ranks first of ${n} ${inst ? 'institutions' : 'destinations'}${where ? ` in ${withThe(lang, where)}` : ''}, by the low end of its range.`;
}

// Who was counted: starting country, place, length of stay. Every finding opens with it, so no rate stands without.
function who(lang, { action, reading }) {
  const f = reading.figures[0], stay = stayIn(lang, f.stay), zh = lang === 'zh', origin = originOf(lang, f), field = f.field ? fieldIn(lang, f.field) : '';
  if (action === 'compare_origins') return zh ? `在${placeName(lang, f.place)}工作 ${stay}的研究者，按出发国比较。` : `Researchers who worked in ${withThe(lang, placeName(lang, f.place))} for ${stay}, by starting country.`;
  if (action === 'look_up_institution') return zh ? `从${origin}出发、在 ${f.place.institution} 工作 ${stay}的研究者。` : `Researchers from ${origin} who worked at ${f.place.institution} for ${stay}.`;
  if (action === 'compare_institutions') return zh ? `从${origin}出发、在这些机构工作 ${stay}的研究者。` : `Researchers from ${origin} who worked at these institutions for ${stay}.`;
  const where = !reading.oneCountry ? '' : countryIn(lang, f.place.cc, f.place.name);
  return zh ? `从${origin}出发、在${where || '境外'}工作 ${stay}的${field ? field + '学科' : ''}研究者。` : `Researchers from ${origin} who worked ${where ? `in ${withThe(lang, where)}` : 'abroad'} for ${stay}${field ? `, in ${field}` : ''}.`;
}

// A finding: who was counted, and the comparison, when there is one.
export function finding(lang, turn) {
  const { action, reading } = turn;
  if (!reading.figures.length) return { who: '', line: '' };
  return { who: who(lang, turn), line: action === 'look_up_institution' || reading.figures.length < 2 ? '' : reading.order === 'cautious' ? firstOfMany(lang, turn) : compare(lang, reading.figures) };
}

// The headline of the answer's view. Rates of another outcome than "stayed" are named in it.
export function title(lang, turn) {
  const { view, figures } = turn.reading;
  return headline(lang, turn) + (figures.length && view?.outcome && view.outcome !== 'stay' ? ` · ${wording[lang].out[view.outcome]}` : '');
}
function headline(lang, turn) {
  const { action, reading } = turn, f = reading.figures[0], zh = lang === 'zh';
  if (!f) return SAY[lang][reading.passages ? 'about' : 'notInData'];
  const names = [...new Set(reading.figures.map((x) => placeName(lang, x.place)))], few = names.length === 2 ? names.join(zh ? '还是' : ' or ').replace(/(?<=\p{Script=Latin})还是(?=\p{Script=Latin})/u, ' 还是 ') : names.length <= 3 ? names.join(zh ? '、' : ', ') : '';
  const several = reading.view?.of?.length ? (zh ? `${names.length} 个目的地` : `${names.length} destinations`) : '';
  if (action === 'compare_origins') return zh ? `在${placeName(lang, f.place)}：按出发国比较` : `${placeName(lang, f.place)}, by starting country`;
  if (action === 'compare_institutions') return zh ? `从${originOf(lang, f)}出发：${few || '几所机构'}` : `From ${originOf(lang, f)}: ${few || 'institutions'}`;
  if (action === 'look_up_institution') return zh ? `从${originOf(lang, f)}出发：${f.place.institution}` : `From ${originOf(lang, f)}: ${f.place.institution}`;
  if (action === 'rank_institutions') return zh ? `从${originOf(lang, f)}出发：${reading.oneCountry ? countryIn(lang, f.place.cc, f.place.name) + '的' : ''}机构` : `From ${originOf(lang, f)}: institutions${reading.oneCountry ? ` in ${withThe(lang, countryIn(lang, f.place.cc, f.place.name))}` : ''}`;
  return zh ? `从${originOf(lang, f)}出发：${few || several || '各目的地'}` : `From ${originOf(lang, f)}: ${few || several || 'destinations'}`;
}
