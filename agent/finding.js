// The finding of a reading, in words, worked out from the published ranges. This is the sentence the reader gets first.
// It says that one share is larger only when the two ranges do not overlap.
import '../atlas-shared.js';
import { comparison, placeName } from './ledger.js';
const { countryIn, fieldIn, stayIn, wording } = globalThis.AtlasShared;

const originOf = (lang, f) => countryIn(lang, f.origin.cc, f.origin.name);
const upper = (text) => text[0].toUpperCase() + text.slice(1);
// "in the United States"
const withThe = (lang, name) => lang === 'en' && /^(?:United|Netherlands|Philippines)/.test(name) ? `the ${name}` : name;

// The sentence about two or more rates of one outcome and one length of stay. It speaks of shares, never of how many
// people, and ranges that overlap mean that the order is not settled, not that the rates are equal.
export function compare(lang, figures) {
  const zh = lang === 'zh', rows = [...figures].sort((a, b) => b.value - a.value), [top, next] = rows;
  if (!top.range) return zh ? '这一项没有公布估计范围，谁高谁低还不能确定。' : 'No range is published for this outcome, so the order is not settled.';
  const byOrigin = new Set(rows.map((f) => f.origin.cc)).size > 1, inst = !!top.place.institution;
  const name = (f) => byOrigin ? originOf(lang, f) : placeName(lang, f.place), spaced = (f) => zh && /^[\p{Script=Latin}]/u.test(name(f)) ? ` ${name(f)} ` : withThe(lang, name(f));
  const close = rows.slice(1).filter((f) => comparison(top, f) !== 'higher');
  if (rows.length === 2) {
    if (close.length) return zh ? `${spaced(top)}和${spaced(next)}的估计范围有重叠，谁高谁低还不能确定。`.trim() : `${upper(spaced(top))} and ${spaced(next)}: the ranges overlap, so the order between them is not settled.`;
    if (byOrigin) return zh ? `${spaced(top)}起点留下的比例高于${spaced(next)}起点，两个估计范围不重叠。`.trim() : `A larger share of the researchers from ${spaced(top)} stayed than of those from ${spaced(next)}; the ranges do not overlap.`;
    return zh ? `留在${spaced(top)}的比例高于${spaced(next)}，两个估计范围不重叠。` : `A larger share stayed ${inst ? 'at' : 'in'} ${spaced(top)} than ${inst ? 'at' : 'in'} ${spaced(next)}; the ranges do not overlap.`;
  }
  const others = close.map(spaced), kind = byOrigin ? '起点' : inst ? '机构' : '国家';
  if (!close.length) return zh ? `比例最高的是${spaced(top)}，其他${kind}的估计范围都够不到它。` : `Highest share: ${spaced(top)}; no other range reaches it.`;
  if (close.length === 1) return zh ? `比例最高的是${spaced(top)}。${others[0].trimStart()}的估计范围与它重叠，这两个谁高谁低还不能确定。` : `Highest share: ${spaced(top)}. ${upper(others[0])}'s range overlaps with it, so the order between the two is not settled.`;
  const many = close.length > 3;
  return zh ? `比例最高的是${spaced(top)}。${many ? `另有 ${close.length} 个${kind}` : others.join('、').trimStart()}的估计范围与它重叠，它们之间谁高谁低还不能确定。`
    : `Highest share: ${spaced(top)}. The ranges of ${many ? `${close.length} others` : others.slice(0, -1).join(', ') + ' and ' + others.at(-1)} overlap with it, so the order among them is not settled.`;
}

// A list picked out of many goes by the low end of each range, so its sentence names the highest low end and nothing more:
// a small sample outside the list can have a higher rate.
function highestLowEnd(lang, { action, reading }) {
  const f = reading.figures[0], n = reading.counts[0].value, inst = action === 'rank_institutions', zh = lang === 'zh';
  if (!f.range) return compare(lang, reading.figures);
  const name = placeName(lang, f.place), where = reading.oneCountry ? countryIn(lang, f.place.cc, f.place.name) : '';
  if (zh) return `在${where ? where + '的' : ''} ${n} ${inst ? '所机构' : '个目的地'}里，${/^\p{Script=Latin}/u.test(name) ? ` ${name} ` : name}的估计范围下限最高。`.replace('在 ', '在 ').replace('， ', '，');
  return `${upper(withThe(lang, name))} has the highest low end of the range among ${n} ${inst ? 'institutions' : 'destinations'}${where ? ` in ${withThe(lang, where)}` : ''}.`;
}

