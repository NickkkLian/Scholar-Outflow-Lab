// What the code itself tells the reader about an answer, in both languages: what is not in the data and why, and what
// was left out. The model does not write these, so they appear also when it says something else.
import '../atlas-shared.js';
import { placeName } from './ledger.js';
const { countryIn, fieldIn, stayIn, wording } = globalThis.AtlasShared;

const untagged = (html) => html.replace(/<[^>]+>/g, '');
const names = (lang, list) => list.map((x) => countryIn(lang, x.cc, x.name)).join(lang === 'zh' ? '、' : ', ');
const regions = { en: new Intl.DisplayNames(['en'], { type: 'region' }), zh: new Intl.DisplayNames(['zh'], { type: 'region' }) };
const asked = (lang, a) => a.cc ? (globalThis.AtlasShared.COUNTRY_ZH[a.cc] && lang === 'zh' ? countryIn('zh', a.cc) : regions[lang].of(a.cc.toUpperCase())) : (lang === 'zh' ? `「${a.text}」` : `“${a.text}”`);

const REFUSALS = {
  en: {
    origin_not_covered: (r) => `${asked('en', r.asked)} is not one of the ${r.covered.length} starting countries in this atlas (${names('en', r.covered)}), so there is no figure for researchers who started there.`,
    destination_not_in_data: (r) => `There is no figure for ${asked('en', r.asked)} as a destination${r.origin ? ` for researchers from ${names('en', [r.origin])}` : ''}.`,
    sample_too_small: (r) => `Too few people in the sample: ${names('en', r.origins || [r.origin])} → ${placeName('en', r.place)}, ${stayIn('en', r.stay)}. Below ${r.floor} people the atlas gives no figure.`,
    institution_not_listed: (r) => `${asked('en', r.asked)} is not listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when at least ${r.floor} of them are in the sample.`,
    institution_unclear: (r) => `${asked('en', r.asked)} can mean several institutions: ${r.options.join('; ')}. Ask again with the full name.`,
    field_unknown: (r) => `${asked('en', r.asked)} is not a field in this data. Its fields are broad, such as Engineering, Medicine or Chemistry.`,
    no_institution_in_country: (r) => `No institution in ${asked('en', r.asked)} is listed for researchers from ${names('en', [r.origin])}. The atlas lists an institution only when at least ${r.floor} of them are in the sample.`,
    nothing_above_minimum: (r) => `No institution${r.place ? ` in ${names('en', [r.place])}` : ''} has enough researchers from ${names('en', [r.origin])}${r.field ? ` in ${r.field}` : ''} in the sample for a figure.`,
    no_field_sample: (r) => `No single field at ${r.place.institution} has enough people in the sample for a figure of its own.`,
    visa: () => `Visas, work permits, residence and citizenship. ${untagged(wording.en.notHere)}`,
    personal: () => `Your own chances. ${untagged(wording.en.noForecast)}`,
  },
  zh: {
    origin_not_covered: (r) => `${asked('zh', r.asked)}不在本图集的 ${r.covered.length} 个起点里（${names('zh', r.covered)}），所以没有从那里起步的研究者的数字。`,
    destination_not_in_data: (r) => `没有${r.origin ? `${names('zh', [r.origin])}起点研究者` : ''}以${asked('zh', r.asked)}为目的地的数字。`,
    sample_too_small: (r) => `样本人数太少：${names('zh', r.origins || [r.origin])} → ${placeName('zh', r.place)}，${stayIn('zh', r.stay)}。不到 ${r.floor} 人，本图集不给数字。`,
    institution_not_listed: (r) => `${names('zh', [r.origin])}起点的数据里没有列出${asked('zh', r.asked)}。样本中至少有 ${r.floor} 人的机构才会列出。`,
    institution_unclear: (r) => `${asked('zh', r.asked)}可能指几所机构：${r.options.join('；')}。请用全名再问一次。`,
    field_unknown: (r) => `这份数据里没有${asked('zh', r.asked)}这个学科。学科分得很粗，例如工程、医学、化学。`,
    no_institution_in_country: (r) => `${names('zh', [r.origin])}起点的数据里没有列出${asked('zh', r.asked)}的机构。样本中至少有 ${r.floor} 人的机构才会列出。`,
    nothing_above_minimum: (r) => `${r.place ? names('zh', [r.place]) : ''}没有哪所机构的样本里有足够多${names('zh', [r.origin])}起点${r.field ? `、${fieldIn('zh', r.field)}学科` : ''}的研究者，给不出数字。`,
    no_field_sample: (r) => `${r.place.institution} 没有哪个学科的样本够多，给不出分学科的数字。`,
    visa: () => `签证、工签、居留和入籍。${untagged(wording.zh.notHere)}`,
    personal: () => `你个人的机会。${untagged(wording.zh.noForecast)}`,
  },
};
export const refusalText = (lang, refusal) => REFUSALS[lang][refusal.reason](refusal);

export const SAY = {
  en: {
    notInData: 'Not in this data:', withheld: 'A number was removed. The model wrote it itself, so it has no sample size and no range.', claims: 'A sentence of the model about how the figures compare was removed. The comparison above is worked out from their ranges.', noReading: 'This answer used no figure from the atlas.',
    partnerSays: (name) => `${name} answered. These are its own words, not figures of this atlas:`, partnerEmpty: (name) => `${name} gave no answer.`,
  },
  zh: {
    notInData: '不在这份数据里：', withheld: '移除了一个数字：它是模型自己写的，没有样本量，也没有估计范围。', claims: '移除了模型对数字高低的一句说法。上面的比较是按估计范围算出来的。', noReading: '这个回答没有用到本图集的数字。',
    partnerSays: (name) => `${name} 的回答。以下是对方的原话，不是本图集的数字：`, partnerEmpty: (name) => `${name} 没有给出回答。`,
  },
};