// Who was counted: starting country, place, length of stay. Every finding opens with it, so no rate stands without.
function who(lang, { action, reading }) {
  const f = reading.figures[0], stay = stayIn(lang, f.stay), zh = lang === 'zh', origin = originOf(lang, f), field = f.field ? fieldIn(lang, f.field) : '';
  if (action === 'compare_origins') return zh ? `在${placeName(lang, f.place)}工作 ${stay}的研究者，按起点比较。` : `Researchers who worked in ${withThe(lang, placeName(lang, f.place))} for ${stay}, by starting country.`;
  if (action === 'look_up_institution') return zh ? `${origin}起点、在 ${f.place.institution} 工作 ${stay}的研究者。` : `Researchers from ${origin} who worked at ${f.place.institution} for ${stay}.`;
  if (action === 'compare_institutions') return zh ? `${origin}起点、在这些机构工作 ${stay}的研究者。` : `Researchers from ${origin} who worked at these institutions for ${stay}.`;
  const where = !reading.oneCountry ? '' : countryIn(lang, f.place.cc, f.place.name);
  return zh ? `${origin}起点、在${where || '境外'}工作 ${stay}的${field ? field + '学科' : ''}研究者。` : `Researchers from ${origin} who worked ${where ? `in ${withThe(lang, where)}` : 'abroad'} for ${stay}${field ? `, in ${field}` : ''}.`;
}

// A finding: {who, line, items}. The line is the comparison, when there is one; items are all figures of the reading,
// each a name and an id.
export function finding(lang, turn) {
  const { action, reading, ids } = turn, zh = lang === 'zh';
  if (action === 'about_the_data' && reading.caveats) return { who: '', line: '', items: [...Object.values(wording[lang].legend), reading.stays.map((s) => stayIn(lang, s)).join(zh ? '；' : '; ')].map((name) => ({ name })) };
  if (!reading.figures.length) return null;
  const looked = action === 'look_up_institution', nameOf = (f) => looked ? (f.field ? `${fieldIn(lang, f.field)}${zh ? '，' : ', '}` : '') + wording[lang].legend[f.outcome]
    : action === 'compare_origins' ? originOf(lang, f) : placeName(lang, f.place) + (f.place.institution && !reading.oneCountry ? ` (${countryIn(lang, f.place.cc, f.place.name)})` : '');
  return {
    who: who(lang, turn), line: looked || reading.figures.length < 2 ? '' : reading.order === 'cautious' ? highestLowEnd(lang, turn) : compare(lang, reading.figures),
    items: reading.figures.map((f, i) => ({ name: nameOf(f), id: ids[i] })), ordered: reading.order === 'cautious' && reading.figures.length > 1 ? (zh ? '按估计范围较谨慎的一端排列。' : 'Ordered by the cautious end of each range.') : '',
  };
}

// The headline of the answer's view.
export function title(lang, turn) {
  const { action, reading } = turn, f = reading.figures[0], zh = lang === 'zh';
  if (action === 'about_the_data') return zh ? '这些数据是什么' : 'What this data is';
  if (!f) return zh ? '这份数据里没有' : 'Not in this data';
  const names = [...new Set(reading.figures.map((x) => placeName(lang, x.place)))], few = names.length <= 3 ? names.join(zh ? '、' : names.length === 2 ? ' or ' : ', ') : '';
  const several = reading.view?.of?.length ? (zh ? `${names.length} 个目的地` : `${names.length} destinations`) : '';
  if (action === 'compare_origins') return zh ? `在${placeName(lang, f.place)}：按起点比较` : `${placeName(lang, f.place)}, by starting country`;
  if (action === 'compare_institutions') return zh ? `${originOf(lang, f)}起点：${few || '几所机构'}` : `From ${originOf(lang, f)}: ${few || 'institutions'}`;
  if (action === 'look_up_institution') return zh ? `${originOf(lang, f)}起点：${f.place.institution}` : `From ${originOf(lang, f)}: ${f.place.institution}`;
  if (action === 'rank_institutions') return zh ? `${originOf(lang, f)}起点：${reading.oneCountry ? countryIn(lang, f.place.cc, f.place.name) + '的' : ''}机构` : `From ${originOf(lang, f)}: institutions${reading.oneCountry ? ` in ${countryIn(lang, f.place.cc, f.place.name)}` : ''}`;
  return zh ? `${originOf(lang, f)}起点：${few || several || '各目的地'}` : `From ${originOf(lang, f)}: ${few || several || 'destinations'}`;
}
